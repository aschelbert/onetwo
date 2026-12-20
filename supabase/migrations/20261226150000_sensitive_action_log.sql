-- A record of sensitive actions in a building: who downloaded data, who
-- turned two-step sign-in on or off, who refunded a payment or changed where
-- money or mail goes. Role changes and removals are already recorded by
-- set_member_role and remove_member.
--
-- Rows are written two ways. Edge functions (refunds, payout and mail vendor
-- changes) write with the service role. The app reports what only it can see
-- (a download, a change to someone's own two-step sign-in) through
-- log_sensitive_action below. Nobody but a platform admin can insert, change
-- or delete a row directly: there is no policy that lets them.

create index if not exists idx_audit_tenant_created on public.audit_log (tenant_id, created_at desc);

-- The record was readable by every member of the building, residents
-- included. It is for the people who run the building.
drop policy if exists "Users see own audit" on public.audit_log;
drop policy if exists audit_log_managers_read on public.audit_log;
create policy audit_log_managers_read on public.audit_log
  for select to authenticated
  using (
    exists (
      select 1 from public.tenant_users tu
      where tu.tenant_id = audit_log.tenant_id
        and tu.user_id = (select auth.uid())
        and tu.status = 'active'
        and (tu.role in ('board_member', 'property_manager') or tu.is_account_owner)
    )
  );

create or replace function public.log_sensitive_action(p_action text, p_target text, p_details text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tenant uuid := public.current_tenant_id();
  v_name text;
  v_role text;
begin
  if v_uid is null then return; end if;
  -- Only what the app is meant to report. Everything else is written by the
  -- database or an edge function, where the caller cannot make it up.
  if p_action not in ('data.exported', 'security.two_step_on', 'security.two_step_off', 'security.signed_out_idle') then
    raise exception 'Unknown action %', p_action using errcode = '22023';
  end if;

  if v_tenant is not null then
    select nullif(tu.name, ''), tu.role::text into v_name, v_role
    from public.tenant_users tu
    where tu.user_id = v_uid and tu.tenant_id = v_tenant and tu.status = 'active';
    if not found then v_tenant := null; end if;
  end if;
  if v_role is null and public.is_platform_admin() then v_role := 'platform_admin'; end if;

  insert into public.audit_log (tenant_id, actor_id, actor_name, actor_role, action, target, details)
  values (v_tenant, v_uid,
    coalesce(v_name, (select u.email from auth.users u where u.id = v_uid), 'Unknown'),
    coalesce(v_role, 'member'),
    p_action, left(coalesce(p_target, ''), 200), left(p_details, 500));
end;
$$;
revoke all on function public.log_sensitive_action(text, text, text) from public, anon;
grant execute on function public.log_sensitive_action(text, text, text) to authenticated, service_role;
