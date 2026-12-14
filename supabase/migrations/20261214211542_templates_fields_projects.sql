-- Fase 5: templates for events and calendars, custom fields, projects.
--
-- * templates: target_type also 'event' and 'calendar'.
-- * field_definitions: custom fields of a calendar (shown in its events) or of
--   a list (shown in its items). The values live in events.custom_fields and
--   list_items.custom_fields, keyed by the field's stable "key"; the app
--   checks them with Zod built from the definitions. A deleted field leaves
--   its values behind: the app ignores unknown keys and drops them at the
--   next save.
-- * events.is_project: a project is an event that does not repeat and has
--   sections (project_sections), each with its items (section_items).
-- * events.template_id, calendars.template_id: the template an event or a
--   calendar was made from ("Aggiorna il modello").
-- * Starting templates for every household (existing ones too): two project
--   events and two calendars, ordinary rows, editable and deletable.
--
-- Same security model as the previous migrations (see docs/DECISIONI.md):
-- own household_id, composite foreign keys, explicit column grants, RLS for
-- members plus the private-calendar rule, nothing for anon.
-- Photo and attachment fields and photo sections arrive with Fase 6.

-- ---------------------------------------------------------------------------
-- Templates: two more kinds
-- ---------------------------------------------------------------------------

alter table public.templates drop constraint templates_target_type_check;
alter table public.templates
  add constraint templates_target_type_check
    check (target_type in ('list', 'event', 'calendar'));

-- ---------------------------------------------------------------------------
-- Custom field definitions
-- ---------------------------------------------------------------------------

create table public.field_definitions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  -- Exactly one owner: a calendar or a list
  calendar_id uuid,
  list_id uuid,
  -- Stable key of the values (chosen by the app, never changed)
  key text not null check (key ~ '^[a-z0-9_]{1,40}$'),
  label text not null
    check (char_length(label) between 1 and 40 and label = btrim(label)),
  field_type text not null
    check (field_type in ('text', 'long_text', 'number', 'date', 'boolean',
                          'single_choice', 'multi_choice', 'link')),
  -- Choices, unit of a number: checked by the app; here only shape and size
  options jsonb not null default '{}'::jsonb
    check (jsonb_typeof(options) = 'object' and octet_length(options::text) <= 8192),
  required boolean not null default false,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  constraint field_definitions_id_household unique (id, household_id),
  constraint field_definitions_one_owner check (num_nonnulls(calendar_id, list_id) = 1),
  constraint field_definitions_calendar_same_household foreign key (calendar_id, household_id)
    references public.calendars (id, household_id) on delete cascade,
  constraint field_definitions_list_same_household foreign key (list_id, household_id)
    references public.lists (id, household_id) on delete cascade
);

create unique index field_definitions_key_per_calendar
  on public.field_definitions (calendar_id, key) where calendar_id is not null;
create unique index field_definitions_key_per_list
  on public.field_definitions (list_id, key) where list_id is not null;
create index field_definitions_calendar_idx on public.field_definitions (calendar_id, household_id);
create index field_definitions_list_idx on public.field_definitions (list_id, household_id);
create index field_definitions_household_id_idx on public.field_definitions (household_id);

-- Size limit of the values (the content is checked by the app)
alter table public.events
  add constraint events_custom_fields_size check (octet_length(custom_fields::text) <= 16384);
alter table public.list_items
  add constraint list_items_custom_fields_size check (octet_length(custom_fields::text) <= 16384);

-- ---------------------------------------------------------------------------
-- Events: projects and template link; calendars: template link
-- ---------------------------------------------------------------------------

alter table public.events
  add column is_project boolean not null default false,
  add column template_id uuid,
  -- A project happens once and is not a waste collection
  add constraint events_project_once
    check (not is_project or (rrule is null and rdates is null and waste_type_id is null)),
  -- Deleting a template keeps the events made from it
  add constraint events_template_same_household foreign key (template_id, household_id)
    references public.templates (id, household_id) on delete set null (template_id);

create index events_template_idx on public.events (template_id, household_id);

alter table public.calendars
  add column template_id uuid,
  add constraint calendars_template_same_household foreign key (template_id, household_id)
    references public.templates (id, household_id) on delete set null (template_id);

create index calendars_template_idx on public.calendars (template_id, household_id);

-- ---------------------------------------------------------------------------
-- Sections of a project and their items
-- ---------------------------------------------------------------------------

create table public.project_sections (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  event_id uuid not null,
  title text not null
    check (char_length(title) between 1 and 60 and title = btrim(title)),
  -- checklist: items with a box; list: items with a quantity; text: free text
  section_type text not null check (section_type in ('checklist', 'list', 'text')),
  -- The text of a "text" section
  body text check (body is null or char_length(body) between 1 and 5000),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  constraint project_sections_id_household unique (id, household_id),
  constraint project_sections_event_same_household foreign key (event_id, household_id)
    references public.events (id, household_id) on delete cascade
);

