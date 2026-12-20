-- A letter can belong to an action (a case). The app has sent case_id with every letter it saves,
-- but the column was never added, so the database refused each one. Text, not a foreign key:
-- the app's case ids are not always uuids.
alter table public.generated_letters add column if not exists case_id text;
