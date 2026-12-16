-- Fase 5 (change approved on 2026-12-16): projects without a calendar.
--
-- * events.calendar_id may be empty, but only for a project (an ordinary
--   event, and a waste collection, always has a calendar).
-- * A project without a calendar belongs to the whole house: every member
--   sees and changes it, with its sections, items and "done" (policies via
--   private.can_access_event, which also covers private.can_access_section).
-- * Deleting a SHARED calendar keeps its projects as projects without a
--   calendar (with sections and items); its ordinary events go as before.
--   Deleting a PRIVATE calendar deletes its projects as before, so that they
--   never become visible to the other member.
-- * The starting templates Trasloco and Vacanza become "no calendar"
--   (noCalendar in the content, src/lib/templates/eventTemplate.ts), in the
--   seed function and in the houses where they were never changed.

-- ---------------------------------------------------------------------------
-- Events: empty calendar for projects only
-- ---------------------------------------------------------------------------

-- The composite foreign key (calendar_id, household_id) is not checked when
-- calendar_id is empty (MATCH SIMPLE): nothing to change there.
alter table public.events
  alter column calendar_id drop not null,
  add constraint events_calendar_or_project
    check (calendar_id is not null or (is_project and waste_type_id is null));

-- An event the person may see: its calendar's rule, or, without a calendar,
-- being a member of its house
create or replace function private.can_access_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event_id
      and case
        when e.calendar_id is null then private.is_household_member(e.household_id)
        else private.can_access_calendar(e.calendar_id)
      end
  );
$$;

drop policy events_visible on public.events;

create policy events_visible on public.events
  for all to authenticated
  using (
    private.is_household_member(household_id)
    and (calendar_id is null or private.can_access_calendar(calendar_id))
  )
  with check (
    private.is_household_member(household_id)
    and (calendar_id is null or private.can_access_calendar(calendar_id))
  );

-- ---------------------------------------------------------------------------
-- Deleting a shared calendar keeps its projects
-- ---------------------------------------------------------------------------

-- Security invoker: RLS applies (whoever deletes a shared calendar sees and
-- may change its events). Runs before the foreign key deletes the events, so
-- the projects are no longer in the calendar by then.
create function private.calendars_keep_projects()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Whole house being deleted: everything goes, nothing to keep
  if old.visibility = 'shared' and exists (
    select 1 from public.households h where h.id = old.household_id
  ) then
    update public.events e
    set calendar_id = null
    where e.calendar_id = old.id
      and e.household_id = old.household_id
      and e.is_project;
  end if;
  return old;
end;
$$;

create trigger calendars_keep_projects
  before delete on public.calendars
  for each row execute function private.calendars_keep_projects();

-- ---------------------------------------------------------------------------
-- Starting templates: Trasloco and Vacanza without a calendar
-- ---------------------------------------------------------------------------

create or replace function private.seed_templates(p_household_id uuid)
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
                 "calendarId": null, "calendarName": null, "noCalendar": true, "allDay": true,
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
                 "calendarId": null, "calendarName": null, "noCalendar": true, "allDay": true,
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

-- Starting templates already created and never changed since (no rename, no
-- "Aggiorna il modello": updated_at still equals created_at)
update public.templates t
set payload = jsonb_set(t.payload, '{event,noCalendar}', 'true'::jsonb)
where t.is_builtin
  and t.target_type = 'event'
  and t.name in ('Trasloco', 'Vacanza')
  and t.updated_at = t.created_at
  and t.payload -> 'event' -> 'calendarId' = 'null'::jsonb
  and t.payload -> 'event' -> 'calendarName' = 'null'::jsonb
  and not (t.payload -> 'event' ? 'noCalendar');

-- ---------------------------------------------------------------------------
-- Function permissions (create or replace keeps those of the old versions)
-- ---------------------------------------------------------------------------

revoke all on function private.calendars_keep_projects()
from public, anon, authenticated, service_role;
