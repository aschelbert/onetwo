import { supabase, logDbError } from '@/lib/supabase';
import { missingColumn } from '@/lib/services/missingColumn';
import type { BudgetCategory, ReserveItem, ChartOfAccountsEntry, GLEntry, Unit, UnitInvoice } from '@/types/financial';
import type { WorkOrder } from '@/data/financial';
import type { PaymentOrder } from '@/lib/financial-logic';

// ── Units (composite PK: tenant_id + number) ──

export function rowToUnit(r: Record<string, unknown>): Unit {
  return {
    number: r.number as string,
    owner: r.owner as string,
    email: r.email as string,
    phone: r.phone as string,
    monthlyFee: Number(r.monthly_fee),
    votingPct: Number(r.voting_pct),
    status: r.status as Unit['status'],
    balance: Number(r.balance),
    moveIn: (r.move_in as string) || null,
    sqft: Number(r.sqft),
    bedrooms: Number(r.bedrooms),
    parking: (r.parking as string) || null,
    payments: (r.payments || []) as Unit['payments'],
    lateFees: (r.late_fees || []) as Unit['lateFees'],
    specialAssessments: (r.special_assessments || []) as Unit['specialAssessments'],
    stripeCustomerId: (r.stripe_customer_id as string) || null,
  };
}

/**
 * The building's units as this member may see them: the board and the manager
 * get every field; anyone else gets the roster with other owners' contact
 * details and money blanked (units_for_member, migration 20261123120000).
 * A database without that function yet falls back to the table, where row
 * policies decide.
 */
export async function fetchUnits(tenantId: string): Promise<Unit[] | null> {
  if (!supabase) return null;
  const roster = await supabase.rpc('units_for_member', { p_tenant_id: tenantId });
  if (!roster.error && Array.isArray(roster.data)) {
    return (roster.data as Record<string, unknown>[]).map(rowToUnit).sort((a, b) => a.number.localeCompare(b.number));
  }
  const { data, error } = await supabase
    .from('units')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('number');
  if (error) { logDbError('fetchUnits error:', error); return null; }
  return (data || []).map(rowToUnit);
}

export async function upsertUnit(tenantId: string, u: Unit): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('units').upsert({
    tenant_id: tenantId,
    number: u.number, owner: u.owner, email: u.email, phone: u.phone,
    monthly_fee: u.monthlyFee, voting_pct: u.votingPct, status: u.status,
    balance: u.balance, move_in: u.moveIn, sqft: u.sqft, bedrooms: u.bedrooms,
    parking: u.parking, payments: u.payments, late_fees: u.lateFees,
    special_assessments: u.specialAssessments, stripe_customer_id: u.stripeCustomerId || null,
  }, { onConflict: 'tenant_id,number' });
  if (error) { logDbError('upsertUnit error:', error); return false; }
  return true;
}

export async function deleteUnit(tenantId: string, unitNum: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('units').delete().eq('tenant_id', tenantId).eq('number', unitNum);
  if (error) { logDbError('deleteUnit error:', error); return false; }
  return true;
}

// ── Budget Categories ──

export function rowToBudgetCategory(r: Record<string, unknown>): BudgetCategory {
  return {
    id: r.id as string,
    name: r.name as string,
    budgeted: Number(r.budgeted),
    expenses: (r.expenses || []) as BudgetCategory['expenses'],
  };
}

export async function fetchBudgetCategories(tenantId: string): Promise<BudgetCategory[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('budget_categories')
    .select('*')
    .eq('tenant_id', tenantId);
  if (error) { logDbError('fetchBudgetCategories error:', error); return null; }
  return (data || []).map(rowToBudgetCategory);
}

export async function createBudgetCategory(tenantId: string, c: BudgetCategory): Promise<BudgetCategory | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('budget_categories')
    .insert({ tenant_id: tenantId, name: c.name, budgeted: c.budgeted, expenses: c.expenses })
    .select()
    .single();
  if (error) { logDbError('createBudgetCategory error:', error); return null; }
  return rowToBudgetCategory(data);
}

