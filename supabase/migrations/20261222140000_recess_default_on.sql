-- Recess (slowing a heated agenda item in a running meeting) is on for every building today.
-- New buildings get it too: the switch now starts on. Existing rows are not touched.
alter table public.tenant_features alter column recess set default true;
