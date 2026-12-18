-- Permission check (GRANT + RLS) for profiles, households, members, invites,
-- shopping list, calendars, waste collection, templates, projects and expenses.
--
-- Run ONLY on casa-dev: npx supabase db query --remote -f supabase/tests/rls_check.sql
-- Self-contained: it creates two temporary accounts (A and B) and needs no
-- existing data.
--
-- Everything runs in one block that ALWAYS ends with an error, so Postgres
-- rolls back every change. Expected result: an error starting with "OK:".
-- Any other error ("FAIL n: ...") names the check that did not pass.

do $$
declare
  a uuid;
  b uuid;
  ha uuid;
  hb uuid;
  n int;
  checks int := 0;
  t text;
  code_a text;
  inv_a uuid;
  code_old text;
  code_exp text;
  ok boolean;
  -- shopping list
  cat_a uuid;
  cat_b uuid;
  list_a uuid;
  item_a uuid;
  item_a2 uuid;
  prod_a uuid;
  prod_a2 uuid;
  tpl_a uuid;
  tpl_b uuid;
  -- calendars
  cal_a uuid;
  cal_priv uuid;
  cal_b uuid;
  ev_a uuid;
  ev_priv uuid;
  ev_tmp uuid;
  -- waste collection
  cal_w uuid;
  wt_a uuid;
  wt_tmp uuid;
  ev_w uuid;
  -- templates, custom fields, projects
  fd_a uuid;
  ev_p uuid;
  ev_pp uuid;
  sec_a uuid;
  sec_tmp uuid;
  si_a uuid;
  -- Projects without a calendar (migration 11)
  ev_nc uuid;
  sec_nc uuid;
  si_nc uuid;
  cal_tmp uuid;
  ev_keep uuid;
  ev_gone uuid;
  -- Expenses (migration 12)
  ecat_a uuid;
  ecat_a2 uuid;
  ecat_b uuid;
  exp_a uuid;
  exp_b uuid;
  exp_bb uuid;
  bud_a uuid;