create index project_sections_event_idx on public.project_sections (event_id, household_id);
create index project_sections_household_id_idx on public.project_sections (household_id);

create table public.section_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  section_id uuid not null,
  text text not null
    check (char_length(text) between 1 and 200 and text = btrim(text)),
  quantity numeric(10, 3)
    check (quantity is null or (quantity > 0 and quantity <= 99999)),
  unit text
    check (unit is null or (char_length(unit) between 1 and 15 and unit = btrim(unit))),
  checked boolean not null default false,
  checked_by uuid references auth.users (id) on delete set null,
  checked_at timestamptz,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  constraint section_items_id_household unique (id, household_id),
  constraint section_items_checked_consistent check (checked = (checked_at is not null)),
  constraint section_items_section_same_household foreign key (section_id, household_id)
    references public.project_sections (id, household_id) on delete cascade
);

create index section_items_section_idx on public.section_items (section_id, household_id);
create index section_items_household_id_idx on public.section_items (household_id);

-- ---------------------------------------------------------------------------
-- Access check used by the policies of section_items (security definer: it
-- reads the sections without going through their own RLS)
-- ---------------------------------------------------------------------------

create function private.can_access_section(p_section_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_sections s
    where s.id = p_section_id
      and private.can_access_event(s.event_id)
  );
$$;

-- ---------------------------------------------------------------------------
-- Triggers (security invoker: RLS applies as usual)
-- ---------------------------------------------------------------------------

create trigger field_definitions_set_updated_at before update on public.field_definitions
  for each row execute function private.set_updated_at();
create trigger project_sections_set_updated_at before update on public.project_sections
  for each row execute function private.set_updated_at();
create trigger section_items_set_updated_at before update on public.section_items
  for each row execute function private.set_updated_at();

-- Who checked an item and when: same rule as the shopping list
create trigger section_items_set_checked
  before insert or update of checked on public.section_items
  for each row execute function private.list_items_set_checked();

-- No custom fields on the waste calendar
create function private.field_definitions_check_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.calendar_id is not null and exists (
    select 1 from public.calendars c
    where c.id = new.calendar_id and c.household_id = new.household_id and c.kind = 'waste'
  ) then
    raise exception 'fields_on_waste_calendar' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger field_definitions_check_owner
  before insert on public.field_definitions
  for each row execute function private.field_definitions_check_owner();

-- Sections only on projects
create function private.project_sections_check_event()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.events e
    where e.id = new.event_id and e.household_id = new.household_id and not e.is_project
  ) then
    raise exception 'sections_need_project' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger project_sections_check_event
  before insert or update of event_id on public.project_sections
  for each row execute function private.project_sections_check_event();

-- A project with sections stays a project
create function private.events_keep_project()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_project and not new.is_project and exists (
    select 1 from public.project_sections s
    where s.event_id = new.id and s.household_id = new.household_id
  ) then
    raise exception 'project_has_sections' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger events_keep_project
  before update of is_project on public.events
  for each row execute function private.events_keep_project();

-- ---------------------------------------------------------------------------
-- Starting templates: ordinary rows (is_builtin only tells where they come
-- from), editable and deletable. The content follows the app's schemas
-- (src/lib/templates/), version 1.
-- ---------------------------------------------------------------------------

