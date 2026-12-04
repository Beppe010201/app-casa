-- Fase 1a: profiles, households, members and invites.
--
-- Security model (see docs/DECISIONI.md):
-- * every table: explicit GRANTs (which operations a role may attempt)
--   plus RLS policies (on which rows);
-- * anon gets nothing; writes that must stay consistent go through
--   SECURITY DEFINER functions with an empty search_path;
-- * invite codes are stored only as SHA-256 hashes.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Normalizes a code as typed by a person (case, dashes, spaces) and hashes it.
create function public.invite_code_hash(p_code text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select encode(
    pg_catalog.sha256(
      convert_to(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'UTF8')
    ),
    'hex'
  );
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Null until the person chooses it at first sign-in
  display_name text
    check (
      display_name is null
      or (char_length(display_name) between 1 and 50 and display_name = btrim(display_name))
    ),
  timezone text not null default 'Europe/Rome'
    check (char_length(timezone) between 1 and 64),
  preferences jsonb not null default '{}'::jsonb
    check (jsonb_typeof(preferences) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null
    check (char_length(name) between 1 and 60 and name = btrim(name)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  -- Version 1: one household per person (see docs/DECISIONI.md)
  constraint household_members_one_household_per_user unique (user_id)
);

create index household_members_household_id_idx
  on public.household_members (household_id);

create table public.household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null,
  constraint household_invites_expiry_after_creation check (expires_at > created_at),
  constraint household_invites_used_by_needs_used_at check (used_by is null or used_at is not null),
  constraint household_invites_used_or_revoked check (used_at is null or revoked_at is null)
);

-- At most one open (not used, not revoked) invite per household
create unique index household_invites_one_open_per_household
  on public.household_invites (household_id)
  where used_at is null and revoked_at is null;

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger households_set_updated_at before update on public.households
  for each row execute function public.set_updated_at();
create trigger household_members_set_updated_at before update on public.household_members
  for each row execute function public.set_updated_at();
create trigger household_invites_set_updated_at before update on public.household_invites
  for each row execute function public.set_updated_at();

-- Rejects time zone names Postgres does not know (e.g. typos).
create function public.profiles_validate_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'invalid_timezone' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_validate_timezone
  before insert or update of timezone on public.profiles
  for each row execute function public.profiles_validate_timezone();

-- ---------------------------------------------------------------------------
-- Profile created automatically for every new account
-- ---------------------------------------------------------------------------

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := nullif(btrim(left(new.raw_user_meta_data ->> 'display_name', 50)), '');
begin
  -- An invalid name must never block account creation: it is just left empty
  insert into public.profiles (user_id, display_name) values (new.id, v_name);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Membership checks used by the policies
-- SECURITY DEFINER avoids a policy on household_members querying itself.
-- ---------------------------------------------------------------------------

create function public.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = p_household_id and m.user_id = (select auth.uid())
  );
$$;

create function public.is_household_owner(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = p_household_id
      and m.user_id = (select auth.uid())
      and m.role = 'owner'
  );
$$;

create function public.shares_household_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members mine
    join public.household_members theirs on theirs.household_id = mine.household_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user_id
  );
$$;

-- ---------------------------------------------------------------------------
-- Actions for signed-in users
-- ---------------------------------------------------------------------------

