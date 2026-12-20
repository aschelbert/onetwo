-- Mediation, the two owners' screens (handoff 28)
--
-- Adds what an owner's screens need on top of the two mediation migrations:
--
--   * mediation_mine: the caller's own mediations, each as the same sealed
--     view mediation_party_view returns. Owners still read no table.
--   * mediation_checkins and mediation_checkin: a month after a mediation
--     closes as resolved, each owner says privately whether it is holding.
--     Only the mediator reads the answers.
--   * mediation_view_for: also carries the reader's own unit, when it closed,
--     which line a revision changed, and the reader's own check-in.
--
-- Nothing here shows one owner anything of the other's. Safe to run more than once.

create table if not exists public.mediation_checkins (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  party_id uuid not null references public.dispute_parties(id) on delete cascade,
  holding boolean not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (dispute_id, party_id)
);
alter table public.mediation_checkins enable row level security;
revoke all on public.mediation_checkins from public, anon, authenticated;
grant select on public.mediation_checkins to authenticated;
drop policy if exists "Mediator reads check-ins" on public.mediation_checkins;
create policy "Mediator reads check-ins" on public.mediation_checkins for select to authenticated
  using (public.mediation_is_mediator(dispute_id));
select public.apply_tenant_scope();

-- ── What an owner receives ──────────────────────────────────────────────────
create or replace function public.mediation_view_for(p_dispute_id uuid, p_party_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_d public.disputes%rowtype;
  v_other public.dispute_parties%rowtype;
  v_mine public.mediation_submissions%rowtype;
  v_theirs public.mediation_submissions%rowtype;
  v_dec public.mediation_decisions%rowtype;
  v_my_resp public.mediation_responses%rowtype;
  v_their_resp public.mediation_responses%rowtype;
  v_ever_released boolean;
  v_decision jsonb := null;
  v_me public.dispute_parties%rowtype;
  v_checkin public.mediation_checkins%rowtype;
begin
  select * into v_me from public.dispute_parties where id = p_party_id;
  select * into v_checkin from public.mediation_checkins where dispute_id = p_dispute_id and party_id = p_party_id;
  select * into v_d from public.disputes where id = p_dispute_id;
  select * into v_other from public.dispute_parties
    where dispute_id = p_dispute_id and id <> p_party_id order by created_at limit 1;
  select * into v_mine from public.mediation_submissions where dispute_id = p_dispute_id and party_id = p_party_id;
  select * into v_theirs from public.mediation_submissions where dispute_id = p_dispute_id and party_id = v_other.id;

  select exists (
    select 1 from public.mediation_decisions where dispute_id = p_dispute_id and status <> 'draft'
  ) into v_ever_released;

  -- Never a draft, never a superseded version.
  select * into v_dec from public.mediation_decisions
    where dispute_id = p_dispute_id and status in ('released', 'final')
    order by version desc limit 1;

  if v_dec.id is not null then
    select * into v_my_resp from public.mediation_responses where decision_id = v_dec.id and party_id = p_party_id;
    select * into v_their_resp from public.mediation_responses where decision_id = v_dec.id and party_id = v_other.id;

    v_decision := jsonb_build_object(
      'id', v_dec.id,
      'version', v_dec.version,
      'status', v_dec.status,
      'released_at', v_dec.released_at,
      'reason_note', v_dec.reason_note,
      -- basis is the mediator's working note and is left out by construction.
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', l.id,
          'body', l.body,
          'asks', case when l.asks_party_id is null then 'both'
                       when l.asks_party_id = p_party_id then 'you'
                       else 'them' end,
          'due_on', l.due_on,
          -- Changed since the version before: no line there with the same place, words, ask and date.
          'revised', v_dec.version > 1 and not exists (
            select 1 from public.mediation_decision_lines pl
            join public.mediation_decisions pd on pd.id = pl.decision_id
            where pd.dispute_id = p_dispute_id and pd.version = v_dec.version - 1
              and pl.sort_order = l.sort_order and pl.body = l.body
              and pl.asks_party_id is not distinct from l.asks_party_id
              and pl.due_on is not distinct from l.due_on)
        ) order by l.sort_order, l.created_at)
        from public.mediation_decision_lines l where l.decision_id = v_dec.id
      ), '[]'::jsonb),
      'common_ground', case when v_dec.share_common_ground then v_dec.common_ground else null end,
      'other_rankings', case when v_dec.share_rankings and v_theirs.id is not null then (
        select coalesce(jsonb_agg(jsonb_build_object(
          'issue_id', i.id, 'label', i.label, 'rank', (r ->> 'rank')::int
        ) order by (r ->> 'rank')::int), '[]'::jsonb)
        from jsonb_array_elements(v_theirs.rankings) r
        join public.mediation_issues i on i.id = (r ->> 'issue_id')::uuid
      ) else null end,
      -- Shared only when the mediator turned it on and that party did not
      -- tick "keep my words private".
      'other_words', case when v_dec.share_words and v_theirs.id is not null and not v_theirs.keep_words_private
                          then v_theirs.words else null end,
      'your_response', case when v_my_resp.id is null then null else jsonb_build_object(
        'response', v_my_resp.response, 'line_id', v_my_resp.line_id,
        'reason', v_my_resp.reason, 'created_at', v_my_resp.created_at,
        'kept_at', v_my_resp.kept_at,
        'kept_note', case when v_my_resp.kept_at is null then null else v_my_resp.kept_note end) end,
      -- The other side's answer only after giving your own, and never the
      -- reason or the mediator's reply to it: those were between them.
      'other_response', case when v_my_resp.id is null or v_their_resp.id is null then null else jsonb_build_object(
        'response', v_their_resp.response, 'created_at', v_their_resp.created_at) end
    );
  end if;

  return jsonb_build_object(
    'dispute', jsonb_build_object(
      'id', v_d.id, 'title', v_d.title, 'step', v_d.step, 'status', v_d.status,
      'submit_by', v_d.submit_by, 'decide_by', v_d.decide_by, 'checkin_on', v_d.checkin_on,
      'closed_at', v_d.closed_at
    ),
    'mediator_name', (select coalesce(nullif(trim(tu.name), ''), 'A board member') from public.tenant_users tu where tu.id = v_d.lead_user_id),
    'party_id', p_party_id,
    'your_unit', v_me.unit_number,
    'other_unit', v_other.unit_number,
    -- The shared list, plus this party's own added issue. Never the other's.
    'issues', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'label', i.label, 'sort_order', i.sort_order, 'own', i.added_by_party_id is not null
      ) order by (i.added_by_party_id is not null), i.sort_order, i.created_at)
      from public.mediation_issues i
      where i.dispute_id = p_dispute_id and (i.added_by_party_id is null or i.added_by_party_id = p_party_id)
    ), '[]'::jsonb),
    'submission', case when v_mine.id is null then null else jsonb_build_object(
      'rankings', v_mine.rankings, 'words', v_mine.words, 'good_outcome', v_mine.good_outcome,
      'keep_words_private', v_mine.keep_words_private, 'submitted_at', v_mine.submitted_at) end,
    'can_submit', v_d.status = 'open' and not v_ever_released,
    -- A yes or no and a date for the other side. Nothing else.
    'other_submitted', v_theirs.submitted_at is not null,
    'other_submitted_at', v_theirs.submitted_at,
    'decision', v_decision,
    -- A month after it closed as resolved: is it holding? Only this party's own answer.
    'checkin', jsonb_build_object(
      'due', v_d.status = 'resolved' and v_d.checkin_on is not null and v_d.checkin_on <= current_date and v_checkin.id is null,
      'answered_at', v_checkin.created_at,
      'holding', v_checkin.holding)
  );
