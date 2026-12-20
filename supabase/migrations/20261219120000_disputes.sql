-- ============================================================================
-- ONE two HOA - Disputes: a calmer track beside a case (Common Ground)
-- ============================================================================
-- A dispute is not a case type. It sits beside a case, pauses the case step,
-- records how heated things are and which step the conversation is on, holds
-- each side's words, and ends in an agreement whose terms become queue steps.
--
--   disputes          one row per dispute
--   dispute_parties   each side, in their own words, and what the board heard
--   dispute_terms     what cannot move, what can, and what was agreed
--   dispute_events    the timeline
--   coach_plays       the curated "what to say next" library (a lookup, no AI)
--
-- Who may read: board members of the building only. Owners, residents, staff
-- and the property manager have no rule that lets them in; the owner's side of
-- a dispute arrives later through a function made for it.
--
-- Also adds the `disputes` switch to tenant_features, off for everyone.
-- ============================================================================

alter table public.tenant_features
  add column if not exists disputes boolean not null default false;

-- ── Tables ──────────────────────────────────────────────────────────────────

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  case_id uuid references public.cases(id) on delete set null,
  title text not null,
  track text not null default 'board_party' check (track in ('board_party','mediation')),
  origin text not null default 'other' check (origin in ('meeting','call','one_on_one','email','hallway','case_step','other')),
  origin_ref text,                       -- case_communications.id, meeting_agenda_items.id, etc.
  dispute_type text not null default 'any',
  unit_number text,
  temperature text not null default 'tense' check (temperature in ('calm','tense','heated','hostile')),
  step text not null default 'cool_down' check (step in ('cool_down','hear','confirm','trade','agreement','closed')),
  status text not null default 'open' check (status in ('open','paused','resolved','escalated','withdrawn')),
  lead_user_id uuid references public.tenant_users(id) on delete set null,
  lead_role text,
  opened_by uuid references public.tenant_users(id) on delete set null,
  fees_paused boolean not null default false,
  legal_ref text,
  unknowns jsonb not null default '[]'::jsonb,   -- [{question, ask_whom, answered_at, answer}]
  ground_rules jsonb not null default '[]'::jsonb,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists disputes_tenant_status_idx on public.disputes (tenant_id, status);
create index if not exists disputes_case_idx on public.disputes (case_id);

