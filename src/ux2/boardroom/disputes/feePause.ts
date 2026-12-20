/**
 * Late fees stop on a disputed charge while its dispute is open (pure).
 */
import type { Dispute, PaymentPlan } from '@/types/disputes';
import type { CaseTrackerCase } from '@/types/issues';
import type { UnitInvoice } from '@/types/financial';
import { addDays } from '../../runbook/model';
import { planDates } from './agreement';

const unitKey = (u?: string | null) => (u ?? '').trim().toLowerCase();

type Plan = Pick<PaymentPlan, 'status' | 'unitNumber' | 'invoiceId' | 'total' | 'months' | 'amount' | 'startsOn' | 'endsOn'>;
type Inv = Pick<UnitInvoice, 'id' | 'status' | 'paidAmount'>;

/** What has been paid toward a plan, read from its invoice. Null when the plan names no invoice. */
export function planPaid(plan: Plan, invoices: Inv[]): number | null {
  if (!plan.invoiceId) return null;
  const inv = invoices.find(i => i.id === plan.invoiceId);
  return !inv ? 0 : inv.status === 'paid' ? plan.total : inv.paidAmount ?? 0;
}

/** How many installments are covered: "2 of 5 paid". Null when the plan names no invoice. */
export function planProgress(plan: Plan, invoices: Inv[]): { paid: number; months: number } | null {
  const paid = planPaid(plan, invoices);
  if (paid === null) return null;
  return { paid: paid + 0.005 >= plan.total ? plan.months : Math.min(plan.months, Math.floor((paid + 0.005) / (plan.amount || 1))), months: plan.months };
}

/**
 * A plan is current while no installment is more than 10 days late. A plan
 * with no invoice is taken as current until 10 days after its last
 * installment, because nothing says which payments belong to it.
 */
export function planCurrent(plan: Plan, invoices: Inv[], today: string): boolean {
  if (plan.status !== 'active') return false;
  const paid = planPaid(plan, invoices);
  if (paid === null) return today <= addDays(plan.endsOn, 10);
  const cutoff = addDays(today, -10);
  const late = planDates(plan.startsOn, plan.months).filter(d => d < cutoff).length;
  const due = late >= plan.months ? plan.total : late * plan.amount;
  return paid + 0.005 >= due;
}

/**
 * True when an open dispute with fees paused is on that unit and its action
 * links this invoice. An action with no linked invoices pauses every invoice
 * on the unit, because nothing says which charge is in dispute. Also true
 * while the unit has a payment plan on that invoice and the plan is current.
 */
export function isFeePaused(
  unitNumber: string,
  invoiceId: string,
  disputes: Pick<Dispute, 'status' | 'feesPaused' | 'unitNumber' | 'caseId'>[],
  cases: Pick<CaseTrackerCase, 'id' | 'linkedInvoiceIds'>[],
  plans: Plan[] = [],
  invoices: Inv[] = [],
  today: string = new Date().toISOString().slice(0, 10),
): boolean {
  const unit = unitKey(unitNumber);
  if (!unit) return false;
  if (plans.some(p => unitKey(p.unitNumber) === unit && (!p.invoiceId || p.invoiceId === invoiceId) && planCurrent(p, invoices, today))) return true;
  return disputes.some(d => {
    if (d.status !== 'open' || !d.feesPaused || unitKey(d.unitNumber) !== unit) return false;
    const linked = cases.find(c => c.id === d.caseId)?.linkedInvoiceIds ?? [];
    return linked.length === 0 || linked.includes(invoiceId);
  });
}
