-- "Salva come modello" links the list it came from to the new template, so
-- "Aggiorna il modello" can be used from it at once.
--
-- Only this column is added to what the app may change in a list. Nothing else
-- is needed for safety:
--   - RLS on public.lists (lists_member) still allows only lists of the user's house;
--   - the foreign key lists_template_same_household (template_id, household_id)
--     allows only a template of the same house (or null).

grant update (template_id) on table public.lists to authenticated;
