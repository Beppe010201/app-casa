-- Keep-alive: a harmless call that counts as database activity.
--
-- Free Supabase projects are paused after about a week without activity. A
-- scheduled GitHub Actions workflow (private repo app-casa-backup) calls this
-- function on casa-prod and casa-dev twice a week, with the publishable key
-- and no sign-in: so this is the ONLY thing granted to "anon" (see
-- docs/DECISIONI.md).
--
-- It reads no table and returns only the database clock. Security invoker:
-- it runs with the caller's (minimal) rights, never with the owner's.

create function public.keep_alive()
returns timestamptz
language sql
stable
security invoker
set search_path = ''
as $$
  select now();
$$;

-- Nothing by default, then only the API roles that need it
revoke all on function public.keep_alive() from public, anon, authenticated, service_role;
grant execute on function public.keep_alive() to anon, authenticated;