create function public.create_household(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_household_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if exists (select 1 from public.household_members where user_id = v_uid) then
    raise exception 'already_in_household' using errcode = 'P0001';
  end if;

  insert into public.households (name, created_by)
  values (btrim(p_name), v_uid)
  returning id into v_household_id;

  insert into public.household_members (household_id, user_id, role, created_by)
  values (v_household_id, v_uid, 'owner', v_uid);

  return v_household_id;
end;
$$;

-- Returns the plain code once; only its hash is stored.
create function public.create_invite()
returns table (invite_id uuid, invite_code text, invite_expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- 32 symbols without I, O, 0, 1: 12 symbols = 60 random bits
  c_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_uid uuid := auth.uid();
  v_household_id uuid;
  v_bytes bytea := extensions.gen_random_bytes(12);
  v_code text := '';
begin
  select m.household_id into v_household_id
  from public.household_members m
  where m.user_id = v_uid and m.role = 'owner';

  if v_household_id is null then
    raise exception 'not_household_owner' using errcode = '42501';
  end if;

  -- A new invite replaces the open one
  update public.household_invites
  set revoked_at = now()
  where household_id = v_household_id and used_at is null and revoked_at is null;

  for i in 0..11 loop
    -- 256 is a multiple of 32: every symbol is equally likely
    v_code := v_code || substr(c_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;

  insert into public.household_invites (household_id, code_hash, expires_at, created_by)
  values (v_household_id, public.invite_code_hash(v_code), now() + interval '48 hours', v_uid)
  returning id, expires_at into invite_id, invite_expires_at;

  invite_code := concat_ws('-', substr(v_code, 1, 4), substr(v_code, 5, 4), substr(v_code, 9, 4));
  return next;
end;
$$;

create function public.revoke_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.household_invites
  set revoked_at = now()
  where id = p_invite_id
    and used_at is null
    and revoked_at is null
    and public.is_household_owner(household_id);

  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Actions for the redeem-invite Edge Function only (service_role)
-- ---------------------------------------------------------------------------

-- True if the code is open and not expired. Checked before creating the account.
create function public.invite_is_valid(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_invites
    where code_hash = public.invite_code_hash(p_code)
      and used_at is null
      and revoked_at is null
      and expires_at > now()
  );
$$;

-- Marks the invite used and adds the new account to the household, atomically.
-- The invited person joins as owner (same rights for both: docs/DECISIONI.md).
create function public.redeem_invite(p_code text, p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_household_id uuid;
  v_inviter uuid;
begin
  update public.household_invites
  set used_at = now(), used_by = p_user_id
  where code_hash = public.invite_code_hash(p_code)
    and used_at is null
    and revoked_at is null
    and expires_at > now()
  returning household_id, created_by into v_household_id, v_inviter;

  if v_household_id is null then
    raise exception 'invalid_invite' using errcode = 'P0001';
  end if;

  insert into public.household_members (household_id, user_id, role, created_by)
  values (v_household_id, p_user_id, 'owner', v_inviter);

  return v_household_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function permissions: nothing by default, then only what is needed
-- ---------------------------------------------------------------------------

revoke all on function
  public.set_updated_at(),
  public.invite_code_hash(text),
  public.profiles_validate_timezone(),
  public.handle_new_user(),
  public.is_household_member(uuid),
  public.is_household_owner(uuid),
  public.shares_household_with(uuid),
  public.create_household(text),
  public.create_invite(),
  public.revoke_invite(uuid),
  public.invite_is_valid(text),
  public.redeem_invite(text, uuid)
from public, anon, authenticated, service_role;

-- Policies run as the caller, so the caller needs EXECUTE on the checks
grant execute on function
  public.is_household_member(uuid),
  public.is_household_owner(uuid),
  public.shares_household_with(uuid),
  public.create_household(text),
  public.create_invite(),
  public.revoke_invite(uuid)
to authenticated;

grant execute on function
  public.invite_is_valid(text),
  public.redeem_invite(text, uuid)
to service_role;

-- ---------------------------------------------------------------------------
-- Table permissions (GRANT) and row rules (RLS)
-- ---------------------------------------------------------------------------

revoke all on table
  public.profiles,
  public.households,
  public.household_members,
  public.household_invites
from public, anon, authenticated, service_role;

grant select on table public.profiles to authenticated;
grant update (display_name, timezone, preferences) on table public.profiles to authenticated;

grant select on table public.households to authenticated;
grant update (name) on table public.households to authenticated;

grant select on table public.household_members to authenticated;

-- Every column except code_hash
grant select (
  id, household_id, expires_at, used_at, used_by, revoked_at, created_at, updated_at, created_by
) on table public.household_invites to authenticated;

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;

create policy profiles_select_self_or_housemate on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or public.shares_household_with(user_id));

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy households_select_member on public.households
  for select to authenticated
  using (public.is_household_member(id));

create policy households_update_owner on public.households
  for update to authenticated
  using (public.is_household_owner(id))
  with check (public.is_household_owner(id));

create policy household_members_select_member on public.household_members
  for select to authenticated
  using (public.is_household_member(household_id));

create policy household_invites_select_owner on public.household_invites
  for select to authenticated
  using (public.is_household_owner(household_id));