export async function updateBudgetCategory(id: string, updates: Partial<BudgetCategory>): Promise<boolean> {
  if (!supabase) return false;
  const row: Record<string, unknown> = {};
  if (updates.name !== undefined) row.name = updates.name;
  if (updates.budgeted !== undefined) row.budgeted = updates.budgeted;
  if (updates.expenses !== undefined) row.expenses = updates.expenses;
  const { error } = await supabase.from('budget_categories').update(row).eq('id', id);
  if (error) { logDbError('updateBudgetCategory error:', error); return false; }
  return true;
}

export async function deleteBudgetCategory(id: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('budget_categories').delete().eq('id', id);
  if (error) { logDbError('deleteBudgetCategory error:', error); return false; }
  return true;
}

// ── Reserve Items ──

export function rowToReserveItem(r: Record<string, unknown>): ReserveItem {
  return {
    id: r.id as string,
    name: r.name as string,
    estimatedCost: Number(r.estimated_cost),
    currentFunding: Number(r.current_funding),
    usefulLife: Number(r.useful_life),
    lastReplaced: r.last_replaced as string,
    yearsRemaining: Number(r.years_remaining),
    isContingency: r.is_contingency as boolean,
  };
}

export async function fetchReserveItems(tenantId: string): Promise<ReserveItem[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('reserve_items')
    .select('*')
    .eq('tenant_id', tenantId);
  if (error) { logDbError('fetchReserveItems error:', error); return null; }
  return (data || []).map(rowToReserveItem);
}

export async function createReserveItem(tenantId: string, item: ReserveItem): Promise<ReserveItem | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('reserve_items')
    .insert({
      tenant_id: tenantId, name: item.name, estimated_cost: item.estimatedCost,
      current_funding: item.currentFunding, useful_life: item.usefulLife,
      last_replaced: item.lastReplaced, years_remaining: item.yearsRemaining,
      is_contingency: item.isContingency,
    })
    .select()
    .single();
  if (error) { logDbError('createReserveItem error:', error); return null; }
  return rowToReserveItem(data);
}

export async function updateReserveItem(id: string, updates: Partial<ReserveItem>): Promise<boolean> {
  if (!supabase) return false;
  const row: Record<string, unknown> = {};
  if (updates.name !== undefined) row.name = updates.name;
  if (updates.estimatedCost !== undefined) row.estimated_cost = updates.estimatedCost;
  if (updates.currentFunding !== undefined) row.current_funding = updates.currentFunding;
  if (updates.usefulLife !== undefined) row.useful_life = updates.usefulLife;
  if (updates.lastReplaced !== undefined) row.last_replaced = updates.lastReplaced;
  if (updates.yearsRemaining !== undefined) row.years_remaining = updates.yearsRemaining;
  if (updates.isContingency !== undefined) row.is_contingency = updates.isContingency;
  const { error } = await supabase.from('reserve_items').update(row).eq('id', id);
  if (error) { logDbError('updateReserveItem error:', error); return false; }
  return true;
}

export async function deleteReserveItem(id: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('reserve_items').delete().eq('id', id);
  if (error) { logDbError('deleteReserveItem error:', error); return false; }
  return true;
}

// ── Chart of Accounts (composite PK: tenant_id + num) ──

export function rowToCoA(r: Record<string, unknown>): ChartOfAccountsEntry {
  return {
    num: r.num as string,
    name: r.name as string,
    type: r.type as ChartOfAccountsEntry['type'],
    sub: r.sub as string,
    parent: (r.parent as string) || null,
    budgetCat: (r.budget_cat as string) || undefined,
    reserveItem: (r.reserve_item as string) || undefined,
    fund: (r.fund as ChartOfAccountsEntry['fund']) || undefined,
  };
}

export async function fetchChartOfAccounts(tenantId: string): Promise<ChartOfAccountsEntry[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('chart_of_accounts')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('num');
  if (error) { logDbError('fetchChartOfAccounts error:', error); return null; }
  return (data || []).map(rowToCoA);
}

