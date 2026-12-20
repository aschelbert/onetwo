-- ============================================================================
-- ONE two HOA - Recess: the floor record for a heated agenda item
-- ============================================================================
-- When an agenda item turns hot the chair slows it down. This table holds what
-- the chair's screen needs while that is happening: the question restated in
-- neutral words, a timed speaking queue, a recess, a straw poll, and how the
-- item left the floor. One row per item that was slowed; an item that never
-- was has no row.
--
-- An agenda item lives inside meetings.items and has a text id, so the row is
-- keyed the way meeting_ballots is: by meeting and item id.
--
-- Who may read: board members of the building only. original_remark is the
-- chair's private note of what set the room off and never leaves this table.
-- Owners have no rule that lets them in. The screen the room looks at reads
-- meeting_room_display(), which hands back four things and nothing else.
--
-- Also adds the `recess` switch to tenant_features, off for everyone.
-- ============================================================================

alter table public.tenant_features
  add column if not exists recess boolean not null default false;

create table if not exists public.meeting_item_floor (
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  item_id text not null,                              -- meetings.items[].id
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  slowed_at timestamptz not null default now(),
  slowed_by uuid references public.tenant_users(id) on delete set null,
  original_remark text not null default '',           -- chair only; never in minutes
  restated_question text not null default '',
  speaker_seconds integer not null default 120 check (speaker_seconds > 0),
  queue jsonb not null default '[]'::jsonb,           -- FloorSpeaker[]: {id, name, unit, tenantUserId, kind, turns, status, startedAt, held}
  recess_minutes integer,
  recess_until timestamptz,
  resume_plan text check (resume_plan in ('queue','park','straw_poll')),
  straw_poll jsonb,                                   -- {question, for, against, unsure, taken_at}; not binding
  exit text check (exit in ('vote','parked','tabled','resolved')),
  parked_asks jsonb not null default '[]'::jsonb,     -- what should come back, array of strings
  parked_people jsonb not null default '[]'::jsonb,   -- [{name, tenant_user_id, kind: 'board'|'owner', unit}]
  parked_to_meeting_id uuid references public.meetings(id) on delete set null,
  parked_due date,
  followups jsonb not null default '[]'::jsonb,       -- [{kind: 'note'|'disclosure'|'dispute', to, body, done_at, ref}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (meeting_id, item_id)
);
create index if not exists meeting_item_floor_tenant_idx on public.meeting_item_floor (tenant_id);

drop trigger if exists trg_meeting_item_floor_updated on public.meeting_item_floor;
create trigger trg_meeting_item_floor_updated before update on public.meeting_item_floor
  for each row execute function update_updated_at();

-- ── Row level security ──────────────────────────────────────────────────────
-- Board members of the building may read, add and change. Nobody may delete,
-- and there is no rule for owners, residents, staff or the property manager.

alter table public.meeting_item_floor enable row level security;

drop policy if exists "Board reads the floor" on public.meeting_item_floor;
create policy "Board reads the floor" on public.meeting_item_floor for select to authenticated
  using (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'));

drop policy if exists "Board slows an item" on public.meeting_item_floor;
create policy "Board slows an item" on public.meeting_item_floor for insert to authenticated
  with check (
    tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member')
    and exists (select 1 from public.meetings m where m.id = meeting_item_floor.meeting_id and m.tenant_id = meeting_item_floor.tenant_id)
  );

drop policy if exists "Board runs the floor" on public.meeting_item_floor;
create policy "Board runs the floor" on public.meeting_item_floor for update to authenticated
  using (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'))
  with check (
    tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member')
    and exists (select 1 from public.meetings m where m.id = meeting_item_floor.meeting_id and m.tenant_id = meeting_item_floor.tenant_id)
  );

-- One building per request, as on every other building-owned table.
select public.apply_tenant_scope();

revoke all on public.meeting_item_floor from anon;

-- A second device follows the first.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'meeting_item_floor') then
    alter publication supabase_realtime add table public.meeting_item_floor;
  end if;
end $$;

-- ── What the room sees ──────────────────────────────────────────────────────
-- The item that is slowed right now: its title, the restated question, who is
-- speaking and how long they have left, and when a recess ends. Any member of
-- the building may call it. It never returns the remark, the queue, the straw
-- poll or anything about who is waiting.
create or replace function public.meeting_room_display(p_meeting_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_tenant uuid;
  v_items jsonb;
  v_agenda jsonb;
  v_floor public.meeting_item_floor;
  v_title text;
  v_speaker jsonb;
  v_left integer;
begin
  select m.tenant_id, m.items, m.agenda into v_tenant, v_items, v_agenda
  from public.meetings m where m.id = p_meeting_id;
  if v_tenant is null then return null; end if;

  if not exists (
    select 1 from public.tenant_users tu
    where tu.user_id = auth.uid() and tu.tenant_id = v_tenant and coalesce(tu.status, 'active') = 'active'
  ) then
    return null;
  end if;

  select f.* into v_floor from public.meeting_item_floor f
  where f.meeting_id = p_meeting_id and f.exit is null
  order by f.slowed_at desc limit 1;
  if not found then return null; end if;

  select e ->> 'title' into v_title
  from jsonb_array_elements(case when jsonb_typeof(v_items) = 'array' then v_items else '[]'::jsonb end) e
  where e ->> 'id' = v_floor.item_id limit 1;
  -- An older meeting keeps a plain agenda list; its item ids are "<meeting>-a<n>".
  if v_title is null and jsonb_typeof(v_agenda) = 'array' and v_floor.item_id ~ ('^' || p_meeting_id::text || '-a[0-9]+$') then
    v_title := v_agenda ->> (substring(v_floor.item_id from '-a([0-9]+)$')::int - 1);
  end if;

  select s into v_speaker
  from jsonb_array_elements(case when jsonb_typeof(v_floor.queue) = 'array' then v_floor.queue else '[]'::jsonb end) s
  where s ->> 'status' = 'speaking' limit 1;

  if v_speaker is not null then
    begin
      v_left := greatest(0, v_floor.speaker_seconds
        - floor(extract(epoch from (now() - (v_speaker ->> 'startedAt')::timestamptz)))::int);
      v_left := least(v_left, v_floor.speaker_seconds);
    exception when others then
      v_left := v_floor.speaker_seconds;
    end;
  end if;

  return jsonb_build_object(
    'title', coalesce(v_title, ''),
    'restated_question', v_floor.restated_question,
    'speaker', case when v_speaker is null then null
               else jsonb_build_object('name', coalesce(v_speaker ->> 'name', ''), 'seconds_left', coalesce(v_left, v_floor.speaker_seconds)) end,
    'recess_until', v_floor.recess_until
  );
end;
$$;
revoke all on function public.meeting_room_display(uuid) from public, anon;
grant execute on function public.meeting_room_display(uuid) to authenticated;
