-- Signed-out visitors get no table access.
--
-- The anon role (anyone holding the public key, signed in or not) had every
-- privilege on every table in public. Row-level security turned each of those
-- into "no rows", so this changes nothing a visitor can see: the public pages
-- talk to the database only through a handful of functions (trial length,
-- invite codes, the demo form, consent, email preferences), which stay.
-- What it removes is the second way in: a table whose policy is wrong, or
-- has RLS switched off by mistake, is no longer open to the whole internet.

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Tables and sequences made from now on start the same way.
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;

-- Helpers that answer "who am I in this building". They are for signed-in
-- people and for the policies that run on their behalf.
do $$
declare f text;
begin
  foreach f in array array[
    'public.get_my_membership()',
    'public.get_my_tenant_ids()',
    'public.can_setup(uuid)',
    'public.is_platform_admin()',
    'public.get_pm_accessible_tenant_ids(uuid)',
    'public.get_pm_company_id(uuid)',
    'public.is_senior_pm(uuid)'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('revoke execute on function %s from public, anon', f);
      execute format('grant execute on function %s to authenticated, service_role', f);
    end if;
  end loop;
end $$;
