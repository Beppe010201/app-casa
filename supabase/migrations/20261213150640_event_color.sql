-- Fase 3: optional color of a single event (docs/DECISIONI.md, 2026-12-13).
-- Empty = the color of its calendar. Same format as the calendar colors; the
-- app offers the same palette.

alter table public.events
  add column color text check (color ~ '^#[0-9a-f]{6}$');

-- Reading is granted on the whole table already (migration 7); writing is
-- granted column by column, so the new column needs its own grants
grant insert (color) on table public.events to authenticated;
grant update (color) on table public.events to authenticated;