create table if not exists public.dispute_parties (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  side text not null check (side in ('owner','board','other')),
  tenant_user_id uuid references public.tenant_users(id) on delete set null,
  unit_number text,
  display_name text not null,
  position_text text not null default '',        -- in their own words
  interests jsonb not null default '[]'::jsonb,  -- what matters underneath, array of strings
  summary_text text,                             -- what the board says it heard
  summary_sent_at timestamptz,
  confirmed_at timestamptz,                      -- "That's right"
  correction_text text,                          -- "Not quite", in their words
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dispute_parties_dispute_idx on public.dispute_parties (dispute_id);

create table if not exists public.dispute_terms (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  kind text not null check (kind in ('fixed','flexible','agreed')),
  body text not null,
  owner_side text check (owner_side in ('owner','board','other')),
  owner_user_id uuid references public.tenant_users(id) on delete set null,
  owner_role text,
  due_on date,
  status text not null default 'proposed' check (status in ('proposed','accepted','done','missed')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists dispute_terms_dispute_idx on public.dispute_terms (dispute_id);

create table if not exists public.dispute_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  kind text not null check (kind in ('flagged','temperature','step','note','talk','summary_sent','confirmed','not_quite','agreement_sent','signed','reopened','closed','lead_changed','play_used')),
  body text not null default '',
  temp_before text check (temp_before in ('calm','tense','heated','hostile')),
  temp_after text check (temp_after in ('calm','tense','heated','hostile')),
  play_id text,
  moment text,
  created_by uuid references public.tenant_users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists dispute_events_dispute_idx on public.dispute_events (dispute_id, created_at);

create table if not exists public.coach_plays (
  id text primary key,                           -- 'P001'; tenant-authored plays use a uuid string
  tenant_id uuid references public.tenants(id) on delete cascade,  -- null = global library
  moment text not null,
  temperature text not null default 'any' check (temperature in ('any','calm','tense','heated','hostile')),
  dispute_type text not null default 'any',
  step text not null default 'any' check (step in ('any','cool_down','hear','confirm','trade','agreement')),
  channel text not null default 'any' check (channel in ('any','call','in_person','meeting','email')),
  technique text not null check (technique in ('label','mirror','calibrated_question','accusation_audit','no_oriented_question','summary','reframe','pause','boundary')),
  say text not null,
  then_do text not null default '',
  avoid text not null default '',
  status text not null default 'draft' check (status in ('draft','active','retired')),
  shown_count integer not null default 0,
  cooled_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists coach_plays_lookup_idx on public.coach_plays (moment, status);

-- ── updated_at ──────────────────────────────────────────────────────────────

drop trigger if exists trg_disputes_updated on public.disputes;
create trigger trg_disputes_updated before update on public.disputes
  for each row execute function update_updated_at();
drop trigger if exists trg_dispute_parties_updated on public.dispute_parties;
create trigger trg_dispute_parties_updated before update on public.dispute_parties
  for each row execute function update_updated_at();
drop trigger if exists trg_dispute_terms_updated on public.dispute_terms;
create trigger trg_dispute_terms_updated before update on public.dispute_terms
  for each row execute function update_updated_at();
drop trigger if exists trg_coach_plays_updated on public.coach_plays;
create trigger trg_coach_plays_updated before update on public.coach_plays
  for each row execute function update_updated_at();

-- ── Row level security ──────────────────────────────────────────────────────
-- The dispute tables carry one rule each: the building's board members. There
-- is deliberately no "users see their own building's rows" rule as `cases`
-- has, and none for the property manager or platform admins.

alter table public.disputes enable row level security;
alter table public.dispute_parties enable row level security;
alter table public.dispute_terms enable row level security;
alter table public.dispute_events enable row level security;
alter table public.coach_plays enable row level security;

drop policy if exists "Board manages disputes" on public.disputes;
create policy "Board manages disputes" on public.disputes for all to authenticated
  using (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'))
  with check (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'));

drop policy if exists "Board manages dispute parties" on public.dispute_parties;
create policy "Board manages dispute parties" on public.dispute_parties for all to authenticated
  using (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'))
  with check (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'));

drop policy if exists "Board manages dispute terms" on public.dispute_terms;
create policy "Board manages dispute terms" on public.dispute_terms for all to authenticated
  using (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'))
  with check (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'));

drop policy if exists "Board manages dispute events" on public.dispute_events;
create policy "Board manages dispute events" on public.dispute_events for all to authenticated
  using (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'))
  with check (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'));

-- The play library. Board members read plays that are live: the shared library
-- (no building on the row) and their own building's. They may write plays for
-- their own building only. Shared rows are written by the service role, which
-- these rules do not apply to.
drop policy if exists "Board reads active plays" on public.coach_plays;
create policy "Board reads active plays" on public.coach_plays for select to authenticated
  using (
    status = 'active'
    and exists (select 1 from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'
                and (coach_plays.tenant_id is null or tu.tenant_id = coach_plays.tenant_id))
  );

drop policy if exists "Board adds plays for its building" on public.coach_plays;
create policy "Board adds plays for its building" on public.coach_plays for insert to authenticated
  with check (
    tenant_id is not null
    and tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member')
  );

drop policy if exists "Board edits plays for its building" on public.coach_plays;
create policy "Board edits plays for its building" on public.coach_plays for update to authenticated
  using (
    tenant_id is not null
    and tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member')
  )
  with check (
    tenant_id is not null
    and tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member')
  );

-- One building per request, as on every other building-owned table.
select public.apply_tenant_scope();

-- Signed-out visitors have no business with any of this.
revoke all on public.disputes, public.dispute_parties, public.dispute_terms, public.dispute_events, public.coach_plays from anon;