export async function upsertCoAEntry(tenantId: string, entry: ChartOfAccountsEntry): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('chart_of_accounts').upsert({
    tenant_id: tenantId, num: entry.num, name: entry.name, type: entry.type,
    sub: entry.sub, parent: entry.parent, budget_cat: entry.budgetCat || null,
    reserve_item: entry.reserveItem || null, fund: entry.fund || null,
  }, { onConflict: 'tenant_id,num' });
  if (error) { logDbError('upsertCoAEntry error:', error); return false; }
  return true;
}

/** Writes many chart rows at once; used to give a building its default chart. */
export async function upsertCoAEntries(tenantId: string, entries: ChartOfAccountsEntry[]): Promise<boolean> {
  if (!supabase || entries.length === 0) return false;
  const { error } = await supabase.from('chart_of_accounts').upsert(entries.map(entry => ({
    tenant_id: tenantId, num: entry.num, name: entry.name, type: entry.type,
    sub: entry.sub, parent: entry.parent, budget_cat: entry.budgetCat || null,
    reserve_item: entry.reserveItem || null, fund: entry.fund || null,
  })), { onConflict: 'tenant_id,num' });
  if (error) { logDbError('upsertCoAEntries error:', error); return false; }
  return true;
}

export async function deleteCoAEntry(tenantId: string, num: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('chart_of_accounts').delete().eq('tenant_id', tenantId).eq('num', num);
  if (error) { logDbError('deleteCoAEntry error:', error); return false; }
  return true;
}

// ── General Ledger ──

export function rowToGLEntry(r: Record<string, unknown>): GLEntry {
  return {
    id: r.local_id as string,
    date: r.date as string,
    memo: r.memo as string,
    debitAcct: r.debit_acct as string,
    creditAcct: r.credit_acct as string,
    amount: Number(r.amount),
    source: r.source as GLEntry['source'],
    sourceId: (r.source_id as string) || null,
    posted: r.posted as string,
    postedBy: (r.posted_by as string) || undefined,
    status: r.status as 'posted' | 'void',
  };
}

export async function fetchGeneralLedger(tenantId: string): Promise<GLEntry[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('general_ledger')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('date');
  if (error) { logDbError('fetchGeneralLedger error:', error); return null; }
  return (data || []).map(rowToGLEntry);
}

export async function createGLEntry(tenantId: string, entry: GLEntry): Promise<boolean> {
  if (!supabase) return false;
  const row: Record<string, unknown> = {
    tenant_id: tenantId, local_id: entry.id, date: entry.date, memo: entry.memo,
    debit_acct: entry.debitAcct, credit_acct: entry.creditAcct, amount: entry.amount,
    source: entry.source, source_id: entry.sourceId, posted: entry.posted, status: entry.status,
    ...(entry.postedBy ? { posted_by: entry.postedBy } : {}),
  };
  let { error } = await supabase.from('general_ledger').insert(row);
  // A database without the posted-by column yet still takes the entry.
  if (error && 'posted_by' in row && missingColumn(error, 'posted_by')) {
    const { posted_by: _p, ...rest } = row;
    ({ error } = await supabase.from('general_ledger').insert(rest));
  }
  if (error) { logDbError('createGLEntry error:', error); return false; }
  return true;
}

/** Mark an entry void (it stops counting everywhere) or posted again. */
export async function setGLEntryStatus(tenantId: string, localId: string, status: GLEntry['status'], reason?: string): Promise<boolean> {
  if (!supabase) return false;
  const row: Record<string, unknown> = { status };
  if (reason !== undefined) row.reason = reason;
  const { error } = await supabase.from('general_ledger').update(row).eq('tenant_id', tenantId).eq('local_id', localId);
  if (error) { logDbError('setGLEntryStatus error:', error); return false; }
  return true;
}

// ── Work Orders ──