begin
  -- ------------------------------------------------------------- setup (admin)
  -- Two temporary accounts, created here and removed by the final rollback
  a := gen_random_uuid();
  b := gen_random_uuid();
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values
    (a, 'authenticated', 'authenticated', 'rls-check-a@example.invalid', '{}'),
    (b, 'authenticated', 'authenticated', 'rls-check-b@example.invalid', '{}');

  -- 1. The trigger created both profiles, name empty, default time zone
  select count(*) into n from public.profiles
  where user_id in (a, b) and display_name is null and timezone = 'Europe/Rome';
  if n <> 2 then raise exception 'FAIL 1: profili non creati dal trigger (%)', n; end if;
  checks := checks + 1;

  -- ------------------------------------------------------------- anon
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

  -- 2-5. anon cannot read any table
  foreach t in array array[
    'profiles', 'households', 'household_members', 'household_invites',
    'shopping_categories', 'templates', 'lists', 'products', 'list_items', 'stores', 'product_prices',
    'calendars', 'events', 'event_exceptions', 'occurrence_status', 'waste_types',
    'field_definitions', 'project_sections', 'section_items',
    'expense_categories', 'expenses', 'expense_budgets'
  ] loop
    begin
      execute format('select 1 from public.%I limit 1', t);
      raise exception 'FAIL 2: anon legge %', t;
    exception when others then
      if sqlstate <> '42501' then raise; end if;
      checks := checks + 1;
    end;
  end loop;

  -- 6. anon cannot call the functions
  begin
    perform public.create_household('Casa anon');
    raise exception 'FAIL 6: anon crea una casa';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- 6b. The one exception for anon: keep_alive() answers with the clock only
  if public.keep_alive() is null then
    raise exception 'FAIL 6b: keep_alive non risponde';
  end if;
  checks := checks + 1;

  -- ------------------------------------------------------------- A and B create their houses
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  ha := public.create_household('Casa A');
  checks := checks + 1; -- 7

  -- 8. A second house for A is refused
  begin
    perform public.create_household('Casa A bis');
    raise exception 'FAIL 8: seconda casa consentita';
  exception when others then
    if sqlerrm <> 'already_in_household' then raise; end if;
    checks := checks + 1;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  hb := public.create_household('Casa B');
  checks := checks + 1; -- 9

  -- ------------------------------------------------------------- A: isolation
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- 10. A sees only its own house
  select count(*) into n from public.households;
  if n <> 1 or not exists (select 1 from public.households where id = ha) then
    raise exception 'FAIL 10: A vede % case', n;
  end if;
  checks := checks + 1;

  -- 11. A sees only its own membership
  select count(*) into n from public.household_members;
  if n <> 1 then raise exception 'FAIL 11: A vede % membri', n; end if;
  checks := checks + 1;

  -- 12. A sees only its own profile (B is not a housemate)
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL 12: A vede % profili', n; end if;
  checks := checks + 1;

  -- 13. A cannot rename B's house (RLS: zero rows touched)
  update public.households set name = 'Preso da A' where id = hb;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 13: A rinomina la casa di B'; end if;
  checks := checks + 1;

  -- 14. A cannot change B's profile
  update public.profiles set display_name = 'Preso da A' where user_id = b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 14: A modifica il profilo di B'; end if;
  checks := checks + 1;

  -- 15. A can change its own profile and rename its own house
  update public.profiles set display_name = 'Prova Uno' where user_id = a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL 15: A non modifica il proprio profilo'; end if;
  update public.households set name = 'Casa A rinominata' where id = ha;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL 15: A non rinomina la propria casa'; end if;
  checks := checks + 1;

  -- 16. Unknown time zone refused
  begin
    update public.profiles set timezone = 'Europe/Roma' where user_id = a;
    raise exception 'FAIL 16: fuso orario inesistente accettato';
  exception when others then
    if sqlerrm <> 'invalid_timezone' then raise; end if;
    checks := checks + 1;
  end;

  -- 17. Columns outside the GRANT cannot be changed
  begin
    update public.households set created_by = b where id = ha;
    raise exception 'FAIL 17: A modifica created_by';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- 18-21. No direct INSERT / DELETE, no direct membership changes
  begin
    insert into public.households (name) values ('Casa diretta');
    raise exception 'FAIL 18: insert diretto in households';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;
  begin
    delete from public.households where id = ha;
    raise exception 'FAIL 19: delete diretto in households';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;
  begin
    insert into public.household_members (household_id, user_id, role) values (hb, a, 'owner');
    raise exception 'FAIL 20: A si aggiunge alla casa di B';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;
  begin
    update public.household_members set role = 'member' where user_id = a;
    raise exception 'FAIL 21: A cambia il proprio ruolo';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- ------------------------------------------------------------- shopping list (A)
  -- S1. Each new house got the 10 starting categories; A sees only its own
  select count(*) into n from public.shopping_categories;
  if n <> 10 then raise exception 'FAIL S1: A vede % categorie', n; end if;
  checks := checks + 1;

  -- An id of B's categories, read as admin (A cannot see them)
  perform set_config('role', 'postgres', true);
  select id into cat_b from public.shopping_categories where household_id = hb order by position limit 1;
  select count(*) into n from public.shopping_categories where household_id = hb;
  perform set_config('role', 'authenticated', true);
  if cat_b is null or n <> 10 then raise exception 'FAIL S1: categorie di B mancanti (%)', n; end if;

  select id into cat_a from public.shopping_categories where household_id = ha order by position limit 1;

  -- S2. A adds an item: the database records the product in the catalog
  insert into public.lists (household_id, name) values (ha, 'Spesa A') returning id into list_a;
  insert into public.list_items (household_id, list_id, name, quantity, unit, category_id)
  values (ha, list_a, 'Latte', 2, 'l', cat_a)
  returning id, product_id into item_a, prod_a;
  select count(*) into n from public.products
  where id = prod_a and use_count = 1 and default_quantity = 2 and default_unit = 'l' and category_id = cat_a;
  if prod_a is null or n <> 1 then raise exception 'FAIL S2: catalogo non aggiornato'; end if;
  checks := checks + 1;

  -- S3. Same product with other case and spaces: one entry, 2 uses, quantity of the last time
  insert into public.list_items (household_id, list_id, name) values (ha, list_a, 'LATTE')
  returning id, product_id into item_a2, prod_a2;
  select count(*) into n from public.products
  where id = prod_a and use_count = 2 and default_quantity is null and category_id = cat_a;
  if prod_a2 <> prod_a or n <> 1 then raise exception 'FAIL S3: prodotto duplicato o dati abituali errati'; end if;
  checks := checks + 1;

  -- S4. Who checked and when is written by the database; unchecking clears it
  update public.list_items set checked = true where id = item_a;
  select count(*) into n from public.list_items
  where id = item_a and checked_by = a and checked_at is not null;
  if n <> 1 then raise exception 'FAIL S4: spunta senza autore o data'; end if;
  update public.list_items set checked = false where id = item_a;
  select count(*) into n from public.list_items
  where id = item_a and checked_by is null and checked_at is null;
  if n <> 1 then raise exception 'FAIL S4: togliere la spunta non pulisce autore e data'; end if;
  checks := checks + 1;

  -- S5-S7. Columns the app must not choose
  begin
    update public.list_items set checked_by = b where id = item_a;
    raise exception 'FAIL S5: checked_by scrivibile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;
  begin
    update public.list_items set product_id = null where id = item_a;
    raise exception 'FAIL S6: product_id scrivibile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;
  begin
    insert into public.templates (household_id, target_type, name, is_builtin)
    values (ha, 'list', 'Finto di sistema', true);
    raise exception 'FAIL S7: is_builtin scrivibile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- S8. Nothing goes across households: item in B's house, or with B's category
  begin
    insert into public.list_items (household_id, list_id, name) values (hb, list_a, 'Travaso');
    raise exception 'FAIL S8: voce nella casa di B';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
  end;
  begin
    insert into public.list_items (household_id, list_id, name, category_id)
    values (ha, list_a, 'Travaso', cat_b);
    raise exception 'FAIL S8: categoria di B usata da A';
  exception when others then
    if sqlstate <> '23503' then raise; end if;
    checks := checks + 1;
  end;

  -- S9. A cannot change or delete B's categories (RLS: zero rows touched)
  update public.shopping_categories set name = 'Preso da A' where id = cat_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL S9: A modifica una categoria di B'; end if;
  delete from public.shopping_categories where id = cat_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL S9: A elimina una categoria di B'; end if;
  checks := checks + 1;

  -- S10. Templates: only lists, events and calendars (Fase 5); content must be an object
  insert into public.templates (household_id, target_type, name, payload)
  values (ha, 'list', 'Spesa settimanale', '{"items": []}') returning id into tpl_a;
  insert into public.templates (household_id, target_type, name) values (ha, 'event', 'Evento');
  insert into public.templates (household_id, target_type, name) values (ha, 'calendar', 'Calendario');
  begin
    insert into public.templates (household_id, target_type, name) values (ha, 'recipe', 'Ricetta');
    raise exception 'FAIL S10: target_type non previsto accettato';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- S16. A links its list to its own template, and can unlink it (migration lists_template_link)
  update public.lists set template_id = tpl_a where id = list_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL S16: A non collega la lista al proprio modello'; end if;
  update public.lists set template_id = null where id = list_a;
  update public.lists set template_id = tpl_a where id = list_a;
  checks := checks + 1;

  -- S17. ...but never to a template of another house (B's, made as admin)
  perform set_config('role', 'postgres', true);
  insert into public.templates (household_id, target_type, name) values (hb, 'list', 'Modello di B')
  returning id into tpl_b;
  perform set_config('role', 'authenticated', true);
  begin
    update public.lists set template_id = tpl_b where id = list_a;
    raise exception 'FAIL S17: lista di A collegata a un modello di B';
  exception when others then
    if sqlstate <> '23503' then raise; end if;
    checks := checks + 1;
  end;

  -- S18. The other columns of a list stay closed (e.g. the house)
  begin
    update public.lists set household_id = hb where id = list_a;
    raise exception 'FAIL S18: household_id di una lista scrivibile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- S11. Price history (version 2): rows are added, never changed
  insert into public.product_prices (household_id, product_id, price_cents) values (ha, prod_a, 129);
  begin
    update public.product_prices set price_cents = 1 where product_id = prod_a;
    raise exception 'FAIL S11: prezzo modificabile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- S12. Deleting a category keeps its items, without category
  delete from public.shopping_categories where id = cat_a;
  select count(*) into n from public.list_items where id = item_a and category_id is null;
  if n <> 1 then raise exception 'FAIL S12: voce persa o categoria rimasta'; end if;
  checks := checks + 1;

  -- ------------------------------------------------------------- calendars (A)
  -- C1. Each new house got the shared "Casa" and "Differenziata" calendars; A sees only its own
  select count(*) into n from public.calendars;
  if n <> 2 then raise exception 'FAIL C1: A vede % calendari', n; end if;
  select id into cal_a from public.calendars
  where household_id = ha and name = 'Casa' and kind = 'standard' and visibility = 'shared' and owner_id is null;
  if cal_a is null then raise exception 'FAIL C1: calendario "Casa" mancante'; end if;
  perform set_config('role', 'postgres', true);
  select id into cal_b from public.calendars where household_id = hb and kind = 'standard';
  perform set_config('role', 'authenticated', true);
  if cal_b is null then raise exception 'FAIL C1: calendario di B mancante'; end if;
  checks := checks + 1;

  -- C2. A private calendar: the database sets its owner
  insert into public.calendars (household_id, name, icon, color, visibility, track_done)
  values (ha, 'Personale A', '🔒', '#2563eb', 'private', true) returning id into cal_priv;
  select count(*) into n from public.calendars where id = cal_priv and owner_id = a;
  if n <> 1 then raise exception 'FAIL C2: proprietario non impostato'; end if;
  checks := checks + 1;

  -- C3. The owner cannot be chosen by the app
  begin
    update public.calendars set owner_id = b where id = cal_priv;
    raise exception 'FAIL C3: owner_id scrivibile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- C4. Events: timed in "Casa", all-day repeating in the private calendar
  insert into public.events (household_id, calendar_id, title, start_at, end_at)
  values (ha, cal_a, 'Idraulico', '2027-03-28 08:00+00', '2027-03-28 09:00+00')
  returning id into ev_a;
  insert into public.events (household_id, calendar_id, title, all_day, start_date, end_date, rrule)
  values (ha, cal_priv, 'Pastiglie', true, '2027-01-01', '2027-01-01', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH;UNTIL=20270331')
  returning id into ev_priv;
  checks := checks + 1;

  -- C5-C8. Inconsistent times, unknown rule shapes and time zones are refused
  begin
    insert into public.events (household_id, calendar_id, title, all_day, start_date, end_date, start_at)
    values (ha, cal_a, 'Misto', true, '2027-01-01', '2027-01-01', now());
    raise exception 'FAIL C5: evento con data e orario insieme';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;
  begin
    insert into public.events (household_id, calendar_id, title, start_at, end_at)
    values (ha, cal_a, 'Al contrario', '2027-01-02 10:00+00', '2027-01-02 09:00+00');
    raise exception 'FAIL C6: fine prima dell''inizio';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;
  begin
    insert into public.events (household_id, calendar_id, title, start_at, end_at, rrule)
    values (ha, cal_a, 'Ogni ora', now(), now(), 'FREQ=HOURLY');
    raise exception 'FAIL C7: regola non prevista accettata';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;
  begin
    insert into public.events (household_id, calendar_id, title, start_at, end_at, timezone)
    values (ha, cal_a, 'Fuso', now(), now(), 'Europe/Roma');
    raise exception 'FAIL C8: fuso orario inesistente accettato';
  exception when others then
    if sqlerrm <> 'invalid_timezone' then raise; end if;
    checks := checks + 1;
  end;

  -- C8b. Event color (migration 8): optional, writable, only "#rrggbb"
  if (select color from public.events where id = ev_a) is not null then
    raise exception 'FAIL C8b: colore dell''evento non vuoto di partenza';
  end if;
  update public.events set color = '#2563eb' where id = ev_a;
  if (select color from public.events where id = ev_a) <> '#2563eb' then
    raise exception 'FAIL C8b: colore dell''evento non salvato';
  end if;
  update public.events set color = null where id = ev_a;
  checks := checks + 1;
  begin
    update public.events set color = 'blue' where id = ev_a;
    raise exception 'FAIL C8c: colore non valido accettato';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- C9. Exceptions: one per occurrence; a moved one needs its new times
  insert into public.event_exceptions (household_id, event_id, occurrence_key, action)
  values (ha, ev_priv, '2027-01-04', 'cancelled');
  begin
    insert into public.event_exceptions (household_id, event_id, occurrence_key, action)
    values (ha, ev_priv, '2027-01-04', 'cancelled');
    raise exception 'FAIL C9: due eccezioni per la stessa occorrenza';
  exception when others then
    if sqlstate <> '23505' then raise; end if;
  end;
  begin
    insert into public.event_exceptions (household_id, event_id, occurrence_key, action)
    values (ha, ev_priv, '2027-01-07', 'moved');
    raise exception 'FAIL C9: spostamento senza nuova data';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- C10. "Done": who and when written by the database; undoing clears them
  insert into public.occurrence_status (household_id, event_id, occurrence_key)
  values (ha, ev_a, '2027-03-28');
  select count(*) into n from public.occurrence_status
  where event_id = ev_a and done and done_by = a and done_at is not null;
  if n <> 1 then raise exception 'FAIL C10: fatto senza autore o data'; end if;
  -- Same occurrence again (offline queue sending twice): one row
  insert into public.occurrence_status (household_id, event_id, occurrence_key, done)
  values (ha, ev_a, '2027-03-28', false)
  on conflict (event_id, occurrence_key) do update set done = excluded.done;
  select count(*) into n from public.occurrence_status
  where event_id = ev_a and not done and done_by is null and done_at is null;
  if n <> 1 then raise exception 'FAIL C10: togliere il fatto non pulisce autore e data'; end if;
  checks := checks + 1;
  begin
    update public.occurrence_status set done_by = b where event_id = ev_a;
    raise exception 'FAIL C11: done_by scrivibile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- C12. Nothing across households: event in B's calendar or in B's house
  begin
    insert into public.events (household_id, calendar_id, title, start_at, end_at)
    values (ha, cal_b, 'Travaso', now(), now());
    raise exception 'FAIL C12: evento di A nel calendario di B';
  exception when others then
    -- Refused by RLS (B's calendar is not reachable) before the foreign key
    if sqlstate not in ('42501', '23503') then raise; end if;
  end;
  begin
    insert into public.events (household_id, calendar_id, title, start_at, end_at)
    values (hb, cal_b, 'Travaso', now(), now());
    raise exception 'FAIL C12: evento nella casa di B';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- C13. Deleting a calendar deletes its events
  insert into public.calendars (household_id, name, icon, color)
  values (ha, 'Da eliminare', '🗑️', '#57534e') returning id into ev_tmp;
  insert into public.events (household_id, calendar_id, title, start_at, end_at)
  values (ha, ev_tmp, 'Sparisce', now(), now());
  delete from public.calendars where id = ev_tmp;
  select count(*) into n from public.events where calendar_id = ev_tmp;
  if n <> 0 then raise exception 'FAIL C13: eventi rimasti senza calendario'; end if;
  checks := checks + 1;

  -- ------------------------------------------------------------- waste collection (A)
  -- W1. A's house got the shared waste calendar and the five starting types
  select id into cal_w from public.calendars
  where household_id = ha and kind = 'waste' and name = 'Differenziata'
    and visibility = 'shared' and not track_done;
  if cal_w is null then raise exception 'FAIL W1: calendario Differenziata mancante'; end if;
  select count(*) into n from public.waste_types;
  if n <> 5 then raise exception 'FAIL W1: A vede % tipi di rifiuto', n; end if;
  select id into wt_a from public.waste_types where household_id = ha and name = 'Carta e cartone';
  if wt_a is null then raise exception 'FAIL W1: tipo "Carta e cartone" mancante'; end if;
  checks := checks + 1;

  -- W2. The kind of a calendar is chosen only by the database
  begin
    update public.calendars set kind = 'standard' where id = cal_w;
    raise exception 'FAIL W2: tipo del calendario modificabile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
  end;
  begin
    insert into public.calendars (household_id, name, icon, color, kind)
    values (ha, 'Seconda differenziata', '♻️', '#16a34a', 'waste');
    raise exception 'FAIL W2: calendario Differenziata creato dall''app';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- W3. The waste calendar stays shared, and there is one per house
  begin
    update public.calendars set visibility = 'private' where id = cal_w;
    raise exception 'FAIL W3: Differenziata resa personale';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  perform set_config('role', 'postgres', true);
  begin
    insert into public.calendars (household_id, name, icon, color, kind)
    values (ha, 'Seconda differenziata', '♻️', '#16a34a', 'waste');
    raise exception 'FAIL W3: due calendari Differenziata nella stessa casa';
  exception when others then
    if sqlstate <> '23505' then raise; end if;
    checks := checks + 1;
  end;
  perform set_config('role', 'authenticated', true);

  -- W4. A collection needs a type; a type outside the waste calendar is refused
  begin
    insert into public.events (household_id, calendar_id, title, all_day, start_date, end_date)
    values (ha, cal_w, 'Senza tipo', true, '2027-01-05', '2027-01-05');
    raise exception 'FAIL W4: raccolta senza tipo accettata';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  begin
    insert into public.events (household_id, calendar_id, waste_type_id, title, start_at, end_at)
    values (ha, cal_a, wt_a, 'Fuori posto', now(), now());
    raise exception 'FAIL W4: tipo di rifiuto in un calendario normale';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- W5. Title and color of a collection come from its type; chosen dates kept
  insert into public.events
    (household_id, calendar_id, waste_type_id, title, all_day, start_date, end_date, rdates)
  values (ha, cal_w, wt_a, 'x', true, '2027-01-05', '2027-01-05',
          array['2027-01-05', '2027-01-19', '2027-02-02']::date[])
  returning id into ev_w;
  select count(*) into n from public.events
  where id = ev_w and title = 'Carta e cartone' and color = '#2563eb' and cardinality(rdates) = 3;
  if n <> 1 then raise exception 'FAIL W5: titolo, colore o date della raccolta sbagliati'; end if;
  checks := checks + 1;

  -- W6. Chosen dates: in order, no repeats, no empty list
  foreach t in array array['{2027-01-19,2027-01-05}', '{2027-01-05,2027-01-05}', '{}', '{2027-01-05,NULL}'] loop
    begin
      update public.events set rdates = t::date[] where id = ev_w;
      raise exception 'FAIL W6: date scelte non valide accettate (%)', t;
    exception when others then
      if sqlstate <> '23514' then raise; end if;
      checks := checks + 1;
    end;
  end loop;

  -- W7. A renamed or recolored type: its collections follow
  update public.waste_types set name = 'Carta', color = '#0891b2' where id = wt_a;
  select count(*) into n from public.events where id = ev_w and title = 'Carta' and color = '#0891b2';
  if n <> 1 then raise exception 'FAIL W7: la raccolta non segue il tipo'; end if;
  checks := checks + 1;

  -- W8. Types: only allowed values; created_by not writable
  begin
    insert into public.waste_types (household_id, name, icon, color) values (ha, 'Verde', '🌿', 'green');
    raise exception 'FAIL W8: colore del tipo non valido accettato';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  begin
    update public.waste_types set created_by = a where id = wt_a;
    raise exception 'FAIL W8: created_by del tipo scrivibile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- W9. Deleting a type deletes its collections
  insert into public.waste_types (household_id, name, icon, color)
  values (ha, 'Ingombranti', '🛋️', '#9333ea') returning id into wt_tmp;
  insert into public.events (household_id, calendar_id, waste_type_id, title, all_day, start_date, end_date)
  values (ha, cal_w, wt_tmp, 'x', true, '2027-03-01', '2027-03-01');
  delete from public.waste_types where id = wt_tmp;
  select count(*) into n from public.events where waste_type_id = wt_tmp;
  if n <> 0 then raise exception 'FAIL W9: raccolte rimaste senza tipo'; end if;
  checks := checks + 1;

  -- ------------------------------------------------------------- templates, fields, projects (A)
  -- F1. A's house got the four starting templates (two projects, two calendars)
  select count(*) into n from public.templates
  where household_id = ha and is_builtin
    and ((target_type = 'event' and name in ('Trasloco', 'Vacanza'))
      or (target_type = 'calendar' and name in ('Manutenzioni', 'Compleanni')));
  if n <> 4 then raise exception 'FAIL F1: % modelli di partenza', n; end if;
  checks := checks + 1;

  -- F2. Fields of a calendar and of a list; one key per owner, exactly one owner
  insert into public.field_definitions (household_id, calendar_id, key, label, field_type, options)
  values (ha, cal_a, 'costo', 'Costo', 'number', '{"unit": "€"}') returning id into fd_a;
  insert into public.field_definitions (household_id, list_id, key, label, field_type)
  values (ha, list_a, 'marca', 'Marca', 'text');
  begin
    insert into public.field_definitions (household_id, calendar_id, key, label, field_type)
    values (ha, cal_a, 'costo', 'Altro costo', 'number');
    raise exception 'FAIL F2: chiave doppia nello stesso calendario';
  exception when others then
    if sqlstate <> '23505' then raise; end if;
  end;
  begin
    insert into public.field_definitions (household_id, calendar_id, list_id, key, label, field_type)
    values (ha, cal_a, list_a, 'doppio', 'Doppio', 'text');
    raise exception 'FAIL F2: campo di un calendario e di una lista insieme';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  begin
    insert into public.field_definitions (household_id, key, label, field_type)
    values (ha, 'orfano', 'Orfano', 'text');
    raise exception 'FAIL F2: campo senza calendario né lista';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- F3. No fields on the waste calendar; no unknown types
  begin
    insert into public.field_definitions (household_id, calendar_id, key, label, field_type)
    values (ha, cal_w, 'peso', 'Peso', 'number');
    raise exception 'FAIL F3: campo sulla Differenziata';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  begin
    insert into public.field_definitions (household_id, calendar_id, key, label, field_type)
    values (ha, cal_a, 'foto', 'Foto', 'photo');
    raise exception 'FAIL F3: tipo di campo non previsto';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- F4. Label can change; key, type and owner cannot
  update public.field_definitions set label = 'Spesa' where id = fd_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL F4: nome del campo non modificabile'; end if;
  foreach t in array array[
    'update public.field_definitions set key = ''altro'' where id = $1',
    'update public.field_definitions set field_type = ''text'' where id = $1',
    'update public.field_definitions set calendar_id = null where id = $1'
  ] loop
    begin
      execute t using fd_a;
      raise exception 'FAIL F4: colonna del campo scrivibile (%)', t;
    exception when others then
      if sqlstate <> '42501' then raise; end if;
    end;
  end loop;
  checks := checks + 1;

  -- F5. No fields in B's calendar or in B's house
  begin
    insert into public.field_definitions (household_id, calendar_id, key, label, field_type)
    values (ha, cal_b, 'travaso', 'Travaso', 'text');
    raise exception 'FAIL F5: campo di A nel calendario di B';
  exception when others then
    if sqlstate not in ('42501', '23503') then raise; end if;
  end;
  begin
    insert into public.field_definitions (household_id, calendar_id, key, label, field_type)
    values (hb, cal_b, 'travaso', 'Travaso', 'text');
    raise exception 'FAIL F5: campo nella casa di B';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- F6. A project happens once and is never a collection
  begin
    insert into public.events (household_id, calendar_id, title, all_day, start_date, end_date, rrule, is_project)
    values (ha, cal_a, 'Progetto ripetuto', true, '2027-04-01', '2027-04-01', 'FREQ=DAILY', true);
    raise exception 'FAIL F6: progetto che si ripete';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  begin
    update public.events set is_project = true where id = ev_w;
    raise exception 'FAIL F6: raccolta trasformata in progetto';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- F7. Sections only on projects; who checked an item is written by the database
  begin
    insert into public.project_sections (household_id, event_id, title, section_type)
    values (ha, ev_a, 'Fuori posto', 'checklist');
    raise exception 'FAIL F7: sezione su un evento che non è un progetto';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  insert into public.events (household_id, calendar_id, title, all_day, start_date, end_date, is_project)
  values (ha, cal_a, 'Trasloco', true, '2027-05-01', '2027-05-02', true) returning id into ev_p;
  insert into public.project_sections (household_id, event_id, title, section_type)
  values (ha, ev_p, 'Da fare', 'checklist') returning id into sec_a;
  insert into public.section_items (household_id, section_id, text)
  values (ha, sec_a, 'Scatoloni') returning id into si_a;
  insert into public.section_items (household_id, section_id, text) values (ha, sec_a, 'Nastro');
  update public.section_items set checked = true where id = si_a;
  select count(*) into n from public.section_items
  where id = si_a and checked_by = a and checked_at is not null;
  if n <> 1 then raise exception 'FAIL F7: spunta senza autore o data'; end if;
  checks := checks + 1;
  begin
    update public.section_items set checked_by = b where id = si_a;
    raise exception 'FAIL F7: checked_by scrivibile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- F8. A project with sections stays a project and does not start repeating
  begin
    update public.events set is_project = false where id = ev_p;
    raise exception 'FAIL F8: progetto con sezioni non più progetto';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  begin
    update public.events set rrule = 'FREQ=WEEKLY' where id = ev_p;
    raise exception 'FAIL F8: progetto con ripetizione';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- F9. Events and calendars link to a template of their own house only
  update public.events set template_id = tpl_a where id = ev_p;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL F9: evento non collegato al modello'; end if;
  update public.calendars set template_id = tpl_a where id = cal_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL F9: calendario non collegato al modello'; end if;
  begin
    update public.events set template_id = tpl_b where id = ev_p;
    raise exception 'FAIL F9: evento collegato a un modello di B';
  exception when others then
    if sqlstate <> '23503' then raise; end if;
  end;
  begin
    update public.calendars set template_id = tpl_b where id = cal_a;
    raise exception 'FAIL F9: calendario collegato a un modello di B';
  exception when others then
    if sqlstate <> '23503' then raise; end if;
    checks := checks + 1;
  end;

  -- F10. Values of the custom fields: at most 16 KB
  update public.events set custom_fields = '{"costo": 120}' where id = ev_a;
  begin
    update public.events set custom_fields = jsonb_build_object('x', repeat('a', 17000)) where id = ev_a;
    raise exception 'FAIL F10: valori troppo grandi accettati';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- F11. Fields and a project in A's private calendar (checked later with B)
  insert into public.field_definitions (household_id, calendar_id, key, label, field_type)
  values (ha, cal_priv, 'dose', 'Dose', 'text');
  insert into public.events (household_id, calendar_id, title, all_day, start_date, end_date, is_project)
  values (ha, cal_priv, 'Sorpresa', true, '2027-06-01', '2027-06-01', true) returning id into ev_pp;
  insert into public.project_sections (household_id, event_id, title, section_type)
  values (ha, ev_pp, 'Idee', 'checklist');
  checks := checks + 1;

  -- F12. Deleting a project deletes its sections and items
  insert into public.events (household_id, calendar_id, title, all_day, start_date, end_date, is_project)
  values (ha, cal_a, 'Da eliminare', true, '2027-07-01', '2027-07-01', true) returning id into ev_tmp;
  insert into public.project_sections (household_id, event_id, title, section_type)
  values (ha, ev_tmp, 'Elenco', 'list') returning id into sec_tmp;
  insert into public.section_items (household_id, section_id, text) values (ha, sec_tmp, 'Sparisce');
  delete from public.events where id = ev_tmp;
  select count(*) into n from public.section_items where section_id = sec_tmp;
  if n <> 0 then raise exception 'FAIL F12: voci rimaste senza progetto'; end if;
  select count(*) into n from public.project_sections where id = sec_tmp;
  if n <> 0 then raise exception 'FAIL F12: sezione rimasta senza progetto'; end if;
  checks := checks + 1;

  -- ------------------------------------------------------------- projects without a calendar (A)
  -- N1. The starting projects Trasloco and Vacanza have no calendar
  select count(*) into n from public.templates
  where household_id = ha and is_builtin and target_type = 'event'
    and payload -> 'event' -> 'noCalendar' = 'true'::jsonb;
  if n <> 2 then raise exception 'FAIL N1: % modelli di partenza senza calendario', n; end if;
  checks := checks + 1;

  -- N2. An ordinary event never lacks a calendar (nor does a waste collection)
  begin
    insert into public.events (household_id, title, all_day, start_date, end_date)
    values (ha, 'Senza calendario', true, '2027-08-01', '2027-08-01');
    raise exception 'FAIL N2: evento normale senza calendario';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  begin
    insert into public.events (household_id, waste_type_id, title, all_day, start_date, end_date, is_project)
    values (ha, wt_a, 'x', true, '2027-08-01', '2027-08-01', true);
    raise exception 'FAIL N2: raccolta senza calendario';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- N3. A project without a calendar, with a section and an item; it cannot
  -- stop being a project while it has no calendar
  insert into public.events (household_id, title, all_day, start_date, end_date, is_project)
  values (ha, 'Trasloco', true, '2027-08-01', '2027-08-01', true) returning id into ev_nc;
  insert into public.project_sections (household_id, event_id, title, section_type)
  values (ha, ev_nc, 'Da fare', 'checklist') returning id into sec_nc;
  insert into public.section_items (household_id, section_id, text)
  values (ha, sec_nc, 'Scatoloni') returning id into si_nc;
  insert into public.occurrence_status (household_id, event_id, occurrence_key)
  values (ha, ev_nc, '2027-08-01');
  begin
    update public.events set is_project = false where id = ev_nc;
    raise exception 'FAIL N3: progetto senza calendario diventato evento normale';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
    checks := checks + 1;
  end;

  -- N4. Into a calendar and back out of it
  update public.events set calendar_id = cal_a where id = ev_nc;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL N4: progetto non spostato in un calendario'; end if;
  update public.events set calendar_id = null where id = ev_nc;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL N4: progetto non tolto dal calendario'; end if;
  checks := checks + 1;

  -- N5. No project without a calendar in another house
  begin
    insert into public.events (household_id, title, all_day, start_date, end_date, is_project)
    values (hb, 'Intruso', true, '2027-08-01', '2027-08-01', true);
    raise exception 'FAIL N5: progetto senza calendario nella casa di B';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- N6. anon sees nothing of it
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  foreach t in array array['events', 'project_sections', 'section_items', 'occurrence_status'] loop
    begin
      execute format('select 1 from public.%I where household_id = %L limit 1', t, ha);
      raise exception 'FAIL N6: anon legge % senza calendario', t;
    exception when others then
      if sqlstate <> '42501' then raise; end if;
    end;
  end loop;
  checks := checks + 1;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- ------------------------------------------------------------- expenses (A)
  -- E1. Each new house got the seven starting categories, without budgets
  select count(*) into n from public.expense_categories where household_id = ha;
  if n <> 7 then raise exception 'FAIL E1: % categorie delle spese di partenza', n; end if;
  select count(*) into n from public.expense_budgets where household_id = ha;
  if n <> 0 then raise exception 'FAIL E1: budget di partenza presenti (%)', n; end if;
  select id into ecat_a from public.expense_categories where household_id = ha and name = 'Alimentari';
  select id into ecat_a2 from public.expense_categories where household_id = ha and name = 'Altro';
  checks := checks + 1;

  -- E2. An expense paid by A; the author is written by the database
  insert into public.expenses (household_id, spent_on, amount_cents, category_id, paid_by, note)
  values (ha, '2027-03-31', 1250, ecat_a, a, 'Spesa grande')
  returning id into exp_a;
  select count(*) into n from public.expenses where id = exp_a and created_by = a;
  if n <> 1 then raise exception 'FAIL E2: spesa non creata o autore sbagliato'; end if;
  insert into public.expenses (household_id, spent_on, amount_cents)
  values (ha, '2027-04-01', 99);
  checks := checks + 1;

  -- E3. Amount above zero and within the limit; no blank note
  foreach t in array array['0', '-100', '100000001'] loop
    begin
      execute format('insert into public.expenses (household_id, spent_on, amount_cents) values (%L, %L, %s)',
        ha, '2027-03-01', t);
      raise exception 'FAIL E3: importo % accettato', t;
    exception when others then
      if sqlstate <> '23514' then raise; end if;
    end;
  end loop;
  begin
    insert into public.expenses (household_id, spent_on, amount_cents, note) values (ha, '2027-03-01', 100, ' ');
    raise exception 'FAIL E3: nota vuota accettata';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  checks := checks + 1;

  -- E4. "Who paid" is a member of the same house (B is not, yet)
  begin
    insert into public.expenses (household_id, spent_on, amount_cents, paid_by) values (ha, '2027-03-01', 100, b);
    raise exception 'FAIL E4: pagata da chi non è della casa';
  exception when others then
    if sqlstate <> '23503' then raise; end if;
    checks := checks + 1;
  end;

  -- E5. The author cannot be chosen by the app
  begin
    insert into public.expenses (household_id, spent_on, amount_cents, created_by) values (ha, '2027-03-01', 100, b);
    raise exception 'FAIL E5: autore della spesa scelto dall''app';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- E6. Budgets: from the first day of a month, one row per month; only the
  -- amount can change; "no budget from this month" is a row without amount
  insert into public.expense_budgets (household_id, category_id, valid_from, amount_cents)
  values (ha, ecat_a, '2027-01-01', 40000)
  returning id into bud_a;
  insert into public.expense_budgets (household_id, category_id, valid_from, amount_cents)
  values (ha, ecat_a, '2027-06-01', null);
  update public.expense_budgets set amount_cents = 45000 where id = bud_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL E6: importo del budget non modificato'; end if;
  begin
    insert into public.expense_budgets (household_id, category_id, valid_from, amount_cents)
    values (ha, ecat_a, '2027-02-15', 100);
    raise exception 'FAIL E6: budget non dal primo del mese';
  exception when others then
    if sqlstate <> '23514' then raise; end if;
  end;
  begin
    insert into public.expense_budgets (household_id, category_id, valid_from, amount_cents)
    values (ha, ecat_a, '2027-01-01', 100);
    raise exception 'FAIL E6: due budget nello stesso mese';
  exception when others then
    if sqlstate <> '23505' then raise; end if;
  end;
  begin
    update public.expense_budgets set valid_from = '2027-02-01' where id = bud_a;
    raise exception 'FAIL E6: mese del budget modificato';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
  end;
  checks := checks + 1;

  -- E7. Nothing across households: expense or budget in B's house, or with
  -- B's category
  perform set_config('role', 'postgres', true);
  select id into ecat_b from public.expense_categories where household_id = hb and name = 'Alimentari';
  perform set_config('role', 'authenticated', true);
  begin
    insert into public.expenses (household_id, spent_on, amount_cents) values (hb, '2027-03-01', 100);
    raise exception 'FAIL E7: spesa nella casa di B';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
  end;
  begin
    insert into public.expenses (household_id, spent_on, amount_cents, category_id) values (ha, '2027-03-01', 100, ecat_b);
    raise exception 'FAIL E7: spesa con una categoria di B';
  exception when others then
    if sqlstate <> '23503' then raise; end if;
  end;
  begin
    insert into public.expense_budgets (household_id, category_id, valid_from, amount_cents)
    values (ha, ecat_b, '2027-01-01', 100);
    raise exception 'FAIL E7: budget per una categoria di B';
  exception when others then
    if sqlstate <> '23503' then raise; end if;
  end;
  checks := checks + 1;

  -- E8. Deleting a category keeps its expenses, without category, and
  -- deletes its budgets
  update public.expenses set category_id = ecat_a2 where id = exp_a;
  insert into public.expense_budgets (household_id, category_id, valid_from, amount_cents)
  values (ha, ecat_a2, '2027-01-01', 1000);
  delete from public.expense_categories where id = ecat_a2;
  select count(*) into n from public.expenses where id = exp_a and category_id is null;
  if n <> 1 then raise exception 'FAIL E8: spesa persa o ancora con la categoria eliminata'; end if;
  select count(*) into n from public.expense_budgets where category_id = ecat_a2;
  if n <> 0 then raise exception 'FAIL E8: budget della categoria eliminata rimasti'; end if;
  update public.expenses set category_id = ecat_a where id = exp_a;
  checks := checks + 1;

  -- E9. anon sees nothing of the expenses
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  begin
    perform 1 from public.expenses where id = exp_a;
    raise exception 'FAIL E9: anon legge le spese';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- S13. B (other house) sees nothing of A's shopping data and cannot touch it
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.lists where household_id = ha;
  if n <> 0 then raise exception 'FAIL S13: B vede le liste di A'; end if;
  select count(*) into n from public.list_items where household_id = ha;
  if n <> 0 then raise exception 'FAIL S13: B vede le voci di A'; end if;
  select count(*) into n from public.products where household_id = ha;
  if n <> 0 then raise exception 'FAIL S13: B vede il catalogo di A'; end if;
  select count(*) into n from public.templates where household_id = ha;
  if n <> 0 then raise exception 'FAIL S13: B vede i modelli di A'; end if;
  select count(*) into n from public.product_prices where household_id = ha;
  if n <> 0 then raise exception 'FAIL S13: B vede i prezzi di A'; end if;
  update public.list_items set checked = true where id = item_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL S13: B spunta una voce di A'; end if;
  delete from public.lists where id = list_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL S13: B elimina una lista di A'; end if;
  update public.lists set template_id = null where id = list_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL S13: B scollega una lista di A dal modello'; end if;
  checks := checks + 1;

  -- C14. B (other house) sees nothing of A's calendars and cannot touch them
  select count(*) into n from public.calendars where household_id = ha;
  if n <> 0 then raise exception 'FAIL C14: B vede i calendari di A'; end if;
  select count(*) into n from public.events where household_id = ha;
  if n <> 0 then raise exception 'FAIL C14: B vede gli eventi di A'; end if;
  select count(*) into n from public.occurrence_status where household_id = ha;
  if n <> 0 then raise exception 'FAIL C14: B vede i "fatto" di A'; end if;
  update public.events set title = 'Preso da B' where id = ev_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C14: B modifica un evento di A'; end if;
  checks := checks + 1;

  -- W10. B (other house) sees nothing of A's waste types, cannot touch them
  -- nor use them in its own waste calendar
  select count(*) into n from public.waste_types where household_id = ha;
  if n <> 0 then raise exception 'FAIL W10: B vede i tipi di rifiuto di A'; end if;
  update public.waste_types set name = 'Preso da B' where id = wt_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL W10: B modifica un tipo di A'; end if;
  begin
    insert into public.events (household_id, calendar_id, waste_type_id, title, all_day, start_date, end_date)
    select hb, c.id, wt_a, 'x', true, '2027-01-05', '2027-01-05'
    from public.calendars c where c.household_id = hb and c.kind = 'waste';
    raise exception 'FAIL W10: B usa un tipo di rifiuto di A';
  exception when others then
    if sqlstate <> '23503' then raise; end if;
    checks := checks + 1;
  end;

  -- F13. B (other house) sees nothing of A's fields and projects and cannot touch them
  select count(*) into n from public.field_definitions where household_id = ha;
  if n <> 0 then raise exception 'FAIL F13: B vede i campi di A'; end if;
  select count(*) into n from public.project_sections where household_id = ha;
  if n <> 0 then raise exception 'FAIL F13: B vede le sezioni di A'; end if;
  select count(*) into n from public.section_items where household_id = ha;
  if n <> 0 then raise exception 'FAIL F13: B vede le voci delle sezioni di A'; end if;
  update public.section_items set checked = false where id = si_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL F13: B spunta una voce di A'; end if;
  begin
    insert into public.project_sections (household_id, event_id, title, section_type)
    values (hb, ev_p, 'Intrusa', 'text');
    raise exception 'FAIL F13: B aggiunge una sezione a un progetto di A';
  exception when others then
    if sqlstate not in ('42501', '23503') then raise; end if;
    checks := checks + 1;
  end;

  -- N7. B (other house) sees nothing of A's project without a calendar and
  -- cannot touch it
  select count(*) into n from public.events where id = ev_nc;
  if n <> 0 then raise exception 'FAIL N7: B vede il progetto senza calendario di A'; end if;
  select count(*) into n from public.section_items where id = si_nc;
  if n <> 0 then raise exception 'FAIL N7: B vede le voci del progetto senza calendario di A'; end if;
  update public.events set title = 'Preso da B' where id = ev_nc;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL N7: B modifica il progetto senza calendario di A'; end if;
  update public.section_items set checked = true where id = si_nc;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL N7: B spunta una voce del progetto senza calendario di A'; end if;
  checks := checks + 1;

  -- E10. B (other house) sees nothing of A's expenses and cannot touch them;
  -- B writes an expense of its own, paid by itself (used by E11)
  select count(*) into n from public.expenses where household_id = ha;
  if n <> 0 then raise exception 'FAIL E10: B vede le spese di A'; end if;
  select count(*) into n from public.expense_categories where household_id = ha;
  if n <> 0 then raise exception 'FAIL E10: B vede le categorie delle spese di A'; end if;
  select count(*) into n from public.expense_budgets where household_id = ha;
  if n <> 0 then raise exception 'FAIL E10: B vede i budget di A'; end if;
  update public.expenses set amount_cents = 1 where id = exp_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL E10: B modifica una spesa di A'; end if;
  delete from public.expense_budgets where id = bud_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL E10: B elimina un budget di A'; end if;
  insert into public.expenses (household_id, spent_on, amount_cents, paid_by)
  values (hb, '2027-03-02', 500, b)
  returning id into exp_bb;
  checks := checks + 1;

  -- E14. Expense tables are published for realtime
  select count(*) into n from pg_catalog.pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public'
    and tablename in ('expense_categories', 'expenses', 'expense_budgets');
  if n <> 3 then raise exception 'FAIL E14: % tabelle delle spese nel realtime', n; end if;
  checks := checks + 1;

  -- F14. The new tables are published for realtime
  select count(*) into n from pg_catalog.pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public'
    and tablename in ('field_definitions', 'project_sections', 'section_items');
  if n <> 3 then raise exception 'FAIL F14: % tabelle nuove nel realtime', n; end if;
  checks := checks + 1;

  -- S14. Shopping tables are published for realtime
  select count(*) into n from pg_catalog.pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public'
    and tablename in ('shopping_categories', 'lists', 'list_items', 'products');
  if n <> 4 then raise exception 'FAIL S14: % tabelle nel realtime', n; end if;
  checks := checks + 1;

  -- C15. Calendar tables are published for realtime
  select count(*) into n from pg_catalog.pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public'
    and tablename in ('calendars', 'events', 'event_exceptions', 'occurrence_status');
  if n <> 4 then raise exception 'FAIL C15: % tabelle dei calendari nel realtime', n; end if;
  checks := checks + 1;

  -- W11. Waste types are published for realtime
  select count(*) into n from pg_catalog.pg_publication_tables
  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'waste_types';
  if n <> 1 then raise exception 'FAIL W11: tipi di rifiuto non nel realtime'; end if;
  checks := checks + 1;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  -- ------------------------------------------------------------- invites
  -- 22. A creates an invite: format XXXX-XXXX-XXXX, 48 hours
  select invite_id, invite_code into inv_a, code_old from public.create_invite();
  if code_old !~ '^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$' then
    raise exception 'FAIL 22: formato codice inatteso';
  end if;
  select count(*) into n from public.household_invites
  where id = inv_a and expires_at between now() + interval '47 hours' and now() + interval '49 hours';
  if n <> 1 then raise exception 'FAIL 22: scadenza non di 48 ore'; end if;
  checks := checks + 1;

  -- 23. A new invite revokes the previous one: one open invite only
  select invite_id, invite_code into inv_a, code_a from public.create_invite();
  select count(*) into n from public.household_invites where used_at is null and revoked_at is null;
  if n <> 1 then raise exception 'FAIL 23: % inviti aperti', n; end if;
  checks := checks + 1;

  -- 24. The hash column is not readable
  begin
    perform code_hash from public.household_invites;
    raise exception 'FAIL 24: code_hash leggibile';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- 25-26. Signed-in users cannot use the Edge Function's functions
  begin
    perform public.invite_is_valid(code_a);
    raise exception 'FAIL 25: invite_is_valid usabile da authenticated';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;
  begin
    perform public.redeem_invite(code_a, a);
    raise exception 'FAIL 26: redeem_invite usabile da authenticated';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- 27. B does not see A's invites and cannot revoke them
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.household_invites where household_id = ha;
  if n <> 0 then raise exception 'FAIL 27: B vede gli inviti di A'; end if;
  begin
    perform public.revoke_invite(inv_a);
    raise exception 'FAIL 27: B revoca un invito di A';
  exception when others then
    if sqlerrm <> 'invite_not_found' then raise; end if;
    checks := checks + 1;
  end;

  -- ------------------------------------------------------------- redeem (service_role)
  -- B leaves its house (admin, test only) so it can join A's house
  perform set_config('role', 'postgres', true);
  delete from public.household_members where user_id = b;

  -- E11. B left its house (it was the only member): its expense stays, with
  -- "who paid" empty; leaving was not blocked
  select count(*) into n from public.expenses where id = exp_bb and paid_by is null;
  if n <> 1 then raise exception 'FAIL E11: spesa persa o "chi ha pagato" non svuotato'; end if;
  checks := checks + 1;

  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- 28. Revoked, wrong and valid codes; dashes and case do not matter
  if public.invite_is_valid(code_old) then raise exception 'FAIL 28: codice revocato valido'; end if;
  if public.invite_is_valid('AAAA-AAAA-AAAA') then raise exception 'FAIL 28: codice inventato valido'; end if;
  if not public.invite_is_valid(lower(replace(code_a, '-', ' '))) then
    raise exception 'FAIL 28: codice valido rifiutato';
  end if;
  checks := checks + 1;

  -- 29. Redeem: B joins A's house as owner
  if public.redeem_invite(code_a, b) <> ha then raise exception 'FAIL 29: casa sbagliata'; end if;
  checks := checks + 1;

  -- 30. The same code cannot be used twice
  begin
    perform public.redeem_invite(code_a, b);
    raise exception 'FAIL 30: codice riusato';
  exception when others then
    if sqlerrm <> 'invalid_invite' then raise; end if;
    checks := checks + 1;
  end;

  -- 31. service_role has no direct access to the tables
  begin
    perform 1 from public.household_members;
    raise exception 'FAIL 31: service_role legge le tabelle';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- ------------------------------------------------------------- housemates
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  -- 32. B is owner of A's house and sees both members and both profiles
  select count(*) into n from public.household_members where household_id = ha and role = 'owner';
  if n <> 2 then raise exception 'FAIL 32: B vede % owner', n; end if;
  select count(*) into n from public.profiles where user_id in (a, b);
  if n <> 2 then raise exception 'FAIL 32: B vede % profili', n; end if;
  checks := checks + 1;

  -- 33. B (owner) can create invites too
  select invite_code into code_exp from public.create_invite();
  checks := checks + 1;

  -- 34. B still cannot change A's profile
  update public.profiles set display_name = 'Preso da B' where user_id = a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL 34: B modifica il profilo di A'; end if;
  checks := checks + 1;

  -- S15. Now a housemate, B sees and checks A's shopping list (shared list)
  select count(*) into n from public.list_items where list_id = list_a;
  if n <> 2 then raise exception 'FAIL S15: B vede % voci della lista comune', n; end if;
  update public.list_items set checked = true where id = item_a2;
  select count(*) into n from public.list_items where id = item_a2 and checked_by = b;
  if n <> 1 then raise exception 'FAIL S15: spunta di B non registrata a suo nome'; end if;
  checks := checks + 1;

  -- C16. B sees the shared calendars and their events, nothing of A's private one
  select count(*) into n from public.calendars where household_id = ha;
  if n <> 2 or not exists (select 1 from public.calendars where id = cal_a) then
    raise exception 'FAIL C16: B vede % calendari della casa', n;
  end if;
  select count(*) into n from public.events
  where household_id = ha and waste_type_id is null and not is_project;
  if n <> 1 or not exists (select 1 from public.events where id = ev_a) then
    raise exception 'FAIL C16: B vede % eventi della casa', n;
  end if;
  select count(*) into n from public.event_exceptions where event_id = ev_priv;
  if n <> 0 then raise exception 'FAIL C16: B vede le eccezioni del calendario personale di A'; end if;
  checks := checks + 1;

  -- W12. Now a housemate, B sees A's waste types and collections and can change them
  select count(*) into n from public.waste_types where household_id = ha;
  if n <> 5 then raise exception 'FAIL W12: B vede % tipi della casa', n; end if;
  update public.waste_types set instructions = 'Piegare le scatole' where id = wt_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL W12: B non modifica un tipo della casa'; end if;
  select count(*) into n from public.events where id = ev_w;
  if n <> 1 then raise exception 'FAIL W12: B non vede le raccolte della casa'; end if;
  checks := checks + 1;

  -- C17. B cannot change, delete or write into A's private calendar
  update public.calendars set name = 'Preso da B' where id = cal_priv;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C17: B modifica il calendario personale di A'; end if;
  delete from public.events where id = ev_priv;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL C17: B elimina un evento personale di A'; end if;
  begin
    insert into public.events (household_id, calendar_id, title, start_at, end_at)
    values (ha, cal_priv, 'Intruso', now(), now());
    raise exception 'FAIL C17: B scrive nel calendario personale di A';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
  end;
  begin
    insert into public.occurrence_status (household_id, event_id, occurrence_key)
    values (ha, ev_priv, '2027-01-07');
    raise exception 'FAIL C17: B segna fatto un evento personale di A';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
  end;
  -- ...nor move a shared event into it
  begin
    update public.events set calendar_id = cal_priv where id = ev_a;
    raise exception 'FAIL C17: B sposta un evento nel calendario personale di A';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- C18. B marks done an occurrence of a shared event, in its own name
  update public.occurrence_status set done = true where event_id = ev_a;
  select count(*) into n from public.occurrence_status where event_id = ev_a and done_by = b;
  if n <> 1 then raise exception 'FAIL C18: fatto di B non registrato a suo nome'; end if;
  checks := checks + 1;

  -- F15. B sees the fields of the shared calendar and of the list, not those of
  -- A's private calendar; sees the shared project, not the private one
  select count(*) into n from public.field_definitions where household_id = ha;
  if n <> 2 or not exists (select 1 from public.field_definitions where id = fd_a) then
    raise exception 'FAIL F15: B vede % campi della casa', n;
  end if;
  select count(*) into n from public.project_sections where household_id = ha;
  -- (the section of A's project without a calendar too: it belongs to the house)
  if n <> 2 or not exists (select 1 from public.project_sections where id = sec_a)
    or not exists (select 1 from public.project_sections where id = sec_nc) then
    raise exception 'FAIL F15: B vede % sezioni della casa', n;
  end if;
  checks := checks + 1;

  -- F16. B checks an item of the shared project, in its own name; cannot write
  -- into A's private project
  update public.section_items set checked = true where section_id = sec_a and text = 'Nastro';
  select count(*) into n from public.section_items
  where section_id = sec_a and text = 'Nastro' and checked_by = b;
  if n <> 1 then raise exception 'FAIL F16: spunta di B non registrata a suo nome'; end if;
  begin
    insert into public.project_sections (household_id, event_id, title, section_type)
    values (ha, ev_pp, 'Intrusa', 'text');
    raise exception 'FAIL F16: B scrive nel progetto personale di A';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- N8. Now a housemate, B sees and changes A's project without a calendar:
  -- the project, its sections, its items and its "done"
  select count(*) into n from public.events where id = ev_nc and calendar_id is null;
  if n <> 1 then raise exception 'FAIL N8: B non vede il progetto senza calendario'; end if;
  update public.events set title = 'Trasloco grande' where id = ev_nc;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL N8: B non modifica il progetto senza calendario'; end if;
  update public.section_items set checked = true where id = si_nc;
  select count(*) into n from public.section_items where id = si_nc and checked_by = b;
  if n <> 1 then raise exception 'FAIL N8: spunta di B non registrata a suo nome'; end if;
  insert into public.project_sections (household_id, event_id, title, section_type)
  values (ha, ev_nc, 'Da comprare', 'list');
  update public.occurrence_status set note = 'Fatto da B' where event_id = ev_nc;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL N8: B non vede il "fatto" del progetto senza calendario'; end if;
  -- ...and cannot hide it in A's private calendar
  begin
    update public.events set calendar_id = cal_priv where id = ev_nc;
    raise exception 'FAIL N8: B sposta il progetto nel calendario personale di A';
  exception when others then
    if sqlstate <> '42501' then raise; end if;
    checks := checks + 1;
  end;

  -- N9. Deleting a SHARED calendar: its projects stay, without a calendar, with
  -- their sections and items; its ordinary events go
  insert into public.calendars (household_id, name, icon, color, visibility)
  values (ha, 'Da eliminare', '🗑️', '#57534e', 'shared') returning id into cal_tmp;
  insert into public.events (household_id, calendar_id, title, all_day, start_date, end_date, is_project)
  values (ha, cal_tmp, 'Resta', true, '2027-09-01', '2027-09-01', true) returning id into ev_keep;
  insert into public.project_sections (household_id, event_id, title, section_type)
  values (ha, ev_keep, 'Elenco', 'list') returning id into sec_tmp;
  insert into public.section_items (household_id, section_id, text) values (ha, sec_tmp, 'Resta anche lei');
  insert into public.events (household_id, calendar_id, title, all_day, start_date, end_date)
  values (ha, cal_tmp, 'Va via', true, '2027-09-01', '2027-09-01') returning id into ev_gone;
  delete from public.calendars where id = cal_tmp;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL N9: calendario condiviso non eliminato'; end if;
  select count(*) into n from public.events where id = ev_keep and calendar_id is null and is_project;
  if n <> 1 then raise exception 'FAIL N9: progetto del calendario condiviso eliminato'; end if;
  select count(*) into n from public.section_items where section_id = sec_tmp;
  if n <> 1 then raise exception 'FAIL N9: voci del progetto eliminate'; end if;
  select count(*) into n from public.events where id = ev_gone;
  if n <> 0 then raise exception 'FAIL N9: evento normale del calendario eliminato rimasto'; end if;
  checks := checks + 1;

  -- C19. A makes its private calendar shared: B sees it; B makes it private: it becomes B's
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  update public.calendars set visibility = 'shared' where id = cal_priv;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.calendars where id = cal_priv and owner_id is null;
  if n <> 1 then raise exception 'FAIL C19: calendario reso condiviso non visibile a B'; end if;
  update public.calendars set visibility = 'private' where id = cal_priv;
  select count(*) into n from public.calendars where id = cal_priv and owner_id = b;
  if n <> 1 then raise exception 'FAIL C19: calendario reso personale non di B'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.calendars where id = cal_priv;
  if n <> 0 then raise exception 'FAIL C19: A vede ancora il calendario personale di B'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  checks := checks + 1;

  -- N10. Deleting a PRIVATE calendar (now B's) deletes its projects too, with
  -- their sections: they never become visible to the other member
  delete from public.calendars where id = cal_priv;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL N10: calendario personale non eliminato'; end if;
  perform set_config('role', 'postgres', true);
  select count(*) into n from public.events where id = ev_pp;
  if n <> 0 then raise exception 'FAIL N10: progetto del calendario personale rimasto'; end if;
  select count(*) into n from public.project_sections where event_id = ev_pp;
  if n <> 0 then raise exception 'FAIL N10: sezioni del progetto personale rimaste'; end if;
  perform set_config('role', 'authenticated', true);
  checks := checks + 1;

  -- E12. Now a housemate, B sees A's expenses and budgets, writes one paid
  -- by itself and changes A's
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.expenses where household_id = ha;
  if n <> 2 then raise exception 'FAIL E12: B vede % spese della casa', n; end if;
  select count(*) into n from public.expense_budgets where household_id = ha;
  if n <> 2 then raise exception 'FAIL E12: B vede % budget della casa', n; end if;
  insert into public.expenses (household_id, spent_on, amount_cents, category_id, paid_by)
  values (ha, '2027-03-03', 2000, ecat_a, b)
  returning id into exp_b;
  update public.expenses set note = 'Corretta da B', paid_by = b where id = exp_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL E12: B non modifica una spesa della casa'; end if;
  checks := checks + 1;

  -- E13. B is taken out of the house (admin): A stays; B's expenses stay,
  -- with "who paid" empty, and A still sees them
  perform set_config('role', 'postgres', true);
  delete from public.household_members where user_id = b;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL E13: B non tolto dalla casa'; end if;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.expenses where id in (exp_a, exp_b) and paid_by is null;
  if n <> 2 then raise exception 'FAIL E13: spese di B perse o "chi ha pagato" non svuotato (%)', n; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.expenses where household_id = ha;
  if n <> 0 then raise exception 'FAIL E13: B, uscito dalla casa, vede ancora % spese', n; end if;
  checks := checks + 1;

  -- 35. An expired code is refused
  perform set_config('role', 'postgres', true);
  update public.household_invites
  set created_at = now() - interval '3 days', expires_at = now() - interval '1 day'
  where household_id = ha and used_at is null and revoked_at is null;
  perform set_config('role', 'service_role', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  ok := public.invite_is_valid(code_exp);
  if ok then raise exception 'FAIL 35: codice scaduto valido'; end if;
  begin
    perform public.redeem_invite(code_exp, a);
    raise exception 'FAIL 35: codice scaduto usato';
  exception when others then
    if sqlerrm <> 'invalid_invite' then raise; end if;
    checks := checks + 1;
  end;

  -- ------------------------------------------------------------- end: always roll back
  raise exception 'OK: tutti i % controlli superati (modifiche annullate)', checks;
end;
$$;
