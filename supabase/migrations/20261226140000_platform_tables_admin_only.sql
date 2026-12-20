-- Platform tables are for platform admins.
--
-- Nine tables behind the platform admin page had a policy named "Platform
-- admins can manage ..." whose test was only "is signed in". Any account, a
-- resident of any building included, could read and rewrite the platform's
-- Stripe settings, its ledger, budgets and chart of accounts, the role
-- permission matrix, email templates and announcements, and (for their own
-- building) the Stripe payment and webhook records. The app only ever reads
-- these as a platform admin, and the functions that write payments use the
-- service role, so the policies now say what their names always did.

do $$
declare t text;
begin
  foreach t in array array[
    'permissions', 'platform_accounts', 'platform_budgets', 'platform_gl_entries',
    'stripe_config', 'email_templates', 'platform_announcements',
    'stripe_payments', 'stripe_webhook_events'
  ] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop policy if exists %I on public.%I', 'Platform admins can manage ' || t, t);
    execute format('drop policy if exists %I on public.%I', 'platform_admins_manage', t);
    execute format(
      'create policy platform_admins_manage on public.%I for all to authenticated '
      'using ((select public.is_platform_admin())) with check ((select public.is_platform_admin()))', t);
  end loop;
end $$;

-- These two were named differently.
drop policy if exists "Authenticated users can manage email templates" on public.email_templates;
drop policy if exists "Authenticated users can manage announcements" on public.platform_announcements;

-- The list of Admin Console users: each person their own row, admins all of them.
drop policy if exists "Admins can read all platform_users" on public.platform_users;
drop policy if exists platform_users_read on public.platform_users;
create policy platform_users_read on public.platform_users
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_platform_admin()));

-- Maintenance schedules belong to a building: its members and its property
-- manager, not everyone signed in.
drop policy if exists "Tenant members can manage maintenance schedules" on public.maintenance_schedules;
drop policy if exists maintenance_schedules_members on public.maintenance_schedules;
create policy maintenance_schedules_members on public.maintenance_schedules
  for all to authenticated
  using (
    tenant_id in (select public.get_my_tenant_ids())
    or tenant_id in (select public.get_pm_accessible_tenant_ids((select auth.uid())))
    or (select public.is_platform_admin()))
  with check (
    tenant_id in (select public.get_my_tenant_ids())
    or tenant_id in (select public.get_pm_accessible_tenant_ids((select auth.uid())))
    or (select public.is_platform_admin()));
