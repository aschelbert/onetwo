-- ============================================================================
-- ONE two HOA - TaskRabbit's receipt on a Tasker job
-- ============================================================================
-- TaskRabbit charges the association directly for a Tasker job; ONE two never
-- handles the payment. The app records that charge in the association's
-- books, and these two columns say what it was recorded against:
--   receipt_ref  TaskRabbit's receipt number for the charge
--   cancel_fee   what TaskRabbit charged for a late cancellation, if anything
-- Both are nullable, so code that does not send them keeps working.

alter table public.tasker_jobs
  add column if not exists receipt_ref text,
  add column if not exists cancel_fee numeric(10,2);
