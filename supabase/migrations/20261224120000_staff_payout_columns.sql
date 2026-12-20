-- Staff payout columns are written by the staff-payment edge function only.
--
-- payroll_staff.stripe_account_id says where a staff member is paid;
-- payroll_staff.stripe_onboarding_complete says Stripe will pay them out;
-- payroll_pay_runs.stripe_transfer_id says a pay run has been paid.
-- Until now a board member could write all three from the browser, so the
-- "building's own staff account" was whatever the browser said it was, and a
-- paid pay run could be made to look unpaid.
--
-- A signed-in user's insert or update now leaves these columns as they were
-- (empty on insert). It is not refused, so the app already running, which
-- still sends them alongside other fields, keeps saving the other fields.
-- The service role (the edge function) and direct database access are not
-- affected.

create or replace function public.keep_staff_payout_columns()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_table_name = 'payroll_staff' then
    if tg_op = 'INSERT' then
      new.stripe_account_id := null;
      new.stripe_onboarding_complete := false;
    else
      new.stripe_account_id := old.stripe_account_id;
      new.stripe_onboarding_complete := old.stripe_onboarding_complete;
    end if;
  elsif tg_table_name = 'payroll_pay_runs' then
    if tg_op = 'INSERT' then
      new.stripe_transfer_id := null;
    else
      new.stripe_transfer_id := old.stripe_transfer_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists keep_staff_payout_columns on public.payroll_staff;
create trigger keep_staff_payout_columns
  before insert or update on public.payroll_staff
  for each row execute function public.keep_staff_payout_columns();

drop trigger if exists keep_staff_payout_columns on public.payroll_pay_runs;
create trigger keep_staff_payout_columns
  before insert or update on public.payroll_pay_runs
  for each row execute function public.keep_staff_payout_columns();

-- One Stripe account belongs to one staff record, so to one building.
create unique index if not exists payroll_staff_stripe_account_id_key
  on public.payroll_staff (stripe_account_id)
  where stripe_account_id is not null;
