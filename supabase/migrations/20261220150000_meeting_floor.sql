-- ============================================================================
-- ONE two HOA - Recess: slowing a heated agenda item
-- ============================================================================
-- When an agenda item turns hot, the board member running the meeting slows
-- it: a neutral restatement of the question, a speaking queue, a recess, a
-- straw poll. That lives on the board-only side of the meeting, keyed by the
-- agenda item's id. Nothing about the argument itself is kept.
--
-- No new rule: "Board manages private meeting data" already covers the row.
--
-- Also adds the `recess` switch to tenant_features, off for everyone.
-- ============================================================================

alter table public.meeting_private
  add column if not exists floor jsonb not null default '{}'::jsonb;  -- by agenda item id

alter table public.tenant_features
  add column if not exists recess boolean not null default false;
