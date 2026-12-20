-- ============================================================================
-- Printed mail: the building prints and posts its own letters
-- ============================================================================
-- A building that does not want a mail vendor can choose to print each letter
-- and take it to the Post Office itself. That choice is a third "provider",
-- 'self', beside DocuPost and LetterStream. It has no credentials: api_key
-- stays '' for it. The building pays the Post Office directly, at the counter.
--
-- A letter sent this way is saved by send-mail as 'to-post' with its rendered
-- PDF (the print pack) kept in the private mail-letters bucket under
-- <tenant>/print-packs/. It becomes 'mailed' when a board member records the
-- posting: the USPS tracking number, the date, and who posted it.
--
-- poster_name / poster_email: the one person (a porter, the manager) who is
-- emailed every print pack. Optional.
-- ============================================================================

alter table public.mail_provider_accounts
  drop constraint if exists mail_provider_accounts_provider_check;
alter table public.mail_provider_accounts
  add constraint mail_provider_accounts_provider_check check (provider in ('docupost', 'letterstream', 'self'));

alter table public.mail_provider_accounts add column if not exists poster_name text;
alter table public.mail_provider_accounts add column if not exists poster_email text;

alter table public.mail_records
  drop constraint if exists mail_records_provider_check;
alter table public.mail_records
  add constraint mail_records_provider_check check (provider in ('docupost', 'letterstream', 'self'));