export function rowToWorkOrder(r: Record<string, unknown>): WorkOrder {
  return {
    id: r.local_id as string,
    title: r.title as string,
    vendor: r.vendor as string,
    description: r.description as string,
    acctNum: r.acct_num as string,
    amount: Number(r.amount),
    status: r.status as WorkOrder['status'],
    caseId: (r.case_id as string) || null,
    createdDate: r.created_date as string,
    approvedDate: (r.approved_date as string) || null,
    invoiceNum: (r.invoice_num as string) || null,
    invoiceDate: (r.invoice_date as string) || null,
    paidDate: (r.paid_date as string) || null,
    glEntryId: (r.gl_entry_id as string) || null,
    attachments: (r.attachments || []) as WorkOrder['attachments'],
    accrualGlEntryId: (r.accrual_gl_entry_id as string) || null,
    signoff: (r.signoff as WorkOrder['signoff']) || null,
    people: (r.people as WorkOrder['people']) || null,
  };
}

export async function fetchWorkOrders(tenantId: string): Promise<WorkOrder[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('work_orders')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_date', { ascending: false });
  if (error) { logDbError('fetchWorkOrders error:', error); return null; }
  return (data || []).map(rowToWorkOrder);
}

export async function createWorkOrder(tenantId: string, wo: WorkOrder): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from('work_orders').insert({
    tenant_id: tenantId, local_id: wo.id, title: wo.title, vendor: wo.vendor,
    description: wo.description, acct_num: wo.acctNum, amount: wo.amount,
    status: wo.status, case_id: wo.caseId, created_date: wo.createdDate,
    approved_date: wo.approvedDate, invoice_num: wo.invoiceNum,
    invoice_date: wo.invoiceDate, paid_date: wo.paidDate,
    gl_entry_id: wo.glEntryId, attachments: wo.attachments,
    accrual_gl_entry_id: wo.accrualGlEntryId || null,
  });
  if (error) { logDbError('createWorkOrder error:', error); return false; }
  return true;
}

export async function updateWorkOrderByLocalId(tenantId: string, localId: string, updates: Partial<WorkOrder>): Promise<boolean> {
  if (!supabase) return false;
  const row: Record<string, unknown> = {};
  if (updates.title !== undefined) row.title = updates.title;
  if (updates.vendor !== undefined) row.vendor = updates.vendor;
  if (updates.description !== undefined) row.description = updates.description;
  if (updates.acctNum !== undefined) row.acct_num = updates.acctNum;
  if (updates.amount !== undefined) row.amount = updates.amount;
  if (updates.status !== undefined) row.status = updates.status;
  if (updates.caseId !== undefined) row.case_id = updates.caseId;
  if (updates.approvedDate !== undefined) row.approved_date = updates.approvedDate;
  if (updates.invoiceNum !== undefined) row.invoice_num = updates.invoiceNum;
  if (updates.invoiceDate !== undefined) row.invoice_date = updates.invoiceDate;
  if (updates.paidDate !== undefined) row.paid_date = updates.paidDate;
  if (updates.glEntryId !== undefined) row.gl_entry_id = updates.glEntryId;
  if (updates.attachments !== undefined) row.attachments = updates.attachments;
  if (updates.accrualGlEntryId !== undefined) row.accrual_gl_entry_id = updates.accrualGlEntryId;
  if (updates.signoff) row.signoff = updates.signoff;
  if (updates.people) row.people = updates.people;
  let { error } = await supabase.from('work_orders').update(row).eq('tenant_id', tenantId).eq('local_id', localId);
  // A database without the sign-off or people columns yet still saves the rest of the work order.
  for (const col of ['signoff', 'people']) {
    if (error && col in row && missingColumn(error, col)) {
      delete row[col];
      ({ error } = await supabase.from('work_orders').update(row).eq('tenant_id', tenantId).eq('local_id', localId));
    }
  }
  if (error) { logDbError('updateWorkOrder error:', error); return false; }
  return true;
}

// ── Unit Invoices ──

