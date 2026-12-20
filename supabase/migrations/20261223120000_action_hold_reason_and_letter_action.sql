-- Two columns the app already writes and reads, which were never created.
--
-- cases.hold_reason: why an action is on hold. Without it the reason was lost
-- on reload, so an action put on hold by a dispute never came off hold when
-- the dispute closed.
--
-- generated_letters.case_id: the action a letter belongs to. Without it every
-- letter saved from an action or a dispute was refused, so those notices never
-- reached the Outbox. Text, not a foreign key: the demo building's ids are not row ids.

alter table public.cases add column if not exists hold_reason text;
alter table public.generated_letters add column if not exists case_id text;

notify pgrst, 'reload schema';
