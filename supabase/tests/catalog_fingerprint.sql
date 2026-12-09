-- Fingerprint of the security-relevant catalog (read-only). Run it on both
-- projects and compare: same row count and same md5 = same configuration.
--   npx supabase db query --remote --read-only -f supabase/tests/catalog_fingerprint.sql
--   npx supabase db query --remote=<prod ref> --read-only -f supabase/tests/catalog_fingerprint.sql
-- Covers schemas public and private: tables and RLS, grants (table and column),
-- policies, triggers, functions (security, search_path, EXECUTE), constraints,
-- realtime publication. No data is read.

with rows as (
  -- Tables and RLS
  select format('table %s.%s rls=%s force=%s', n.nspname, c.relname, c.relrowsecurity, c.relforcerowsecurity) as r
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private') and c.relkind in ('r', 'p')

  union all
  -- Table grants to the API roles
  select format('grant %s.%s %s %s', table_schema, table_name, grantee, privilege_type)
  from information_schema.role_table_grants
  where table_schema in ('public', 'private') and grantee in ('anon', 'authenticated', 'service_role')

  union all
  -- Column grants to the API roles
  select format('colgrant %s.%s.%s %s %s', table_schema, table_name, column_name, grantee, privilege_type)
  from information_schema.role_column_grants
  where table_schema in ('public', 'private') and grantee in ('anon', 'authenticated', 'service_role')

  union all
  -- Policies
  select format('policy %s.%s %s %s %s using=%s check=%s', schemaname, tablename, policyname, cmd,
                roles::text, coalesce(qual, '-'), coalesce(with_check, '-'))
  from pg_catalog.pg_policies
  where schemaname in ('public', 'private')

  union all
  -- Triggers
  select format('trigger %s', pg_catalog.pg_get_triggerdef(t.oid))
  from pg_catalog.pg_trigger t
  join pg_catalog.pg_class c on c.oid = t.tgrelid
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private') and not t.tgisinternal

  union all
  -- Functions: security definer, settings (search_path), who may execute
  select format('function %s.%s(%s) definer=%s config=%s acl=%s', n.nspname, p.proname,
                pg_catalog.pg_get_function_identity_arguments(p.oid), p.prosecdef,
                coalesce(p.proconfig::text, '-'), coalesce(p.proacl::text, '-'))
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname in ('public', 'private')

  union all
  -- Constraints (checks, keys, foreign keys)
  select format('constraint %s.%s %s %s', n.nspname, c.relname, con.conname, pg_catalog.pg_get_constraintdef(con.oid))
  from pg_catalog.pg_constraint con
  join pg_catalog.pg_class c on c.oid = con.conrelid
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public', 'private')

  union all
  -- Tables sent to realtime
  select format('realtime %s.%s', schemaname, tablename)
  from pg_catalog.pg_publication_tables
  where pubname = 'supabase_realtime'
)
select count(*) as rows, md5(string_agg(r, E'\n' order by r)) as fingerprint
from rows;