export function rowToUnitInvoice(r: Record<string, unknown>): UnitInvoice {
  return {
    id: r.id as string,
    unitNumber: r.unit_number as string,
    type: r.type as UnitInvoice['type'],
    description: r.description as string,
    amount: Number(r.amount),
    status: r.status as UnitInvoice['status'],
    createdDate: r.created_date as string,
    dueDate: r.due_date as string,
    paidDate: (r.paid_date as string) || null,
    paidAmount: r.paid_amount != null ? Number(r.paid_amount) : null,
    fund: (r.fund as UnitInvoice['fund']) || null,
    forInvoiceId: (r.for_invoice_id as string) || null,
    paymentMethod: (r.payment_method as string) || null,
    stripePaymentLink: (r.stripe_payment_link as string) || null,
    payerName: (r.payer_name as string) || null,
    payerEmail: (r.payer_email as string) || null,
    glEntryId: (r.gl_entry_id as string) || null,
    paymentGlEntryId: (r.payment_gl_entry_id as string) || null,
    stripeCheckoutSessionId: (r.stripe_checkout_session_id as string) || null,
    stripePaymentIntentId: (r.stripe_payment_intent_id as string) || null,
    refundAmount: r.refund_amount != null ? Number(r.refund_amount) : null,
    refundDate: (r.refund_date as string) || null,
    refundReason: (r.refund_reason as string) || null,
    refundGlEntryId: (r.refund_gl_entry_id as string) || null,
    stripeRefundId: (r.stripe_refund_id as string) || null,
  };
}

export async function fetchUnitInvoices(tenantId: string): Promise<UnitInvoice[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('unit_invoices')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('created_date', { ascending: false });
  if (error) { logDbError('fetchUnitInvoices error:', error); return null; }
  return (data || []).map(rowToUnitInvoice);
}

export async function createUnitInvoice(tenantId: string, inv: UnitInvoice): Promise<UnitInvoice | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('unit_invoices')
    .insert({
      tenant_id: tenantId, unit_number: inv.unitNumber, type: inv.type,
      description: inv.description, amount: inv.amount, status: inv.status,
      created_date: inv.createdDate, due_date: inv.dueDate, paid_date: inv.paidDate,
      paid_amount: inv.paidAmount, payment_method: inv.paymentMethod,
      stripe_payment_link: inv.stripePaymentLink, gl_entry_id: inv.glEntryId,
      payment_gl_entry_id: inv.paymentGlEntryId,
      stripe_checkout_session_id: inv.stripeCheckoutSessionId || null,
      stripe_payment_intent_id: inv.stripePaymentIntentId || null,
      fund: inv.fund || null,
      for_invoice_id: inv.forInvoiceId || null,
      // Only an invoice to an outside party names a payer, so every other invoice saves as it always has.
      ...(inv.payerName ? { payer_name: inv.payerName, payer_email: inv.payerEmail || null } : {}),
    })
    .select()
    .single();
  if (error) { logDbError('createUnitInvoice error:', error); return null; }
  return rowToUnitInvoice(data);
}

export async function updateUnitInvoice(id: string, updates: Partial<UnitInvoice>): Promise<boolean> {
  if (!supabase) return false;
  const row: Record<string, unknown> = {};
  if (updates.status !== undefined) row.status = updates.status;
  if (updates.dueDate !== undefined) row.due_date = updates.dueDate;
  if (updates.glEntryId !== undefined) row.gl_entry_id = updates.glEntryId;
  if (updates.paidDate !== undefined) row.paid_date = updates.paidDate;
  if (updates.paidAmount !== undefined) row.paid_amount = updates.paidAmount;
  if (updates.paymentMethod !== undefined) row.payment_method = updates.paymentMethod;
  if (updates.paymentGlEntryId !== undefined) row.payment_gl_entry_id = updates.paymentGlEntryId;
  if (updates.stripeCheckoutSessionId !== undefined) row.stripe_checkout_session_id = updates.stripeCheckoutSessionId;
  if (updates.stripePaymentIntentId !== undefined) row.stripe_payment_intent_id = updates.stripePaymentIntentId;
  if (updates.refundAmount !== undefined) row.refund_amount = updates.refundAmount;
  if (updates.refundDate !== undefined) row.refund_date = updates.refundDate;
  if (updates.refundReason !== undefined) row.refund_reason = updates.refundReason;
  if (updates.refundGlEntryId !== undefined) row.refund_gl_entry_id = updates.refundGlEntryId;
  if (updates.stripeRefundId !== undefined) row.stripe_refund_id = updates.stripeRefundId;
  const { error } = await supabase.from('unit_invoices').update(row).eq('id', id);
  if (error) { logDbError('updateUnitInvoice error:', error); return false; }
  return true;
}

