-- Permission check (GRANT + RLS) for profiles, households, members, invites.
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
  foreach t in array array['profiles', 'households', 'household_members', 'household_invites'] loop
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