end;
$$;
revoke all on function public.mediation_view_for(uuid, uuid) from public, anon, authenticated;

-- The caller's own mediations in this building, newest first: open ones,
-- and closed ones for two months (longer while a check-in is waiting).
create or replace function public.mediation_mine()
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(public.mediation_view_for(x.dispute_id, x.party_id) order by x.opened_at desc), '[]'::jsonb)
  from (
    select distinct on (d.id) d.id as dispute_id, dp.id as party_id, d.opened_at
    from public.dispute_parties dp
    join public.disputes d on d.id = dp.dispute_id
    join public.tenant_users tu on tu.id = dp.tenant_user_id and tu.tenant_id = d.tenant_id
    where d.track = 'mediation'
      and tu.user_id = (select auth.uid())
      -- Only the building the caller is working in, as the tenant_scope rule has it.
      and d.tenant_id = public.current_tenant_id()
      and (d.status = 'open'
           or d.closed_at > now() - interval '60 days'
           or (d.status = 'resolved' and d.checkin_on is not null and d.checkin_on <= current_date
               and not exists (select 1 from public.mediation_checkins c where c.dispute_id = d.id and c.party_id = dp.id)))
    order by d.id, dp.created_at
  ) x;
$$;
revoke all on function public.mediation_mine() from public, anon;
grant execute on function public.mediation_mine() to authenticated;

-- A month on: is it holding? One answer per owner, to the mediator alone.
create or replace function public.mediation_checkin(p_dispute_id uuid, p_holding boolean, p_note text default '')
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_party uuid := public.mediation_my_party(p_dispute_id);
  v_d public.disputes%rowtype;
  v_note text := trim(coalesce(p_note, ''));
begin
  if v_party is null then
    raise exception 'You are not a party to this mediation.' using errcode = '42501';
  end if;
  select * into v_d from public.disputes where id = p_dispute_id;
  if v_d.status <> 'resolved' or v_d.checkin_on is null or v_d.checkin_on > current_date then
    raise exception 'There is nothing to answer yet.';
  end if;
  if p_holding is null then
    raise exception 'Say whether it is holding.';
  end if;
  if not p_holding and v_note = '' then
    raise exception 'Say what has not held.';
  end if;
  if length(v_note) > 3000 then
    raise exception 'That is longer than this form can take.';
  end if;
  begin
    insert into public.mediation_checkins (tenant_id, dispute_id, party_id, holding, note)
    values (v_d.tenant_id, p_dispute_id, v_party, p_holding, case when p_holding then '' else v_note end);
  exception when unique_violation then
    raise exception 'You have already answered.';
  end;
  return public.mediation_view_for(p_dispute_id, v_party);
end;
$$;
revoke all on function public.mediation_checkin(uuid, boolean, text) from public, anon;
grant execute on function public.mediation_checkin(uuid, boolean, text) to authenticated;

notify pgrst, 'reload schema';