// ── Financial Settings (one-to-one) ──

export interface FinancialSettingsRow {
  hoaDueDay: number;
  annualReserveContribution: number;
  stripeConnectId: string | null;
  stripeOnboardingComplete: boolean;
  autoBillingEnabled: boolean;
  lastBillingRun: string | null;
  lateFeeEnabled: boolean;
  lateFeeAmount: number;
  lateFeeGraceDays: number;
  lastLateFeeRun: string | null;
  /** The books are closed through this date (YYYY-MM-DD); nothing posts on or before it. */
  closedThrough: string | null;
  autoReserveTransfer: boolean;
  paymentOrder: PaymentOrder;
  /** "Where things post": the building's account mapping, so the server posts to the same accounts as the app. */
  glAccountMapping: Record<string, string> | null;
  /** Day of the month (1–28) the month close runbook opens its case for the month just ended. */
  monthCloseStartDay: number;
  /** The Month close switch on the Runbooks tab; the database job skips a building that turned it off. */
  monthCloseEnabled: boolean;
  /** Runbooks the building switched off, by id, for every runbook the database also runs. */
  runbooksOff: string[];
  /** The board's choice: every member sees every unit's balance, or every unit's email and phone. Off unless switched on. */
  ownersSeeBalances: boolean;
  ownersSeeContacts: boolean;
  /** When the last professional reserve study was done (YYYY-MM-DD), and how many years one lasts. */
  reserveStudyDate: string | null;
  reserveStudyEveryYears: number;
  /** The most one Tasker job may cost before the board votes on it (Book a Tasker on an action). */
  taskerLimit: number;
}

export async function fetchFinancialSettings(tenantId: string): Promise<FinancialSettingsRow | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('financial_settings')
    .select('*')
    .eq('tenant_id', tenantId)
    .maybeSingle();
  if (error) { logDbError('fetchFinancialSettings error:', error); return null; }
  if (!data) return null;
  return {
    hoaDueDay: Number(data.hoa_due_day),
    annualReserveContribution: Number(data.annual_reserve_contribution),
    stripeConnectId: data.stripe_connect_id || null,
    stripeOnboardingComplete: data.stripe_onboarding_complete as boolean,
    autoBillingEnabled: data.auto_billing_enabled as boolean ?? false,
    lastBillingRun: (data.last_billing_run as string) || null,
    lateFeeEnabled: data.late_fee_enabled as boolean ?? false,
    lateFeeAmount: Number(data.late_fee_amount ?? 25),
    lateFeeGraceDays: Number(data.late_fee_grace_days ?? 15),
    lastLateFeeRun: (data.last_late_fee_run as string) || null,
    closedThrough: (data.closed_through as string) || null,
    autoReserveTransfer: (data.auto_reserve_transfer as boolean) ?? true,
    paymentOrder: data.payment_order === 'oldest-first' ? 'oldest-first' : 'dues-first',
    glAccountMapping: (data.gl_account_mapping as Record<string, string>) || null,
    monthCloseStartDay: Number(data.month_close_start_day ?? 1) || 1,
    monthCloseEnabled: (data.month_close_enabled as boolean) ?? true,
    runbooksOff: Array.isArray(data.runbooks_off) ? (data.runbooks_off as string[]) : [],
    ownersSeeBalances: data.owners_see_balances === true,
    ownersSeeContacts: data.owners_see_contacts === true,
    reserveStudyDate: (data.reserve_study_date as string) || null,
    reserveStudyEveryYears: Number(data.reserve_study_every_years ?? 3) || 3,
    taskerLimit: data.tasker_limit == null ? 300 : Number(data.tasker_limit),
  };
}

