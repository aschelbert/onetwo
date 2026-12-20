-- Late fees and collections wait for an open dispute.
--
-- The app skips a disputed charge when it runs late fees or collections
-- (useFinancialStore.runLateFees, collections.ts). The database runs the same
-- two jobs every morning (run_billing_cycle, migration 046; run_collections,
-- migration 056) and did not know about disputes, so the fee still posted
-- overnight. This teaches both jobs the same rule.
--
-- The rule matches the app's isFeePaused: an open dispute with fees paused
-- pauses every dues invoice on its unit. The app narrows that to the invoices
-- linked to the action, but an action's linked invoices are not saved to the
-- database, so here it is always the whole unit. p_invoice is taken so the
-- rule can narrow later without touching the two jobs again.

create or replace function public.dispute_fee_paused(p_tenant uuid, p_unit text, p_invoice text default null)
returns boolean
language sql
stable
set search_path to 'public'
as $$
  select exists (
    select 1 from disputes d
     where d.tenant_id = p_tenant
       and d.status = 'open'
       and d.fees_paused
       and lower(btrim(coalesce(d.unit_number, ''))) = lower(btrim(coalesce(p_unit, '')))
       and btrim(coalesce(p_unit, '')) <> ''
  );
$$;

-- Only the two jobs call it; they run as their owner.
revoke all on function public.dispute_fee_paused(uuid, text, text) from public, anon, authenticated;

-- Each job gets one added line. The rest of each function is taken as it
-- stands, so nothing else about billing or collections can change here. If a
-- function is not the shape this expects, the migration stops and says so.
do $do$
declare
  v_def text;
  v_anchor text;
  v_new text;
begin
  -- run_billing_cycle: no late fee on an invoice whose unit has an open dispute.
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'run_billing_cycle' and pg_get_function_identity_arguments(p.oid) = 'p_tenant uuid, p_today date';
  if v_def is null then raise exception 'run_billing_cycle(uuid, date) not found'; end if;
  if position('dispute_fee_paused' in v_def) = 0 then
    v_anchor := 'f.for_invoice_id = i.id::text)';
    if (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then
      raise exception 'run_billing_cycle is not the shape this migration expects; add the dispute skip by hand';
    end if;
    v_new := replace(v_def, v_anchor, v_anchor || E'\n         -- A charge in an open dispute waits: no late fee until the dispute closes.\n         and not dispute_fee_paused(p_tenant, i.unit_number, i.id::text)');
    execute v_new;
  end if;

  -- run_collections: no collections action for a unit whose overdue invoice is in an open dispute.
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'run_collections' and pg_get_function_identity_arguments(p.oid) = 'p_tenant uuid, p_today date';
  if v_def is null then raise exception 'run_collections(uuid, date) not found'; end if;
  if position('dispute_fee_paused' in v_def) = 0 then
    v_anchor := 'if not found then continue; end if;';
    if (length(v_def) - length(replace(v_def, v_anchor, ''))) / length(v_anchor) <> 1 then
      raise exception 'run_collections is not the shape this migration expects; add the dispute skip by hand';
    end if;
    v_new := replace(v_def, v_anchor, v_anchor || E'\n    -- A charge in an open dispute does not go to collections.\n    if dispute_fee_paused(p_tenant, u.number, inv.id::text) then continue; end if;');
    execute v_new;
  end if;
end
$do$;
