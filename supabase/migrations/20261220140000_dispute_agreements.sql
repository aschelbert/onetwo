-- ============================================================================
-- ONE two HOA - Disputes: confirm what we heard, the agreement, follow-through
-- ============================================================================
-- Finishes a dispute between the board and an owner.
--
--   dispute_terms        gains a type, its details, and when it was done
--   dispute_agreements   the agreed lines exactly as shown, and their hash
--   dispute_signatures   an in-app acknowledgment: typed name, time, hash
--   payment_plans        a plan the board approved for one unit
--   disputes             a check-in date 30 days on, and both answers
--
-- Who may read: the board, as on the other dispute tables. An owner never
-- reads a dispute table. They call the owner_* functions below, which check
-- that the caller's unit is the owner side of that dispute and hand back only
-- what an owner may see: a status line, the summary to confirm, the agreement
-- and their own promises. Never the temperature, the step, what is unknown,
-- the timeline, the board's side or what matters underneath for anyone.
--
-- Also adds the `disputes_owner` switch to tenant_features, off for everyone.
-- Requires the disputes migration and the fee pause migration.
-- ============================================================================

alter table public.tenant_features
  add column if not exists disputes_owner boolean not null default false;

-- ── Tables ──────────────────────────────────────────────────────────────────

alter table public.dispute_terms
  add column if not exists term_type text not null default 'other'
    check (term_type in ('held','payment_plan','fee_waiver','document_share','notice_practice','cure_date','other')),
  add column if not exists data jsonb not null default '{}'::jsonb,  -- payment_plan: {total, months, amount, first_due, invoice_id}; fee_waiver: {unit, fee_index, amount}
  add column if not exists done_at timestamptz,
  add column if not exists proof_ref text;

create table if not exists public.dispute_agreements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  version integer not null default 1,
  status text not null default 'draft' check (status in ('draft','sent','signed','void')),
  body jsonb not null,                 -- the lines exactly as shown: [{text, who, when, held}]
  body_hash text not null,             -- sha256 of the canonical JSON of body
  board_signatures_required integer not null default 2,
  board_signers jsonb not null default '[]'::jsonb,  -- tenant_users.id of the board members asked to sign
  sent_at timestamptz, signed_at timestamptz,
  filed_ref text,
  created_by uuid references public.tenant_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dispute_id, version)
);

create table if not exists public.dispute_signatures (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  agreement_id uuid not null references public.dispute_agreements(id) on delete cascade,
  dispute_id uuid not null references public.disputes(id) on delete cascade,
  signer_kind text not null check (signer_kind in ('owner','board')),
  party_id uuid references public.dispute_parties(id) on delete set null,
  tenant_user_id uuid references public.tenant_users(id) on delete set null,
  typed_name text not null,
  body_hash text not null,
  on_paper boolean not null default false,   -- recorded by the lead from a signed paper copy
  signed_at timestamptz not null default now(),
  unique (agreement_id, tenant_user_id)
);
create index if not exists dispute_signatures_agreement_idx on public.dispute_signatures (agreement_id);

alter table public.disputes
  add column if not exists checkin_on date,
  add column if not exists checkin jsonb not null default '{}'::jsonb;  -- {owner:{holding,note,at}, board:{holding,note,at}}

