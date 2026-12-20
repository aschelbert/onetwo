-- Mediation, the mediator's screens (handoff 27)
--
-- Adds what the mediator's screens need on top of 20261220120000_mediation.sql:
--
--   * disputes.invited_at: when the mediator said both invitations went out.
--   * mediation_enter_submission: the mediator enters one owner's answers for
--     them (no login, or asked in person). The row is marked entered_by.
--   * mediation_keep_as_written: the mediator's final word on a line an owner
--     asked to have reconsidered. The note is sealed with the response; only
--     that owner and the mediator ever read it.
--   * mediation_close: 'resolved' now also counts a kept request as settled.
--   * mediation_view_for: an owner sees that their request was kept, and the note.
--
-- Nothing here widens who can read a sealed row. Safe to run more than once.

alter table public.disputes add column if not exists invited_at timestamptz;

alter table public.mediation_submissions
  add column if not exists entered_by uuid references public.tenant_users(id) on delete set null;

alter table public.mediation_responses
  add column if not exists kept_at timestamptz,
  add column if not exists kept_note text not null default '';

-- ── The mediator enters one owner's answers ─────────────────────────────────
-- Same checks as mediation_submit: every issue once, ranks 1..n once, closed
-- after the first release. An owner cannot add an issue this way; one they
-- added themselves earlier is kept and must be ranked.
create or replace function public.mediation_enter_submission(
  p_dispute_id uuid,
  p_party_id uuid,
  p_rankings jsonb,
  p_words text,
  p_good_outcome text,
  p_keep_private boolean default true
)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_d public.disputes%rowtype;
  v_me uuid;
  v_ids uuid[];
  v_n int;
  v_clean jsonb;
  v_ok boolean;
  v_was_complete boolean;
begin
  if not public.mediation_is_mediator(p_dispute_id) then
    raise exception 'Only the mediator can enter answers for an owner.' using errcode = '42501';
  end if;
  select * into v_d from public.disputes where id = p_dispute_id for update;
  if v_d.status <> 'open' then
    raise exception 'This mediation is closed.';
  end if;
  if not exists (select 1 from public.dispute_parties where id = p_party_id and dispute_id = p_dispute_id) then
    raise exception 'That owner is not part of this mediation.';
  end if;
  if exists (select 1 from public.mediation_decisions where dispute_id = p_dispute_id and status <> 'draft') then
    raise exception 'A decision has been released, so submissions are closed.';
  end if;
  if length(coalesce(p_words, '')) > 6000 or length(coalesce(p_good_outcome, '')) > 3000 then
    raise exception 'That is longer than this form can take.';
  end if;

  v_was_complete := public.mediation_all_submitted(p_dispute_id);

  select coalesce(array_agg(id), '{}') into v_ids from public.mediation_issues
    where dispute_id = p_dispute_id and (added_by_party_id is null or added_by_party_id = p_party_id);
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then
    raise exception 'List the issues before entering answers.';
  end if;

  begin
    if jsonb_typeof(p_rankings) is distinct from 'array' then
      raise exception 'not an array';
    end if;
    select
      count(*) = v_n
        and count(distinct r.issue_id) = v_n
        and count(distinct r.rank) = v_n
        and min(r.rank) = 1 and max(r.rank) = v_n
        and bool_and(r.issue_id = any (v_ids)),
      jsonb_agg(jsonb_build_object('issue_id', r.issue_id, 'rank', r.rank) order by r.rank)
    into v_ok, v_clean
    from (
      select (e ->> 'issue_id')::uuid as issue_id, (e ->> 'rank')::int as rank
      from jsonb_array_elements(p_rankings) e
    ) r;
  exception when others then
    v_ok := false;
  end;
  if not coalesce(v_ok, false) then
    raise exception 'Rank every issue once, from 1 (matters most) to %.', v_n;
  end if;

  select tu.id into v_me from public.tenant_users tu
    where tu.user_id = (select auth.uid()) and tu.tenant_id = v_d.tenant_id limit 1;

  insert into public.mediation_submissions (tenant_id, dispute_id, party_id, rankings, words, good_outcome, keep_words_private, submitted_at, entered_by)
  values (v_d.tenant_id, p_dispute_id, p_party_id, v_clean, coalesce(p_words, ''), coalesce(p_good_outcome, ''), coalesce(p_keep_private, true), now(), v_me)
  on conflict (dispute_id, party_id) do update set
    rankings = excluded.rankings,
    words = excluded.words,
    good_outcome = excluded.good_outcome,
    keep_words_private = excluded.keep_words_private,
    submitted_at = now(),
    entered_by = excluded.entered_by;

  if not v_was_complete and public.mediation_all_submitted(p_dispute_id) then
    update public.disputes set step = 'trade' where id = p_dispute_id and step in ('cool_down', 'hear');
    insert into public.dispute_events (tenant_id, dispute_id, kind, body)
    values (v_d.tenant_id, p_dispute_id, 'step', 'Both sides have submitted');
  end if;

  return jsonb_build_object('dispute_id', p_dispute_id, 'party_id', p_party_id);
end;
$$;
revoke all on function public.mediation_enter_submission(uuid, uuid, jsonb, text, text, boolean) from public, anon;
grant execute on function public.mediation_enter_submission(uuid, uuid, jsonb, text, text, boolean) to authenticated;

