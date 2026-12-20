-- Mail vendor API keys are kept encrypted.
--
-- mail_provider_accounts.api_key held each building's DocuPost or LetterStream
-- key as plain text. Only the service role could read it, but a database dump
-- or backup carried working keys. They now live in Supabase Vault, which
-- stores them encrypted with a key that is not in the database; the row keeps
-- only the id of its secret, and api_key stays empty.
--
-- The move happens in a trigger, so whatever writes a key to the column (the
-- connect-mail-provider function, or the version of it running before this
-- release) has it encrypted on the way in. Reading it back is one function,
-- for the service role only.

alter table public.mail_provider_accounts add column if not exists api_key_secret_id uuid;

comment on column public.mail_provider_accounts.api_key is
  'Always empty at rest. A key written here is moved to Vault by a trigger; read it with mail_account_key().';
comment on column public.mail_provider_accounts.api_key_secret_id is
  'The Vault secret holding this building''s mail vendor API key, if it has one.';

create or replace function public.mail_account_keep_key_in_vault()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(new.api_key, '') <> '' then
    if tg_op = 'UPDATE' then new.api_key_secret_id := old.api_key_secret_id; end if;
    if new.api_key_secret_id is not null
       and exists (select 1 from vault.secrets s where s.id = new.api_key_secret_id) then
      perform vault.update_secret(new.api_key_secret_id, new.api_key);
    else
      new.api_key_secret_id := vault.create_secret(
        new.api_key,
        'mail_provider_key_' || new.tenant_id::text,
        'Mail vendor API key for a building (mail_provider_accounts)');
    end if;
    new.api_key := '';
  elsif tg_op = 'UPDATE' then
    -- No key in this write. A building that now prints and posts its own
    -- letters, or has changed vendor, has no use for the old one; anything
    -- else (recording a balance, a status change) leaves the key alone.
    if new.provider = 'self' or new.provider is distinct from old.provider then
      if old.api_key_secret_id is not null then
        delete from vault.secrets s where s.id = old.api_key_secret_id;
      end if;
      new.api_key_secret_id := null;
    else
      new.api_key_secret_id := old.api_key_secret_id;
    end if;
  else
    new.api_key_secret_id := null;
  end if;
  return new;
end;
$$;

create or replace function public.mail_account_forget_key()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.api_key_secret_id is not null then
    delete from vault.secrets s where s.id = old.api_key_secret_id;
  end if;
  return old;
end;
$$;

drop trigger if exists mail_account_keep_key_in_vault on public.mail_provider_accounts;
create trigger mail_account_keep_key_in_vault
  before insert or update on public.mail_provider_accounts
  for each row execute function public.mail_account_keep_key_in_vault();

drop trigger if exists mail_account_forget_key on public.mail_provider_accounts;
create trigger mail_account_forget_key
  after delete on public.mail_provider_accounts
  for each row execute function public.mail_account_forget_key();

-- The one way to read a key back: the edge functions that send mail.
create or replace function public.mail_account_key(p_tenant_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select d.decrypted_secret
  from public.mail_provider_accounts a
  join vault.decrypted_secrets d on d.id = a.api_key_secret_id
  where a.tenant_id = p_tenant_id;
$$;

revoke all on function public.mail_account_key(uuid) from public, anon, authenticated;
grant execute on function public.mail_account_key(uuid) to service_role;
revoke all on function public.mail_account_keep_key_in_vault() from public, anon, authenticated;
revoke all on function public.mail_account_forget_key() from public, anon, authenticated;

-- Keys already stored as plain text: writing each back to itself runs the trigger.
update public.mail_provider_accounts set api_key = api_key where coalesce(api_key, '') <> '';