create table if not exists public.payment_plans (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  unit_number text not null,
  dispute_id uuid references public.disputes(id) on delete set null,
  invoice_id text,
  total numeric not null, months integer not null, amount numeric not null,
  starts_on date not null, ends_on date not null,
  status text not null default 'active' check (status in ('active','completed','defaulted','cancelled')),
  approved_by uuid references public.tenant_users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_plans_unit_idx on public.payment_plans (tenant_id, unit_number, status);

drop trigger if exists trg_dispute_agreements_updated on public.dispute_agreements;
create trigger trg_dispute_agreements_updated before update on public.dispute_agreements
  for each row execute function update_updated_at();
drop trigger if exists trg_payment_plans_updated on public.payment_plans;
create trigger trg_payment_plans_updated before update on public.payment_plans
  for each row execute function update_updated_at();

-- ── Row level security ──────────────────────────────────────────────────────

alter table public.dispute_agreements enable row level security;
alter table public.dispute_signatures enable row level security;
alter table public.payment_plans enable row level security;

drop policy if exists "Board manages dispute agreements" on public.dispute_agreements;
create policy "Board manages dispute agreements" on public.dispute_agreements for all to authenticated
  using (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'))
  with check (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'));

drop policy if exists "Board manages dispute signatures" on public.dispute_signatures;
create policy "Board manages dispute signatures" on public.dispute_signatures for all to authenticated
  using (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'))
  with check (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'));

drop policy if exists "Board manages payment plans" on public.payment_plans;
create policy "Board manages payment plans" on public.payment_plans for all to authenticated
  using (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'))
  with check (tenant_id in (select tu.tenant_id from public.tenant_users tu where tu.user_id = (select auth.uid()) and tu.role = 'board_member'));

-- An owner reads the plans for their own unit, as they read its invoices.
drop policy if exists "Members see their own unit's payment plans" on public.payment_plans;
create policy "Members see their own unit's payment plans" on public.payment_plans for select to authenticated
  using (
    exists (
      select 1 from public.tenant_users tu
      where tu.user_id = (select auth.uid()) and tu.tenant_id = payment_plans.tenant_id
        and nullif(trim(tu.unit), '') is not null
        and lower(trim(tu.unit)) = lower(trim(payment_plans.unit_number))
    )
  );

select public.apply_tenant_scope();

revoke all on public.dispute_agreements, public.dispute_signatures, public.payment_plans from anon;

-- ── Late fees wait while a payment plan is current ──────────────────────────
-- A plan is current while no installment is more than 10 days late. Payments
-- are read from the invoice the plan is on. A plan with no invoice pauses the
-- whole unit until 10 days after its last installment, because nothing says
-- which payments belong to it.

create or replace function public.payment_plan_current(p_plan_id uuid)
returns boolean
language sql
stable
set search_path to 'public'
as $$
  select case
    when pp.status <> 'active' then false
    when pp.invoice_id is null then current_date <= pp.ends_on + 10
    else coalesce((
      select case when i.status = 'paid' then pp.total else coalesce(i.paid_amount, 0) end
        from unit_invoices i where i.id::text = pp.invoice_id and i.tenant_id = pp.tenant_id
    ), 0) + 0.005 >= (
      select case when count(*) >= pp.months then pp.total else count(*) * pp.amount end
        from generate_series(0, pp.months - 1) k
       where (pp.starts_on + make_interval(months => k))::date < current_date - 10
    )
  end
  from payment_plans pp where pp.id = p_plan_id;
$$;
revoke all on function public.payment_plan_current(uuid) from public, anon, authenticated;

create or replace function public.dispute_fee_paused(p_tenant uuid, p_unit text, p_invoice text default null)
returns boolean
language sql
stable
set search_path to 'public'
as $$
  select btrim(coalesce(p_unit, '')) <> '' and (
    exists (
      select 1 from disputes d
       where d.tenant_id = p_tenant
         and d.status = 'open'
         and d.fees_paused
         and lower(btrim(coalesce(d.unit_number, ''))) = lower(btrim(p_unit))
    )
    or exists (
      select 1 from payment_plans pp
       where pp.tenant_id = p_tenant
         and pp.status = 'active'
         and lower(btrim(pp.unit_number)) = lower(btrim(p_unit))
         and (pp.invoice_id is null or p_invoice is null or pp.invoice_id = p_invoice)
         and public.payment_plan_current(pp.id)
    )
  );
$$;
revoke all on function public.dispute_fee_paused(uuid, text, text) from public, anon, authenticated;

-- ── Functions for the owner ─────────────────────────────────────────────────

-- The caller's owner row on this dispute, or null. The caller's unit must be
-- the unit of an owner party, the dispute must be between the board and an
-- owner, and the building must have the owner screens switched on. The first
-- call ties the party to the caller's membership.
create or replace function public.owner_dispute_party(p_dispute_id uuid)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_party uuid;
  v_tu uuid;
begin
  if auth.uid() is null then return null; end if;
  select p.id, tu.id into v_party, v_tu
    from disputes d
    join dispute_parties p on p.dispute_id = d.id and p.side = 'owner'
    join tenant_users tu on tu.tenant_id = d.tenant_id and tu.user_id = auth.uid()
    join tenant_features tf on tf.tenant_id = d.tenant_id and tf.disputes_owner
   where d.id = p_dispute_id
     and d.track = 'board_party'
     and d.status <> 'withdrawn'
     and coalesce(tu.status, 'active') = 'active'
     and nullif(btrim(tu.unit), '') is not null
     and lower(btrim(tu.unit)) = lower(btrim(p.unit_number))
   order by p.created_at
   limit 1;
  if v_party is null then return null; end if;
  update dispute_parties set tenant_user_id = v_tu where id = v_party and tenant_user_id is null;
  return v_party;
end;
$$;
revoke all on function public.owner_dispute_party(uuid) from public, anon, authenticated;

-- What one owner may see of one dispute. p_full adds the summary, the
-- agreement, their promises and the check-in. Called only by the functions
-- below, after owner_dispute_party has said the caller belongs.
create or replace function public.owner_dispute_json(p_dispute_id uuid, p_party_id uuid, p_full boolean)
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare
  d disputes%rowtype;
  p dispute_parties%rowtype;
  a dispute_agreements%rowtype;
  v_what text;
  v_lead_first text;
  v_lead_title text;
  v_sig jsonb;
  v_board_signed integer := 0;
  v_checkin_due boolean;
  v_mine jsonb;
  v_wait text;
  v_plain text;
  v_date date;
  v_out jsonb;
  v_terms jsonb;
begin
  select * into d from disputes where id = p_dispute_id;
  select * into p from dispute_parties where id = p_party_id;
  v_what := regexp_replace(d.title, '^.*?\sdisputes\s+', '');

  select nullif(split_part(btrim(coalesce(tu.name, '')), ' ', 1), ''),
         coalesce(nullif(btrim(tu.board_title), ''), initcap(replace(coalesce(tu.role_key, ''), '_', ' ')))
    into v_lead_first, v_lead_title
    from tenant_users tu where tu.id = d.lead_user_id;
  v_lead_first := coalesce(v_lead_first, 'The board');

  select * into a from dispute_agreements
   where dispute_id = d.id and status in ('sent', 'signed') order by version desc limit 1;
  if a.id is not null then
    select jsonb_build_object('typed_name', s.typed_name, 'signed_at', s.signed_at) into v_sig
      from dispute_signatures s where s.agreement_id = a.id and s.signer_kind = 'owner' and s.party_id = p.id limit 1;
    select count(*) into v_board_signed from dispute_signatures s where s.agreement_id = a.id and s.signer_kind = 'board';
  end if;

  v_checkin_due := d.status = 'resolved' and a.status = 'signed' and d.checkin_on is not null and d.checkin_on <= current_date;
  v_mine := d.checkin -> 'owner';

  if d.status = 'open' and a.status = 'sent' and v_sig is null then
    v_wait := 'sign';
    v_plain := 'What we agreed is ready for you to read and sign.';
  elsif d.status = 'open' and a.status = 'sent' then
    v_plain := format('You have signed. %s of %s board members have signed.', v_board_signed, a.board_signatures_required);
  elsif d.status = 'open' and p.summary_sent_at is not null and p.confirmed_at is null then
    v_wait := 'confirm';
    v_plain := format('%s wrote down what they heard from you. Please check it.', v_lead_first);
    v_date := (p.summary_sent_at + interval '2 days')::date;
  elsif d.status = 'open' and p.confirmed_at is null and p.correction_text is not null then
    v_plain := format('Thank you. %s is fixing the summary and will send it again.', v_lead_first);
  elsif d.status = 'open' and p.confirmed_at is not null then
    v_plain := 'You confirmed what the board heard. The board is working on what it can offer.';
  elsif d.status in ('open', 'paused') then
    v_plain := format('The board is reviewing your concern about %s.', v_what);
  elsif v_checkin_due and v_mine is null then
    v_wait := 'checkin';
    v_plain := format('It has been a month since we agreed on %s. Is it holding?', v_what);
    v_date := d.checkin_on;
  elsif d.status = 'resolved' and a.status = 'signed' then
    v_plain := 'We agreed on this. Your copy is under Documents for this unit.';
  else
    v_plain := 'This is closed.';
  end if;

  v_out := jsonb_build_object(
    'id', d.id,
    'what', v_what,
    'unit', p.unit_number,
    'first_name', nullif(split_part(btrim(coalesce(p.display_name, '')), ' ', 1), ''),
    'open', d.status in ('open', 'paused'),
    'fees_paused', d.status = 'open' and d.fees_paused,
    'waiting_on_you', v_wait,
    'next_plain', v_plain,
    'next_date', v_date
  );
  if not p_full then return v_out; end if;

  -- Their own promises, once everyone has signed.
  if a.status = 'signed' then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', t.id, 'body', t.body, 'due_on', t.due_on, 'done_at', t.done_at, 'status', t.status, 'term_type', t.term_type,
             'can_mark_done', t.done_at is null and t.term_type in ('document_share', 'cure_date', 'other'),
             'plan', (select jsonb_build_object(
                        'months', pp.months, 'amount', pp.amount,
                        'paid', case when pp.invoice_id is null then null else least(pp.months, floor(coalesce((
                                  select case when i.status = 'paid' then pp.total else coalesce(i.paid_amount, 0) end
                                    from unit_invoices i where i.id::text = pp.invoice_id and i.tenant_id = pp.tenant_id), 0) / nullif(pp.amount, 0) + 0.0001))::int end)
                        from payment_plans pp where pp.dispute_id = d.id and t.term_type = 'payment_plan' order by pp.created_at desc limit 1)
           ) order by t.due_on nulls first, t.sort_order), '[]'::jsonb)
      into v_terms
      from dispute_terms t
     where t.dispute_id = d.id and t.kind = 'agreed' and t.owner_side = 'owner' and t.term_type <> 'held';
  end if;

  return v_out || jsonb_build_object(
    'summary', case when p.summary_sent_at is not null then jsonb_build_object(
                 'lines', to_jsonb(string_to_array(coalesce(p.summary_text, ''), E'\n')),
                 'lead_first', v_lead_first, 'lead_title', coalesce(v_lead_title, '')) end,
    'confirmed_at', p.confirmed_at,
    'correction_text', p.correction_text,
    'agreement', case when a.id is not null then jsonb_build_object(
                   'id', a.id, 'body', a.body, 'body_hash', a.body_hash, 'version', a.version, 'status', a.status,
                   'my_signature', v_sig, 'board_signed', v_board_signed, 'board_required', a.board_signatures_required) end,
    'terms', coalesce(v_terms, '[]'::jsonb),
    'checkin', case when v_checkin_due then jsonb_build_object(
                 'question', format('It has been a month since we agreed on %s. Is it holding?', v_what),
                 'mine', v_mine) end
  );
end;
$$;
revoke all on function public.owner_dispute_json(uuid, uuid, boolean) from public, anon, authenticated;

-- The caller's concerns: open ones, and those closed in the last 90 days.
create or replace function public.owner_disputes()
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_tenant uuid := public.current_tenant_id();
  v_out jsonb := '[]'::jsonb;
  v_party uuid;
  r record;
begin
  if auth.uid() is null or v_tenant is null then return v_out; end if;
  for r in
    select d.id
      from disputes d
     where d.tenant_id = v_tenant
       and d.track = 'board_party'
       and (d.status in ('open', 'paused') or d.closed_at > now() - interval '90 days')
     order by d.opened_at desc
  loop
    v_party := public.owner_dispute_party(r.id);
    if v_party is not null then
      v_out := v_out || jsonb_build_array(public.owner_dispute_json(r.id, v_party, false));
    end if;
  end loop;
  return v_out;
end;
$$;
revoke all on function public.owner_disputes() from public, anon;
grant execute on function public.owner_disputes() to authenticated;

create or replace function public.owner_dispute(p_dispute_id uuid)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_party uuid := public.owner_dispute_party(p_dispute_id);
begin
  if v_party is null then return null; end if;
  return public.owner_dispute_json(p_dispute_id, v_party, true);
end;
$$;
revoke all on function public.owner_dispute(uuid) from public, anon;
grant execute on function public.owner_dispute(uuid) to authenticated;

-- "That's right" or "Not quite".
create or replace function public.owner_dispute_confirm(p_dispute_id uuid, p_ok boolean, p_correction text default null)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_party uuid := public.owner_dispute_party(p_dispute_id);
  p dispute_parties%rowtype;
  d disputes%rowtype;
begin
  if v_party is null then return jsonb_build_object('success', false, 'error', 'not_found'); end if;
  select * into p from dispute_parties where id = v_party;
  select * into d from disputes where id = p_dispute_id;
  if d.status <> 'open' or p.summary_sent_at is null or p.confirmed_at is not null then
    return jsonb_build_object('success', false, 'error', 'no_summary');
  end if;
  if p_ok then
    update dispute_parties set confirmed_at = now(), correction_text = null where id = v_party;
    insert into dispute_events (tenant_id, dispute_id, kind, body, created_by)
      values (d.tenant_id, d.id, 'confirmed', '', p.tenant_user_id);
  else
    if nullif(btrim(coalesce(p_correction, '')), '') is null then
      return jsonb_build_object('success', false, 'error', 'empty');
    end if;
    update dispute_parties set correction_text = btrim(p_correction), summary_sent_at = null where id = v_party;
    insert into dispute_events (tenant_id, dispute_id, kind, body, created_by)
      values (d.tenant_id, d.id, 'not_quite', '', p.tenant_user_id);
  end if;
  return jsonb_build_object('success', true);
end;
$$;
revoke all on function public.owner_dispute_confirm(uuid, boolean, text) from public, anon;
grant execute on function public.owner_dispute_confirm(uuid, boolean, text) to authenticated;

-- The owner's acknowledgment of the agreement as they read it. A hash that no
-- longer matches means the terms changed while the page was open.
create or replace function public.owner_dispute_sign(p_agreement_id uuid, p_typed_name text, p_body_hash text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  a dispute_agreements%rowtype;
  p dispute_parties%rowtype;
  v_party uuid;
begin
  select * into a from dispute_agreements where id = p_agreement_id;
  if a.id is null then return jsonb_build_object('success', false, 'error', 'not_found'); end if;
  v_party := public.owner_dispute_party(a.dispute_id);
  if v_party is null then return jsonb_build_object('success', false, 'error', 'not_found'); end if;
  if a.status = 'void' or a.body_hash is distinct from p_body_hash then
    return jsonb_build_object('success', false, 'error', 'changed');
  end if;
  if a.status <> 'sent' then return jsonb_build_object('success', false, 'error', 'not_open'); end if;
  if nullif(btrim(coalesce(p_typed_name, '')), '') is null then
    return jsonb_build_object('success', false, 'error', 'name');
  end if;
  if exists (select 1 from dispute_signatures s where s.agreement_id = a.id and s.signer_kind = 'owner' and s.party_id = v_party) then
    return jsonb_build_object('success', true);
  end if;
  select * into p from dispute_parties where id = v_party;
  insert into dispute_signatures (tenant_id, agreement_id, dispute_id, signer_kind, party_id, tenant_user_id, typed_name, body_hash)
    values (a.tenant_id, a.id, a.dispute_id, 'owner', v_party, p.tenant_user_id, btrim(p_typed_name), a.body_hash);
  insert into dispute_events (tenant_id, dispute_id, kind, body, created_by)
    values (a.tenant_id, a.dispute_id, 'signed', coalesce(nullif(btrim(p.display_name), ''), 'The owner') || ' signed.', p.tenant_user_id);
  return jsonb_build_object('success', true);
end;
$$;
revoke all on function public.owner_dispute_sign(uuid, text, text) from public, anon;
grant execute on function public.owner_dispute_sign(uuid, text, text) to authenticated;

-- The owner marks one of their own promises done. Never a payment plan:
-- that is read from the payments.
create or replace function public.owner_term_done(p_term_id uuid)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  t dispute_terms%rowtype;
begin
  select * into t from dispute_terms where id = p_term_id;
  if t.id is null or public.owner_dispute_party(t.dispute_id) is null then
    return jsonb_build_object('success', false, 'error', 'not_found');
  end if;
  if t.kind <> 'agreed' or t.owner_side is distinct from 'owner' or t.term_type not in ('document_share', 'cure_date', 'other')
     or t.status not in ('accepted', 'missed') then
    return jsonb_build_object('success', false, 'error', 'not_allowed');
  end if;
  update dispute_terms set status = 'done', done_at = now() where id = t.id;
  return jsonb_build_object('success', true);
end;
$$;
revoke all on function public.owner_term_done(uuid) from public, anon;
grant execute on function public.owner_term_done(uuid) to authenticated;

-- A month on: is it holding?
create or replace function public.owner_dispute_checkin(p_dispute_id uuid, p_holding boolean, p_note text default '')
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  d disputes%rowtype;
begin
  if public.owner_dispute_party(p_dispute_id) is null then
    return jsonb_build_object('success', false, 'error', 'not_found');
  end if;
  select * into d from disputes where id = p_dispute_id;
  if d.status <> 'resolved' or d.checkin_on is null or d.checkin_on > current_date then
    return jsonb_build_object('success', false, 'error', 'not_due');
  end if;
  update disputes
     set checkin = coalesce(checkin, '{}'::jsonb) || jsonb_build_object('owner',
           jsonb_build_object('holding', coalesce(p_holding, false), 'note', btrim(coalesce(p_note, '')), 'at', now()))
   where id = p_dispute_id;
  return jsonb_build_object('success', true);
end;
$$;
revoke all on function public.owner_dispute_checkin(uuid, boolean, text) from public, anon;
grant execute on function public.owner_dispute_checkin(uuid, boolean, text) to authenticated;
