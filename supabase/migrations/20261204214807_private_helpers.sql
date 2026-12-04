-- Moves helper functions out of the API.
--
-- Supabase's Data API exposes only the "public" schema: anything in "private"
-- cannot be called through /rest/v1/rpc. The membership checks are needed only
-- by the RLS policies, the others only by triggers and by other functions.
-- Policies and triggers point to functions by internal id, so they keep
-- working after the move. Function bodies refer to names, so the four public
-- functions that call a moved helper are redefined below (same logic).

create schema private;

-- Policies run as the caller: signed-in users must be able to reach the checks
-- (EXECUTE was already granted and moves with the functions)
grant usage on schema private to authenticated;

alter function public.is_household_member(uuid) set schema private;
alter function public.is_household_owner(uuid) set schema private;
alter function public.shares_household_with(uuid) set schema private;
alter function public.invite_code_hash(text) set schema private;
alter function public.set_updated_at() set schema private;
alter function public.profiles_validate_timezone() set schema private;
alter function public.handle_new_user() set schema private;

-- ---------------------------------------------------------------------------
-- Public functions that call a moved helper: only the references change
-- ---------------------------------------------------------------------------

create or replace function public.create_invite()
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
  values (v_household_id, private.invite_code_hash(v_code), now() + interval '48 hours', v_uid)
  returning id, expires_at into invite_id, invite_expires_at;

  invite_code := concat_ws('-', substr(v_code, 1, 4), substr(v_code, 5, 4), substr(v_code, 9, 4));
  return next;
end;
$$;

create or replace function public.revoke_invite(p_invite_id uuid)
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
    and private.is_household_owner(household_id);

  if not found then
    raise exception 'invite_not_found' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.invite_is_valid(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_invites
    where code_hash = private.invite_code_hash(p_code)
      and used_at is null
      and revoked_at is null
      and expires_at > now()
  );
$$;

create or replace function public.redeem_invite(p_code text, p_user_id uuid)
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
  where code_hash = private.invite_code_hash(p_code)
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
