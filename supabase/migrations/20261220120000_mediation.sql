-- ============================================================================
-- ONE two HOA - Mediation between two owners (The Table): sealed data
-- ============================================================================
-- Two owners in a dispute where the board is not a party. Each submits alone.
-- Only the mediator (disputes.lead_user_id) reads both. Nothing crosses over
-- until the mediator releases a decision, which both receive in one
-- transaction. Each answers the mediator, never the other owner. The rest of
-- the board sees status only.
--
-- Two layers keep it sealed:
--
--   1. Row rules. The five mediation tables are readable by the mediator and
--      nobody else: not the owners, not other board members, not the
--      president, the account owner, the manager or a platform admin signed
--      in to the app.
--   2. Functions for the owners. An owner never queries a table. They call
--      mediation_party_view / mediation_submit / mediation_respond, which
--      check the caller is a party and hand back only what that party may see.
--
-- Sealed means sealed from every other user of the app. The service role and
-- anyone with direct database access can still read these tables.
--
-- Requires the disputes migration (disputes, dispute_parties, dispute_terms,
-- dispute_events).
-- ============================================================================

alter table public.tenant_features add column if not exists mediation boolean not null default false;

alter table public.disputes
  add column if not exists submit_by date,     -- 5 days from invite by default
  add column if not exists decide_by date,
  add column if not exists checkin_on date;    -- 30 days after close

-- ── Tables ──────────────────────────────────────────────────────────────────

create table if not exists public.mediation_issues (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  label text not null,
  added_by_party_id uuid references public.dispute_parties(id) on delete cascade,  -- null = on the shared list both rank
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists mediation_issues_dispute_idx on public.mediation_issues (dispute_id);

create table if not exists public.mediation_submissions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  party_id uuid not null references public.dispute_parties(id) on delete cascade,
  rankings jsonb not null default '[]'::jsonb,       -- [{issue_id, rank}], 1 matters most
  words text not null default '',                    -- what happened, in their words
  good_outcome text not null default '',
  keep_words_private boolean not null default true,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dispute_id, party_id)
);

create table if not exists public.mediation_decisions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  version integer not null default 1,
  status text not null default 'draft' check (status in ('draft','released','superseded','final')),
  reason_note text not null default '',              -- shown to both parties on release
  common_ground jsonb not null default '[]'::jsonb,  -- array of strings
  share_common_ground boolean not null default true,
  share_rankings boolean not null default false,
  share_words boolean not null default false,
  released_at timestamptz,
  created_by uuid references public.tenant_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dispute_id, version)
);