create function private.seed_templates(p_household_id uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.templates
    (household_id, target_type, name, description, payload, schema_version, is_builtin, created_by)
  select p_household_id, t.target_type, t.name, t.description, t.payload::jsonb, 1, true, null
  from (values
    ('event', 'Trasloco', 'Progetto con le cose da fare e da comprare', $json$
      {"event": {"title": "Trasloco", "description": null, "color": null,
                 "calendarId": null, "calendarName": null, "allDay": true,
                 "days": 1, "startTime": null, "minutes": null,
                 "rrule": null, "isProject": true},
       "customFields": {},
       "sections": [
         {"title": "Da fare", "type": "checklist", "body": null, "items": [
           {"text": "Disdire o volturare le utenze", "quantity": null, "unit": null},
           {"text": "Cambio di residenza", "quantity": null, "unit": null},
           {"text": "Prenotare la ditta", "quantity": null, "unit": null},
           {"text": "Etichettare gli scatoloni", "quantity": null, "unit": null}]},
         {"title": "Da comprare", "type": "list", "body": null, "items": [
           {"text": "Scatoloni", "quantity": null, "unit": null},
           {"text": "Nastro adesivo", "quantity": null, "unit": null},
           {"text": "Pluriball", "quantity": null, "unit": null}]}]}
    $json$),
    ('event', 'Vacanza', 'Progetto con valigia, cose da fare prima di partire e prenotazioni', $json$
      {"event": {"title": "Vacanza", "description": null, "color": null,
                 "calendarId": null, "calendarName": null, "allDay": true,
                 "days": 7, "startTime": null, "minutes": null,
                 "rrule": null, "isProject": true},
       "customFields": {},
       "sections": [
         {"title": "Valigia", "type": "checklist", "body": null, "items": [
           {"text": "Documenti", "quantity": null, "unit": null},
           {"text": "Caricabatterie", "quantity": null, "unit": null},
           {"text": "Medicine", "quantity": null, "unit": null},
           {"text": "Costumi", "quantity": null, "unit": null}]},
         {"title": "Prima di partire", "type": "checklist", "body": null, "items": [
           {"text": "Chiudere il gas", "quantity": null, "unit": null},
           {"text": "Svuotare il frigo", "quantity": null, "unit": null},
           {"text": "Buttare la spazzatura", "quantity": null, "unit": null}]},
         {"title": "Prenotazioni e indirizzi", "type": "text", "body": null, "items": []}]}
    $json$),
    ('calendar', 'Manutenzioni', 'Interventi in casa da spuntare, con costo e ditta', $json$
      {"calendar": {"icon": "🔧", "color": "#57534e", "trackDone": true},
       "fields": [
         {"key": "costo", "label": "Costo", "type": "number", "options": {"unit": "€"}, "required": false},
         {"key": "ditta", "label": "Ditta", "type": "text", "options": {}, "required": false},
         {"key": "note_intervento", "label": "Note sull'intervento", "type": "long_text", "options": {}, "required": false}]}
    $json$),
    ('calendar', 'Compleanni', 'Compleanni con un''idea regalo', $json$
      {"calendar": {"icon": "🎂", "color": "#db2777", "trackDone": false},
       "fields": [
         {"key": "idea_regalo", "label": "Idea regalo", "type": "text", "options": {}, "required": false}]}
    $json$)
  ) as t (target_type, name, description, payload)
  where not exists (
    select 1 from public.templates x
    where x.household_id = p_household_id and x.is_builtin
  );
$$;

create function private.households_seed_templates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.seed_templates(new.id);
  return new;
end;
$$;

create trigger households_seed_templates
  after insert on public.households
  for each row execute function private.households_seed_templates();

-- Households that already exist (casa-prod has one)
select private.seed_templates(h.id) from public.households h;

revoke all on function
  private.can_access_section(uuid),
  private.field_definitions_check_owner(),
  private.project_sections_check_event(),
  private.events_keep_project(),
  private.seed_templates(uuid),
  private.households_seed_templates()
from public, anon, authenticated, service_role;

-- The policies run as the caller
grant execute on function private.can_access_section(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Table permissions (GRANT) and row rules (RLS)
-- ---------------------------------------------------------------------------

revoke all on table
  public.field_definitions,
  public.project_sections,
  public.section_items
from public, anon, authenticated, service_role;

grant select, delete on table
  public.field_definitions,
  public.project_sections,
  public.section_items
to authenticated;

-- Owner, key and type never change (the values depend on them)
grant insert (id, household_id, calendar_id, list_id, key, label, field_type, options, required, position)
  on table public.field_definitions to authenticated;
grant update (label, options, required, position)
  on table public.field_definitions to authenticated;

grant insert (id, household_id, event_id, title, section_type, body, position)
  on table public.project_sections to authenticated;
grant update (title, body, position)
  on table public.project_sections to authenticated;

grant insert (id, household_id, section_id, text, quantity, unit, checked, position)
  on table public.section_items to authenticated;
grant update (text, quantity, unit, checked, position)
  on table public.section_items to authenticated;

grant insert (is_project, template_id) on table public.events to authenticated;
grant update (is_project, template_id) on table public.events to authenticated;

grant insert (template_id) on table public.calendars to authenticated;
grant update (template_id) on table public.calendars to authenticated;

alter table public.field_definitions enable row level security;
alter table public.project_sections enable row level security;
alter table public.section_items enable row level security;

-- Fields of a private calendar: its owner only
create policy field_definitions_visible on public.field_definitions
  for all to authenticated
  using (
    private.is_household_member(household_id)
    and (calendar_id is null or private.can_access_calendar(calendar_id))
  )
  with check (
    private.is_household_member(household_id)
    and (calendar_id is null or private.can_access_calendar(calendar_id))
  );

create policy project_sections_visible on public.project_sections
  for all to authenticated
  using (
    private.is_household_member(household_id)
    and private.can_access_event(event_id)
  )
  with check (
    private.is_household_member(household_id)
    and private.can_access_event(event_id)
  );

create policy section_items_visible on public.section_items
  for all to authenticated
  using (
    private.is_household_member(household_id)
    and private.can_access_section(section_id)
  )
  with check (
    private.is_household_member(household_id)
    and private.can_access_section(section_id)
  );

-- ---------------------------------------------------------------------------
-- Realtime (RLS applies; for deletes only the id is sent)
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.field_definitions,
  public.project_sections,
  public.section_items;