export async function upsertFinancialSettings(tenantId: string, s: Partial<FinancialSettingsRow>): Promise<boolean> {
  if (!supabase) return false;
  const row: Record<string, unknown> = { tenant_id: tenantId };
  if (s.hoaDueDay !== undefined) row.hoa_due_day = s.hoaDueDay;
  if (s.annualReserveContribution !== undefined) row.annual_reserve_contribution = s.annualReserveContribution;
  if (s.stripeConnectId !== undefined) row.stripe_connect_id = s.stripeConnectId;
  if (s.stripeOnboardingComplete !== undefined) row.stripe_onboarding_complete = s.stripeOnboardingComplete;
  if (s.autoBillingEnabled !== undefined) row.auto_billing_enabled = s.autoBillingEnabled;
  if (s.lastBillingRun !== undefined) row.last_billing_run = s.lastBillingRun;
  if (s.lateFeeEnabled !== undefined) row.late_fee_enabled = s.lateFeeEnabled;
  if (s.lateFeeAmount !== undefined) row.late_fee_amount = s.lateFeeAmount;
  if (s.lateFeeGraceDays !== undefined) row.late_fee_grace_days = s.lateFeeGraceDays;
  if (s.lastLateFeeRun !== undefined) row.last_late_fee_run = s.lastLateFeeRun;
  if (s.closedThrough !== undefined) row.closed_through = s.closedThrough;
  if (s.autoReserveTransfer !== undefined) row.auto_reserve_transfer = s.autoReserveTransfer;
  if (s.glAccountMapping !== undefined) row.gl_account_mapping = s.glAccountMapping;
  if (s.paymentOrder !== undefined) row.payment_order = s.paymentOrder;
  if (s.monthCloseStartDay !== undefined) row.month_close_start_day = s.monthCloseStartDay;
  if (s.monthCloseEnabled !== undefined) row.month_close_enabled = s.monthCloseEnabled;
  if (s.runbooksOff !== undefined) row.runbooks_off = s.runbooksOff;
  if (s.ownersSeeBalances !== undefined) row.owners_see_balances = s.ownersSeeBalances;
  if (s.ownersSeeContacts !== undefined) row.owners_see_contacts = s.ownersSeeContacts;
  if (s.reserveStudyDate !== undefined) row.reserve_study_date = s.reserveStudyDate;
  if (s.reserveStudyEveryYears !== undefined) row.reserve_study_every_years = s.reserveStudyEveryYears;
  if (s.taskerLimit !== undefined) row.tasker_limit = s.taskerLimit;
  const { error } = await supabase.from('financial_settings').upsert(row, { onConflict: 'tenant_id' });
  if (error) { logDbError('upsertFinancialSettings error:', error); return false; }
  return true;
}

// ── Bulk fetch for loadFromDb ──

export async function fetchAllFinancialData(tenantId: string) {
  const [units, budgetCategories, reserveItems, chartOfAccounts, generalLedger, workOrders, unitInvoices, settings] = await Promise.all([
    fetchUnits(tenantId),
    fetchBudgetCategories(tenantId),
    fetchReserveItems(tenantId),
    fetchChartOfAccounts(tenantId),
    fetchGeneralLedger(tenantId),
    fetchWorkOrders(tenantId),
    fetchUnitInvoices(tenantId),
    fetchFinancialSettings(tenantId),
  ]);
  return { units, budgetCategories, reserveItems, chartOfAccounts, generalLedger, workOrders, unitInvoices, settings };
}