-- An owner submitting for themselves replaces answers the mediator entered,
-- so the mark comes off.
create or replace function public.mediation_submission_own_hand()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.entered_by is not null and new.entered_by is not distinct from old.entered_by
     and not public.mediation_is_mediator(new.dispute_id) then
    new.entered_by := null;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_mediation_submission_own_hand on public.mediation_submissions;
create trigger trg_mediation_submission_own_hand before update on public.mediation_submissions
  for each row execute function public.mediation_submission_own_hand();

-- ── The mediator keeps a line as written ────────────────────────────────────
create or replace function public.mediation_keep_as_written(p_response_id uuid, p_note text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_r public.mediation_responses%rowtype;
  v_note text := trim(coalesce(p_note, ''));
  v_me uuid;
begin
  select * into v_r from public.mediation_responses where id = p_response_id for update;
  if v_r.id is null or not public.mediation_is_mediator(v_r.dispute_id) then
    raise exception 'Only the mediator can answer a request to reconsider.' using errcode = '42501';
  end if;
  if (select status from public.mediation_decisions where id = v_r.decision_id) <> 'released' then
    raise exception 'This is not the current decision.';
  end if;
  if v_r.response <> 'reconsider' then
    raise exception 'There is no request to answer here.';
  end if;
  if v_r.kept_at is not null then
    raise exception 'You have already answered this request.';
  end if;
  if v_note = '' or v_note ~ '\[[^\]]*\]' then
    raise exception 'Say why the line stays as written.';
  end if;
  if length(v_note) > 3000 then
    raise exception 'That is longer than this form can take.';
  end if;

  update public.mediation_responses set kept_at = now(), kept_note = v_note where id = v_r.id;

  select tu.id into v_me from public.tenant_users tu
    where tu.user_id = (select auth.uid()) and tu.tenant_id = v_r.tenant_id limit 1;
  insert into public.dispute_events (tenant_id, dispute_id, kind, body, created_by)
  values (v_r.tenant_id, v_r.dispute_id, 'note', 'The mediator kept a line as written', v_me);

  return jsonb_build_object('id', v_r.id, 'kept', true);
end;
$$;
revoke all on function public.mediation_keep_as_written(uuid, text) from public, anon;
grant execute on function public.mediation_keep_as_written(uuid, text) to authenticated;

-- ── Close: a kept request is settled ────────────────────────────────────────
create or replace function public.mediation_close(p_dispute_id uuid, p_outcome text default 'resolved')
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_d public.disputes%rowtype;
  v_dec public.mediation_decisions%rowtype;
  v_me uuid;
begin
  if not public.mediation_is_mediator(p_dispute_id) then
    raise exception 'Only the mediator can close a mediation.' using errcode = '42501';
  end if;
  select * into v_d from public.disputes where id = p_dispute_id for update;
  if v_d.status <> 'open' then
    raise exception 'This mediation is already closed.';
  end if;
  if p_outcome not in ('resolved', 'withdrawn', 'escalated') then
    raise exception 'Close as resolved, withdrawn or escalated.';
  end if;

  if p_outcome = 'resolved' then
    select * into v_dec from public.mediation_decisions where dispute_id = p_dispute_id and status = 'released';
    -- Each owner has accepted, or asked for a line to be reconsidered and
    -- had the mediator's final word on it. At least one must have accepted.
    if v_dec.id is null
       or exists (
         select 1 from public.dispute_parties dp
         where dp.dispute_id = p_dispute_id
           and not exists (
             select 1 from public.mediation_responses r
             where r.decision_id = v_dec.id and r.party_id = dp.id
               and (r.response = 'accept' or r.kept_at is not null)
           )
       )
       or not exists (
         select 1 from public.mediation_responses r where r.decision_id = v_dec.id and r.response = 'accept'
       )
    then
      raise exception 'Both owners need to accept the decision first.';
    end if;
    update public.mediation_decisions set status = 'final' where id = v_dec.id;
  end if;

  update public.disputes set
    status = p_outcome,
    step = 'closed',
    closed_at = now(),
    checkin_on = case when p_outcome = 'resolved' then current_date + 30 else null end
  where id = p_dispute_id;

  select tu.id into v_me from public.tenant_users tu
    where tu.user_id = (select auth.uid()) and tu.tenant_id = v_d.tenant_id limit 1;
  insert into public.dispute_events (tenant_id, dispute_id, kind, body, created_by)
  values (v_d.tenant_id, p_dispute_id, 'closed',
          case p_outcome when 'resolved' then 'Resolved by mediation'
                         when 'withdrawn' then 'Closed without a decision'
                         else 'Moved on from mediation' end, v_me);

  return jsonb_build_object('id', p_dispute_id, 'status', p_outcome);
end;
$$;
revoke all on function public.mediation_close(uuid, text) from public, anon;
grant execute on function public.mediation_close(uuid, text) to authenticated;

-- ── What an owner receives: now with the mediator's final word ──────────────
-- Unchanged from 20261220120000 except your_response, which carries kept_at
-- and kept_note. The other side's response still carries neither.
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
begin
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
          'due_on', l.due_on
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
      'submit_by', v_d.submit_by, 'decide_by', v_d.decide_by, 'checkin_on', v_d.checkin_on
    ),
    'mediator_name', (select coalesce(nullif(trim(tu.name), ''), 'A board member') from public.tenant_users tu where tu.id = v_d.lead_user_id),
    'party_id', p_party_id,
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
    'decision', v_decision
  );
end;
$$;
revoke all on function public.mediation_view_for(uuid, uuid) from public, anon, authenticated;

notify pgrst, 'reload schema';
