/**
 * What signing sets in motion (pure): the lines shown on the agreement, and
 * the changes the store makes once everyone has signed.
 */
import type { Dispute, DisputeTerm } from '@/types/disputes';
import { addDays } from '../../runbook/model';
import { money, planAmounts, planDates } from './agreement';

type T = Pick<DisputeTerm, 'id' | 'kind' | 'body' | 'termType' | 'data' | 'ownerSide' | 'ownerRole' | 'dueOn'>;
const traded = (terms: T[]) => terms.filter(t => t.kind === 'agreed' && t.termType !== 'held');
const hasWhen = (t: T) => !!t.dueOn || !!t.data?.when || !!t.data?.first_due;

/** One line per thing that happens when the last signature lands. */
export function followThroughPlan(terms: T[]): string[] {
  const mine = traded(terms);
  const lines: string[] = [];
  for (const t of mine) if (t.termType === 'payment_plan') lines.push(`Set up the ${t.data?.months ?? 1} month payment plan`);
  for (const t of mine) if (t.termType === 'fee_waiver') lines.push(`Remove the ${money(t.data?.amount ?? 0)} late fee`);
  if (mine.some(t => !!t.ownerSide && hasWhen(t))) lines.push('Give each promise an owner and a date');
  if (mine.some(t => t.termType === 'notice_practice' && t.data?.bring)) lines.push('Add the notice practice to the next board meeting');
  lines.push("File the signed agreement under the unit's documents", 'Take the action off hold', 'Ask both sides in 30 days if it is holding');
  return lines;
}

export interface PlanToCreate { termId: string; invoiceId: string | null; total: number; months: number; amount: number; startsOn: string; endsOn: string }
export interface FollowThrough {
  plans: PlanToCreate[];
  waivers: { termId: string; unit: string; feeIndex: number }[];
  /** Terms that become promises with an owner and a date. */
  accept: string[];
  /** Notice practices to bring to the next board meeting. */
  agenda: { termId: string; title: string }[];
  dispute: Pick<Dispute, 'step' | 'status' | 'closedAt' | 'feesPaused' | 'checkinOn'>;
}

/** Everything `completeAgreement` does, worked out before any of it is done. */
export function followThrough(dispute: Pick<Dispute, 'unitNumber'>, terms: T[], now: string): FollowThrough {
  const mine = traded(terms);
  const plans = mine.filter(t => t.termType === 'payment_plan' && (t.data?.total ?? 0) > 0 && !!t.data?.first_due).map(t => {
    const months = t.data?.months ?? 1;
    return {
      termId: t.id, invoiceId: t.data?.invoice_id ?? null, total: t.data!.total!, months, amount: planAmounts(t.data!.total!, months)[0],
      startsOn: t.data!.first_due!, endsOn: planDates(t.data!.first_due!, months).slice(-1)[0],
    };
  });
  return {
    plans,
    waivers: mine.filter(t => t.termType === 'fee_waiver' && t.data?.fee_index !== undefined).map(t => ({ termId: t.id, unit: t.data?.unit || dispute.unitNumber || '', feeIndex: t.data!.fee_index! })),
    accept: mine.filter(t => !!t.ownerSide && hasWhen(t)).map(t => t.id),
    agenda: mine.filter(t => t.termType === 'notice_practice' && t.data?.bring).map(t => ({ termId: t.id, title: `Policy: ${t.body}` })),
    dispute: { step: 'closed', status: 'resolved', closedAt: now, feesPaused: plans.length > 0, checkinOn: addDays(now.slice(0, 10), 30) },
  };
}