create table if not exists public.mediation_decision_lines (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  decision_id uuid not null references public.mediation_decisions(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  body text not null,
  asks_party_id uuid references public.dispute_parties(id) on delete set null,  -- null = asks of both
  due_on date,
  basis text not null default '',                    -- mediator only. Never returned to parties.
  issue_id uuid references public.mediation_issues(id) on delete set null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mediation_lines_decision_idx on public.mediation_decision_lines (decision_id);

create table if not exists public.mediation_responses (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  decision_id uuid not null references public.mediation_decisions(id) on delete cascade,
  party_id uuid not null references public.dispute_parties(id) on delete cascade,
  response text not null check (response in ('accept','reconsider')),
  line_id uuid references public.mediation_decision_lines(id) on delete set null,  -- required when response = 'reconsider'
  reason text not null default '',
  created_at timestamptz not null default now(),
  unique (decision_id, party_id)
);

drop trigger if exists trg_mediation_submissions_updated on public.mediation_submissions;
create trigger trg_mediation_submissions_updated before update on public.mediation_submissions
  for each row execute function public.update_updated_at();
drop trigger if exists trg_mediation_decisions_updated on public.mediation_decisions;
create trigger trg_mediation_decisions_updated before update on public.mediation_decisions
  for each row execute function public.update_updated_at();
drop trigger if exists trg_mediation_lines_updated on public.mediation_decision_lines;
create trigger trg_mediation_lines_updated before update on public.mediation_decision_lines
  for each row execute function public.update_updated_at();

alter table public.mediation_issues enable row level security;
alter table public.mediation_submissions enable row level security;
alter table public.mediation_decisions enable row level security;
alter table public.mediation_decision_lines enable row level security;
alter table public.mediation_responses enable row level security;

-- ── Who is asking ───────────────────────────────────────────────────────────
-- These run as the owner so a rule can ask about a dispute without looping
-- back through that table's own rules. Each answers only yes or no.

-- The caller is the mediator of this mediation.
create or replace function public.mediation_is_mediator(p_dispute_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.disputes d
    join public.tenant_users tu on tu.id = d.lead_user_id and tu.tenant_id = d.tenant_id
    where d.id = p_dispute_id
      and d.track = 'mediation'
      and tu.user_id = (select auth.uid())
  );
$$;

-- A row that hangs off a dispute may be touched by this caller: any dispute
-- that is not a mediation (the disputes rules decide), or a mediation the
-- caller mediates.
create or replace function public.mediation_row_open_to_me(p_dispute_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select not exists (select 1 from public.disputes d where d.id = p_dispute_id and d.track = 'mediation')
      or public.mediation_is_mediator(p_dispute_id);
$$;

-- Every party to the dispute has submitted (and there are at least two).
create or replace function public.mediation_all_submitted(p_dispute_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select (select count(*) from public.dispute_parties dp where dp.dispute_id = p_dispute_id) >= 2
     and not exists (
       select 1 from public.dispute_parties dp
       where dp.dispute_id = p_dispute_id
         and not exists (
           select 1 from public.mediation_submissions s
           where s.party_id = dp.id and s.submitted_at is not null
         )
     );
$$;

-- The caller mediates the dispute this decision belongs to, and the decision
-- is still a draft (lines of a released decision never change).
create or replace function public.mediation_draft_is_mine(p_decision_id uuid, p_dispute_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.mediation_decisions d
    where d.id = p_decision_id and d.dispute_id = p_dispute_id and d.status = 'draft'
  ) and public.mediation_is_mediator(p_dispute_id);
$$;

revoke all on function public.mediation_is_mediator(uuid) from public, anon;
revoke all on function public.mediation_row_open_to_me(uuid) from public, anon;
revoke all on function public.mediation_all_submitted(uuid) from public, anon;
revoke all on function public.mediation_draft_is_mine(uuid, uuid) from public, anon;
grant execute on function public.mediation_is_mediator(uuid) to authenticated;
grant execute on function public.mediation_row_open_to_me(uuid) to authenticated;
grant execute on function public.mediation_all_submitted(uuid) to authenticated;
grant execute on function public.mediation_draft_is_mine(uuid, uuid) to authenticated;

-- ── Layer 1: row rules ──────────────────────────────────────────────────────
-- The mediator only. No rule for owners, none for the rest of the board.
-- What the mediator may write directly is narrower than what they may read:
-- submissions and responses belong to the parties (written by the functions
-- below), and a decision's status moves only through mediation_release and
-- mediation_close.

revoke all on public.mediation_issues, public.mediation_submissions, public.mediation_decisions,
  public.mediation_decision_lines, public.mediation_responses from anon;
revoke all on public.mediation_issues, public.mediation_submissions, public.mediation_decisions,
  public.mediation_decision_lines, public.mediation_responses from authenticated;

grant select, insert, update, delete on public.mediation_issues to authenticated;
grant select on public.mediation_submissions to authenticated;
grant select, insert on public.mediation_decisions to authenticated;
grant update (reason_note, common_ground, share_common_ground, share_rankings, share_words)
  on public.mediation_decisions to authenticated;
grant select, insert, update, delete on public.mediation_decision_lines to authenticated;
grant select on public.mediation_responses to authenticated;

-- Issues: the mediator keeps the shared list. A party's own added issue is
-- written by mediation_submit.
drop policy if exists "Mediator reads issues" on public.mediation_issues;
create policy "Mediator reads issues" on public.mediation_issues for select to authenticated
  using (public.mediation_is_mediator(dispute_id));
drop policy if exists "Mediator adds shared issues" on public.mediation_issues;
create policy "Mediator adds shared issues" on public.mediation_issues for insert to authenticated
  with check (
    public.mediation_is_mediator(dispute_id)
    and added_by_party_id is null
    and tenant_id = (select d.tenant_id from public.disputes d where d.id = dispute_id)
  );
drop policy if exists "Mediator edits shared issues" on public.mediation_issues;
create policy "Mediator edits shared issues" on public.mediation_issues for update to authenticated
  using (public.mediation_is_mediator(dispute_id) and added_by_party_id is null)
  with check (
    public.mediation_is_mediator(dispute_id)
    and added_by_party_id is null
    and tenant_id = (select d.tenant_id from public.disputes d where d.id = dispute_id)
  );
drop policy if exists "Mediator removes shared issues" on public.mediation_issues;
create policy "Mediator removes shared issues" on public.mediation_issues for delete to authenticated
  using (public.mediation_is_mediator(dispute_id) and added_by_party_id is null);

drop policy if exists "Mediator reads submissions" on public.mediation_submissions;
create policy "Mediator reads submissions" on public.mediation_submissions for select to authenticated
  using (public.mediation_is_mediator(dispute_id));

drop policy if exists "Mediator reads decisions" on public.mediation_decisions;
create policy "Mediator reads decisions" on public.mediation_decisions for select to authenticated
  using (public.mediation_is_mediator(dispute_id));
-- A decision is never drafted from one submission.
drop policy if exists "Mediator drafts decisions" on public.mediation_decisions;
create policy "Mediator drafts decisions" on public.mediation_decisions for insert to authenticated
  with check (
    public.mediation_is_mediator(dispute_id)
    and status = 'draft'
    and released_at is null
    and public.mediation_all_submitted(dispute_id)
    and tenant_id = (select d.tenant_id from public.disputes d where d.id = dispute_id)
  );
drop policy if exists "Mediator edits decisions" on public.mediation_decisions;
create policy "Mediator edits decisions" on public.mediation_decisions for update to authenticated
  using (public.mediation_is_mediator(dispute_id))
  with check (public.mediation_is_mediator(dispute_id));

drop policy if exists "Mediator reads decision lines" on public.mediation_decision_lines;
create policy "Mediator reads decision lines" on public.mediation_decision_lines for select to authenticated
  using (public.mediation_is_mediator(dispute_id));
drop policy if exists "Mediator writes draft lines" on public.mediation_decision_lines;
create policy "Mediator writes draft lines" on public.mediation_decision_lines for insert to authenticated
  with check (
    public.mediation_draft_is_mine(decision_id, dispute_id)
    and tenant_id = (select d.tenant_id from public.disputes d where d.id = dispute_id)
  );
drop policy if exists "Mediator edits draft lines" on public.mediation_decision_lines;
create policy "Mediator edits draft lines" on public.mediation_decision_lines for update to authenticated
  using (public.mediation_draft_is_mine(decision_id, dispute_id))
  with check (
    public.mediation_draft_is_mine(decision_id, dispute_id)
    and tenant_id = (select d.tenant_id from public.disputes d where d.id = dispute_id)
  );
drop policy if exists "Mediator removes draft lines" on public.mediation_decision_lines;
create policy "Mediator removes draft lines" on public.mediation_decision_lines for delete to authenticated
  using (public.mediation_draft_is_mine(decision_id, dispute_id));

drop policy if exists "Mediator reads responses" on public.mediation_responses;
create policy "Mediator reads responses" on public.mediation_responses for select to authenticated
  using (public.mediation_is_mediator(dispute_id));

-- One building per request, as on every other table.
select public.apply_tenant_scope();

-- Once released, what both owners were told does not change. The sharing
-- switches may still be turned on or off.
create or replace function public.mediation_decision_frozen()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status <> 'draft' and (
       new.reason_note is distinct from old.reason_note
    or new.common_ground is distinct from old.common_ground
    or new.version is distinct from old.version
    or new.dispute_id is distinct from old.dispute_id
  ) then
    raise exception 'A released decision cannot be edited. Revise it as a new version.';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_mediation_decision_frozen on public.mediation_decisions;
create trigger trg_mediation_decision_frozen before update on public.mediation_decisions
  for each row execute function public.mediation_decision_frozen();

-- ── Changes to the disputes tables ──────────────────────────────────────────
-- The disputes rules let every board member read and write dispute_parties,
-- dispute_terms and dispute_events. For a mediation that would leak who said
-- what and let a board member add themselves as a party. These narrow all
-- three, for mediations only, to the mediator. Opening a mediation goes
-- through mediation_open.

drop policy if exists "Mediation parties are the mediator's" on public.dispute_parties;
create policy "Mediation parties are the mediator's" on public.dispute_parties as restrictive for all to authenticated
  using (public.mediation_row_open_to_me(dispute_id))
  with check (public.mediation_row_open_to_me(dispute_id));

drop policy if exists "Mediation terms are the mediator's" on public.dispute_terms;
create policy "Mediation terms are the mediator's" on public.dispute_terms as restrictive for all to authenticated
  using (public.mediation_row_open_to_me(dispute_id))
  with check (public.mediation_row_open_to_me(dispute_id));

drop policy if exists "Mediation events are the mediator's" on public.dispute_events;
create policy "Mediation events are the mediator's" on public.dispute_events as restrictive for all to authenticated
  using (public.mediation_row_open_to_me(dispute_id))
  with check (public.mediation_row_open_to_me(dispute_id));

-- Whoever leads a mediation reads both submissions, so once one exists only
-- the mediator may hand it on, and it cannot be moved off the mediation track
-- or to another building. Reassignment by the president is a later, explicit
-- flow with notice to both parties. Work done outside the app (no signed-in
-- user) is not held back.
create or replace function public.mediation_guard_lead()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if old.track = 'mediation'
     and (new.lead_user_id is distinct from old.lead_user_id
          or new.track is distinct from old.track
          or new.tenant_id is distinct from old.tenant_id)
     and auth.uid() is not null
     and exists (select 1 from public.mediation_submissions s where s.dispute_id = old.id)
     and not public.mediation_is_mediator(old.id)
  then
    raise exception 'Only the mediator can hand this mediation to someone else once an owner has submitted.';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_mediation_guard_lead on public.disputes;
create trigger trg_mediation_guard_lead before update on public.disputes
  for each row execute function public.mediation_guard_lead();

-- ── Layer 2: functions for the parties ──────────────────────────────────────

-- The caller's dispute_parties row in this mediation, or null.
create or replace function public.mediation_my_party(p_dispute_id uuid)
returns uuid
language sql stable security definer
set search_path = public
as $$
  select dp.id
  from public.dispute_parties dp
  join public.disputes d on d.id = dp.dispute_id
  join public.tenant_users tu on tu.id = dp.tenant_user_id and tu.tenant_id = d.tenant_id
  where dp.dispute_id = p_dispute_id
    and d.track = 'mediation'
    and tu.user_id = (select auth.uid())
  order by dp.created_at
  limit 1;
$$;
revoke all on function public.mediation_my_party(uuid) from public, anon;
grant execute on function public.mediation_my_party(uuid) to authenticated;

-- What one party may see. Not callable from the app: the three functions
-- below work out who the caller is and pass that party in.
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
        'reason', v_my_resp.reason, 'created_at', v_my_resp.created_at) end,
      -- The other side's answer only after giving your own, and never the
      -- reason: that was written to the mediator.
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

create or replace function public.mediation_party_view(p_dispute_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_party uuid := public.mediation_my_party(p_dispute_id);
begin
  if v_party is null then
    raise exception 'You are not a party to this mediation.' using errcode = '42501';
  end if;
  return public.mediation_view_for(p_dispute_id, v_party);
end;
$$;
revoke all on function public.mediation_party_view(uuid) from public, anon;
grant execute on function public.mediation_party_view(uuid) to authenticated;

-- A party's side: how much each issue matters to them (1 matters most), what
-- happened in their words, and what a good outcome looks like. May be sent
-- again until the first decision is released. p_rankings is
-- [{issue_id, rank}] over every shared issue, plus {issue_id: 'own', rank}
-- when p_own_issue names one more issue only this party ranks.
create or replace function public.mediation_submit(
  p_dispute_id uuid,
  p_rankings jsonb,
  p_words text,
  p_good_outcome text,
  p_keep_private boolean,
  p_own_issue text default null
)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_party uuid := public.mediation_my_party(p_dispute_id);
  v_d public.disputes%rowtype;
  v_own_label text := nullif(trim(coalesce(p_own_issue, '')), '');
  v_own uuid;
  v_ids uuid[];
  v_n int;
  v_clean jsonb;
  v_ok boolean;
  v_was_complete boolean;
begin
  if v_party is null then
    raise exception 'You are not a party to this mediation.' using errcode = '42501';
  end if;
  -- One at a time per mediation, so two sends cannot both be "the last one in".
  select * into v_d from public.disputes where id = p_dispute_id for update;
  if v_d.status <> 'open' then
    raise exception 'This mediation is closed.';
  end if;
  if exists (select 1 from public.mediation_decisions where dispute_id = p_dispute_id and status <> 'draft') then
    raise exception 'A decision has been released, so submissions are closed.';
  end if;
  if length(coalesce(p_words, '')) > 6000 or length(coalesce(p_good_outcome, '')) > 3000 or length(coalesce(v_own_label, '')) > 160 then
    raise exception 'That is longer than this form can take.';
  end if;

  v_was_complete := public.mediation_all_submitted(p_dispute_id);

  -- This party's own added issue: kept, renamed or removed.
  select id into v_own from public.mediation_issues where dispute_id = p_dispute_id and added_by_party_id = v_party limit 1;
  if v_own_label is null then
    if v_own is not null then
      delete from public.mediation_issues where id = v_own;
      v_own := null;
    end if;
  elsif v_own is null then
    insert into public.mediation_issues (tenant_id, dispute_id, label, added_by_party_id, sort_order)
    values (v_d.tenant_id, p_dispute_id, v_own_label, v_party, 1000)
    returning id into v_own;
  else
    update public.mediation_issues set label = v_own_label where id = v_own;
  end if;

  select coalesce(array_agg(id), '{}') into v_ids from public.mediation_issues
    where dispute_id = p_dispute_id and (added_by_party_id is null or id = v_own);
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then
    raise exception 'The mediator has not listed the issues yet.';
  end if;

  -- Every issue exactly once, ranks 1..n exactly once.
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
      select case when e ->> 'issue_id' = 'own' then v_own else (e ->> 'issue_id')::uuid end as issue_id,
             (e ->> 'rank')::int as rank
      from jsonb_array_elements(p_rankings) e
    ) r;
  exception when others then
    v_ok := false;
  end;
  if not coalesce(v_ok, false) then
    raise exception 'Rank every issue once, from 1 (matters most) to %.', v_n;
  end if;

  insert into public.mediation_submissions (tenant_id, dispute_id, party_id, rankings, words, good_outcome, keep_words_private, submitted_at)
  values (v_d.tenant_id, p_dispute_id, v_party, v_clean, coalesce(p_words, ''), coalesce(p_good_outcome, ''), coalesce(p_keep_private, true), now())
  on conflict (dispute_id, party_id) do update set
    rankings = excluded.rankings,
    words = excluded.words,
    good_outcome = excluded.good_outcome,
    keep_words_private = excluded.keep_words_private,
    submitted_at = now();

  -- Both in: it moves to the mediator. The event says so and nothing more.
  if not v_was_complete and public.mediation_all_submitted(p_dispute_id) then
    update public.disputes set step = 'trade' where id = p_dispute_id and step in ('cool_down', 'hear');
    insert into public.dispute_events (tenant_id, dispute_id, kind, body)
    values (v_d.tenant_id, p_dispute_id, 'step', 'Both sides have submitted');
  end if;

  return public.mediation_view_for(p_dispute_id, v_party);
end;
$$;
revoke all on function public.mediation_submit(uuid, jsonb, text, text, boolean, text) from public, anon;
grant execute on function public.mediation_submit(uuid, jsonb, text, text, boolean, text) to authenticated;

-- A party's answer to the released decision: accept it, or ask the mediator
-- to reconsider one line and say why. Once per party per version.
create or replace function public.mediation_respond(
  p_decision_id uuid,
  p_response text,
  p_line_id uuid default null,
  p_reason text default ''
)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_dec public.mediation_decisions%rowtype;
  v_party uuid;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  select * into v_dec from public.mediation_decisions where id = p_decision_id;
  if v_dec.id is not null then
    v_party := public.mediation_my_party(v_dec.dispute_id);
  end if;
  -- The same answer whether the decision does not exist or is not theirs.
  if v_party is null then
    raise exception 'You are not a party to this mediation.' using errcode = '42501';
  end if;
  if v_dec.status <> 'released' then
    raise exception 'This is not the current decision.';
  end if;
  if p_response not in ('accept', 'reconsider') then
    raise exception 'Answer accept or reconsider.';
  end if;
  if p_response = 'reconsider' then
    if p_line_id is null or not exists (
      select 1 from public.mediation_decision_lines where id = p_line_id and decision_id = v_dec.id
    ) then
      raise exception 'Pick the one line you want reconsidered.';
    end if;
    if v_reason = '' then
      raise exception 'Say why you want that line reconsidered.';
    end if;
    if length(v_reason) > 3000 then
      raise exception 'That is longer than this form can take.';
    end if;
  else
    p_line_id := null;
    v_reason := '';
  end if;

  begin
    insert into public.mediation_responses (tenant_id, dispute_id, decision_id, party_id, response, line_id, reason)
    values (v_dec.tenant_id, v_dec.dispute_id, v_dec.id, v_party, p_response, p_line_id, v_reason);
  exception when unique_violation then
    raise exception 'You have already answered this decision.';
  end;

  if p_response = 'accept' then
    insert into public.dispute_events (tenant_id, dispute_id, kind, body)
    values (v_dec.tenant_id, v_dec.dispute_id, 'signed', 'A party accepted the decision');
  end if;

  return public.mediation_view_for(v_dec.dispute_id, v_party);
end;
$$;
revoke all on function public.mediation_respond(uuid, text, uuid, text) from public, anon;
grant execute on function public.mediation_respond(uuid, text, uuid, text) to authenticated;

-- For board members who are not the mediator: who is involved and where it
-- stands. Nothing either owner wrote, nothing the mediator decided.
create or replace function public.mediation_board_status(p_dispute_id uuid)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_d public.disputes%rowtype;
begin
  select * into v_d from public.disputes where id = p_dispute_id and track = 'mediation';
  if v_d.id is null or not exists (
    select 1 from public.tenant_users tu
    where tu.user_id = (select auth.uid()) and tu.tenant_id = v_d.tenant_id and tu.role = 'board_member'
  ) then
    raise exception 'Not found.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'dispute_id', v_d.id,
    'units', coalesce((
      select jsonb_agg(dp.unit_number order by dp.unit_number)
      from public.dispute_parties dp where dp.dispute_id = v_d.id and dp.unit_number is not null
    ), '[]'::jsonb),
    'step', case
      when v_d.status <> 'open' or v_d.step = 'closed' then 'Closed'
      when v_d.step in ('cool_down', 'hear') then 'Waiting for both sides'
      when v_d.step = 'agreement' then 'Decision with both owners'
      else 'With the mediator' end,
    'status', case
      when v_d.status = 'resolved' then 'Resolved by mediation'
      when v_d.status in ('withdrawn', 'escalated') then 'Mediation ended'
      else 'In mediation' end
  );
end;
$$;
revoke all on function public.mediation_board_status(uuid) from public, anon;
grant execute on function public.mediation_board_status(uuid) to authenticated;

-- ── Functions for the board and the mediator ────────────────────────────────

-- Opens a mediation between two owners: the dispute, its two parties, the
-- shared issue list and the deadline to submit, together. Any board member of
-- a building with mediation turned on may open one; the mediator they name
-- must be a board member who is not one of the two owners.
create or replace function public.mediation_open(
  p_title text,
  p_lead_user_id uuid,
  p_party_user_ids uuid[],
  p_issues text[],
  p_submit_by date default null
)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_tenant uuid := public.current_tenant_id();
  v_me public.tenant_users%rowtype;
  v_lead public.tenant_users%rowtype;
  v_dispute uuid;
  v_labels text[];
begin
  select * into v_me from public.tenant_users
    where user_id = (select auth.uid()) and tenant_id = v_tenant and role = 'board_member' limit 1;
  if v_me.id is null then
    raise exception 'Only a board member can open a mediation.' using errcode = '42501';
  end if;
  if not coalesce((select tf.mediation from public.tenant_features tf where tf.tenant_id = v_tenant limit 1), false) then
    raise exception 'Mediation is not turned on for this building.';
  end if;
  if nullif(trim(coalesce(p_title, '')), '') is null then
    raise exception 'Give the mediation a title.';
  end if;

  select * into v_lead from public.tenant_users
    where id = p_lead_user_id and tenant_id = v_tenant and role = 'board_member';
  if v_lead.id is null then
    raise exception 'The mediator must be a board member of this building.';
  end if;

  if coalesce(array_length(p_party_user_ids, 1), 0) <> 2 or p_party_user_ids[1] = p_party_user_ids[2] then
    raise exception 'A mediation is between two owners.';
  end if;
  if (select count(*) from public.tenant_users where id = any (p_party_user_ids) and tenant_id = v_tenant and user_id is not null) <> 2 then
    raise exception 'Both owners need an account in this building.';
  end if;
  if exists (
    select 1 from public.tenant_users p
    where p.id = any (p_party_user_ids)
      and (p.id = v_lead.id or p.user_id = v_lead.user_id
           or (nullif(trim(p.unit), '') is not null and lower(trim(p.unit)) = lower(trim(coalesce(v_lead.unit, '')))))
  ) then
    raise exception 'The mediator cannot be one of the two owners, or live in either unit.';
  end if;

  select array_agg(trim(l)) into v_labels from unnest(coalesce(p_issues, '{}')) l where trim(l) <> '';
  if coalesce(array_length(v_labels, 1), 0) < 2 then
    raise exception 'List at least two issues for both owners to rank.';
  end if;

  insert into public.disputes (tenant_id, title, track, step, lead_user_id, lead_role, opened_by, submit_by)
  values (v_tenant, trim(p_title), 'mediation', 'hear', v_lead.id, v_lead.role_key, v_me.id,
          coalesce(p_submit_by, current_date + 5))
  returning id into v_dispute;

  -- Parties carry who and which unit. Position, interests and summary stay
  -- empty in a mediation: what an owner says lives in mediation_submissions.
  insert into public.dispute_parties (tenant_id, dispute_id, side, tenant_user_id, unit_number, display_name)
  select v_tenant, v_dispute, 'owner', p.id, nullif(trim(p.unit), ''),
         coalesce(nullif(trim(p.name), ''), case when nullif(trim(p.unit), '') is not null then 'Unit ' || trim(p.unit) else 'Owner' end)
  from public.tenant_users p
  join unnest(p_party_user_ids) with ordinality as o(id, n) on o.id = p.id
  order by o.n;

  insert into public.mediation_issues (tenant_id, dispute_id, label, sort_order)
  select v_tenant, v_dispute, l, n from unnest(v_labels) with ordinality as t(l, n);

  insert into public.dispute_events (tenant_id, dispute_id, kind, body, created_by)
  values (v_tenant, v_dispute, 'flagged', 'Mediation opened', v_me.id);

  return v_dispute;
end;
$$;
revoke all on function public.mediation_open(text, uuid, uuid[], text[], date) from public, anon;
grant execute on function public.mediation_open(text, uuid, uuid[], text[], date) to authenticated;

-- Releases a draft decision to both owners in one transaction, so both
-- receive it at the same moment. Refused while only one side has submitted,
-- while there are no lines, or while any text still holds a [bracketed
-- prompt]. A version already with the owners becomes superseded.
create or replace function public.mediation_release(p_decision_id uuid)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_dec public.mediation_decisions%rowtype;
  v_me uuid;
begin
  select * into v_dec from public.mediation_decisions where id = p_decision_id for update;
  if v_dec.id is null or not public.mediation_is_mediator(v_dec.dispute_id) then
    raise exception 'Only the mediator can release a decision.' using errcode = '42501';
  end if;
  if v_dec.status <> 'draft' then
    raise exception 'This decision has already been released.';
  end if;
  if (select status from public.disputes where id = v_dec.dispute_id) <> 'open' then
    raise exception 'This mediation is closed.';
  end if;
  if not public.mediation_all_submitted(v_dec.dispute_id) then
    raise exception 'A decision needs both submissions.';
  end if;
  if exists (select 1 from public.mediation_decisions where dispute_id = v_dec.dispute_id and version > v_dec.version) then
    raise exception 'A newer version of this decision exists.';
  end if;
  if not exists (select 1 from public.mediation_decision_lines where decision_id = v_dec.id) then
    raise exception 'Add at least one line before releasing.';
  end if;
  if exists (select 1 from public.mediation_decision_lines where decision_id = v_dec.id and (trim(body) = '' or body ~ '\[[^\]]*\]'))
     or v_dec.reason_note ~ '\[[^\]]*\]'
     or (v_dec.share_common_ground and exists (
           select 1 from jsonb_array_elements_text(v_dec.common_ground) g where g ~ '\[[^\]]*\]'))
  then
    raise exception 'Finish every [bracketed] prompt before releasing.';
  end if;

  update public.mediation_decisions set status = 'superseded'
    where dispute_id = v_dec.dispute_id and status = 'released';
  update public.mediation_decisions set status = 'released', released_at = now()
    where id = v_dec.id;
  update public.disputes set step = 'agreement' where id = v_dec.dispute_id;

  select tu.id into v_me from public.tenant_users tu
    where tu.user_id = (select auth.uid()) and tu.tenant_id = v_dec.tenant_id limit 1;
  insert into public.dispute_events (tenant_id, dispute_id, kind, body, created_by)
  values (v_dec.tenant_id, v_dec.dispute_id, 'summary_sent',
          case when v_dec.version > 1 then 'Revised decision released' else 'Decision released' end, v_me);

  return jsonb_build_object('id', v_dec.id, 'version', v_dec.version, 'status', 'released');
end;
$$;
revoke all on function public.mediation_release(uuid) from public, anon;
grant execute on function public.mediation_release(uuid) to authenticated;

-- Closes a mediation. 'resolved' needs every party's accept on the current
-- decision, makes that decision final and sets the 30 day check-in.
-- 'withdrawn' and 'escalated' end it without one.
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
    if v_dec.id is null or exists (
      select 1 from public.dispute_parties dp
      where dp.dispute_id = p_dispute_id
        and not exists (
          select 1 from public.mediation_responses r
          where r.decision_id = v_dec.id and r.party_id = dp.id and r.response = 'accept'
        )
    ) then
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

notify pgrst, 'reload schema';
