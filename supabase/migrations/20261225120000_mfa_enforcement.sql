-- Two-step sign-in, enforced where the data is.
--
-- Someone who has set up an authenticator app must have used it in the
-- session they are calling with. A password alone (assurance level aal1) then
-- reads and writes nothing: not through the tables, not through an RPC, not
-- through storage or realtime. The app asks board members and platform admins
-- to set one up; this is what makes a stolen password useless once they have.
--
-- Nobody is refused who has no authenticator, so this changes nothing for the
-- code running before the app starts offering one.

create or replace function public.mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is null                                   -- service role, anon: no person to ask
      or coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'            -- the code was given this session
      or not exists (                                                    -- or there is no authenticator to ask for
        select 1 from auth.mfa_factors f
        where f.user_id = (select auth.uid()) and f.status = 'verified'
      );
$$;

comment on function public.mfa_satisfied() is
  'False only for a signed-in user who has a verified authenticator and has not used it in this session.';

revoke all on function public.mfa_satisfied() from public;
grant execute on function public.mfa_satisfied() to anon, authenticated, service_role;

-- Every REST and RPC request passes through here before it runs.
create or replace function public.require_mfa()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.mfa_satisfied() then
    raise exception 'Enter the code from your authenticator app to continue'
      using errcode = '42501', hint = 'mfa_required';
  end if;
end;
$$;

revoke all on function public.require_mfa() from public;
grant execute on function public.require_mfa() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.require_mfa';
notify pgrst, 'reload config';

-- Storage and realtime do not go through that hook, so they get the same rule
-- as a restrictive policy.
drop policy if exists mfa_required on storage.objects;
create policy mfa_required on storage.objects
  as restrictive for all to authenticated
  using ((select public.mfa_satisfied()))
  with check ((select public.mfa_satisfied()));

drop policy if exists mfa_required on public.team_messages;
create policy mfa_required on public.team_messages
  as restrictive for all to authenticated
  using ((select public.mfa_satisfied()))
  with check ((select public.mfa_satisfied()));
