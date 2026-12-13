-- Fase 4: waste collection (differenziata).
--
-- * waste_types: the household's kinds of waste (name, emoji, color,
--   instructions, order). Same security model as the other tables: own
--   household_id, RLS for members, explicit column grants, realtime.
-- * One calendar of kind 'waste' per household, always shared. Its events are
--   the collection rules: each one belongs to a waste type, whose name and
--   color the database copies into the event (and keeps in step), so every
--   calendar view shows them without knowing the types.
-- * events.rdates: chosen dates of an event (RFC 5545 RDATE), e.g. the dates
--   of the town's collection calendar.
-- * Every household gets the waste calendar and five starting types (no
--   dates), editable and deletable; existing households too.

-- ---------------------------------------------------------------------------
-- Waste types
-- ---------------------------------------------------------------------------

create table public.waste_types (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- Copied into the title of the events (at most 100 characters there)
  name text not null
    check (char_length(name) between 1 and 40 and name = btrim(name)),
  -- One emoji (checked by the app); here only a size limit
  icon text not null
    check (char_length(icon) between 1 and 16 and icon = btrim(icon)),
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  instructions text
    check (instructions is null or char_length(instructions) between 1 and 1000),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  constraint waste_types_id_household unique (id, household_id)
);

create index waste_types_household_id_idx on public.waste_types (household_id);

create trigger waste_types_set_updated_at before update on public.waste_types
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- The waste calendar: one per household, always shared. The kind is not
-- granted to the app: only the database creates it.
-- ---------------------------------------------------------------------------

alter table public.calendars drop constraint calendars_kind_check;
alter table public.calendars
  add constraint calendars_kind_check check (kind in ('standard', 'waste')),
  add constraint calendars_waste_shared check (kind <> 'waste' or visibility = 'shared');

create unique index calendars_one_waste_per_household
  on public.calendars (household_id) where kind = 'waste';

-- ---------------------------------------------------------------------------
-- Events: waste type and chosen dates
-- ---------------------------------------------------------------------------

-- Chosen dates: 1 to 200, in order, no repeats, no empty values
create function private.dates_in_order(p_dates date[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(p_dates) between 1 and 200
    and array_ndims(p_dates) = 1
    and array_position(p_dates, null) is null
    and not exists (
      select 1
      from generate_subscripts(p_dates, 1) as i
      where i > array_lower(p_dates, 1) and p_dates[i] <= p_dates[i - 1]
    );
$$;

alter table public.events
  add column waste_type_id uuid,
  add column rdates date[]
    check (rdates is null or private.dates_in_order(rdates)),
  -- Deleting a waste type deletes its collection rules
  add constraint events_waste_type_same_household foreign key (waste_type_id, household_id)
    references public.waste_types (id, household_id) on delete cascade;

create index events_waste_type_idx on public.events (waste_type_id, household_id);

-- An event of the waste calendar must have a waste type, the others must not;
-- the title and color of a collection are those of its type
create function private.events_check_waste()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_kind text;
  v_name text;
  v_color text;
begin
  select c.kind into v_kind
  from public.calendars c
  where c.id = new.calendar_id and c.household_id = new.household_id;
  -- Calendar not visible or missing: the policy or the foreign key refuses
  if v_kind is null then
    return new;
  end if;
  if v_kind = 'waste' then
    if new.waste_type_id is null then
      raise exception 'waste_type_required' using errcode = '23514';
    end if;
    select w.name, w.color into v_name, v_color
    from public.waste_types w
    where w.id = new.waste_type_id and w.household_id = new.household_id;
    -- Type missing: the foreign key refuses
    if v_name is not null then
      new.title := v_name;
      new.color := v_color;
    end if;
  elsif new.waste_type_id is not null then
    raise exception 'waste_type_outside_waste_calendar' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger events_check_waste
  before insert or update of calendar_id, waste_type_id, title, color on public.events
  for each row execute function private.events_check_waste();

-- A renamed or recolored type: its collections follow
create function private.waste_types_sync_events()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.events e
  set title = new.name, color = new.color
  where e.waste_type_id = new.id
    and e.household_id = new.household_id
    and (e.title is distinct from new.name or e.color is distinct from new.color);
  return null;
end;
$$;

create trigger waste_types_sync_events
  after update of name, color on public.waste_types
  for each row execute function private.waste_types_sync_events();

-- ---------------------------------------------------------------------------
-- Starting data: the waste calendar and five types without dates
-- ---------------------------------------------------------------------------

create function private.seed_waste(p_household_id uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.calendars
    (household_id, name, icon, color, position, visibility, kind, created_by)
  select p_household_id, 'Differenziata', '♻️', '#16a34a',
    coalesce(
      (select max(c.position) + 1 from public.calendars c
       where c.household_id = p_household_id),
      0),
    'shared', 'waste', null
  where not exists (
    select 1 from public.calendars c
    where c.household_id = p_household_id and c.kind = 'waste'
  );

  insert into public.waste_types (household_id, name, icon, color, position, created_by)
  select p_household_id, t.name, t.icon, t.color, t.position, null
  from (values
    ('Organico', '🍂', '#65a30d', 0),
    ('Carta e cartone', '📦', '#2563eb', 1),
    ('Plastica e metalli', '🥫', '#d97706', 2),
    ('Vetro', '🍾', '#16a34a', 3),
    ('Secco indifferenziato', '🗑️', '#57534e', 4)
  ) as t (name, icon, color, position)
  where not exists (
    select 1 from public.waste_types w where w.household_id = p_household_id
  );
$$;

create function private.households_seed_waste()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.seed_waste(new.id);
  return new;
end;
$$;

-- Runs after households_seed_calendars (alphabetical order): "Casa" first
create trigger households_seed_waste
  after insert on public.households
  for each row execute function private.households_seed_waste();

-- Households that already exist (casa-prod has one)
select private.seed_waste(h.id) from public.households h;

revoke all on function
  private.dates_in_order(date[]),
  private.events_check_waste(),
  private.waste_types_sync_events(),
  private.seed_waste(uuid),
  private.households_seed_waste()
from public, anon, authenticated, service_role;

-- The check on events.rdates runs as the caller
grant execute on function private.dates_in_order(date[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Table permissions (GRANT) and row rules (RLS)
-- ---------------------------------------------------------------------------

revoke all on table public.waste_types from public, anon, authenticated, service_role;

grant select, delete on table public.waste_types to authenticated;
grant insert (id, household_id, name, icon, color, instructions, position)
  on table public.waste_types to authenticated;
grant update (name, icon, color, instructions, position)
  on table public.waste_types to authenticated;

grant insert (waste_type_id, rdates) on table public.events to authenticated;
grant update (waste_type_id, rdates) on table public.events to authenticated;

alter table public.waste_types enable row level security;

create policy waste_types_members on public.waste_types
  for all to authenticated
  using (private.is_household_member(household_id))
  with check (private.is_household_member(household_id));

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.waste_types;
