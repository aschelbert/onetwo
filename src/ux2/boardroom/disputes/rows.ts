/**
 * Open disputes as rows for Current Actions (pure).
 */
import type { CaseTrackerCase } from '@/types/issues';
import type { Dispute, DisputeEvent, DisputeParty, DisputeTerm, PaymentPlan } from '@/types/disputes';
import type { UnitInvoice } from '@/types/financial';
import { planCurrent, planProgress } from './feePause';
import { daysBetween } from '../../runbook/model';
import { nextMove, stepDue, stepNumber, STEP_NAME, TEMPERATURE_LABEL } from './defaults';
import { STAGE_FOR_BOARD, STAGE_NEXT, stageDue, stageOf } from '../mediation/stage';

export interface DisputeRow {
  d: Dispute;
  /** The action it sits beside, when it is loaded. */
  c?: CaseTrackerCase;
  title: string;
  /** "{action id} · Unit {unit}" */
  note: string;
  /** "Step 2 of 5 · Hear both sides" */
  where: string;
  temperature: string;
  next: string;
  /** tenant_users.id of the lead; the view turns it into a name. */
  leadUserId: string | null;
  leadRole: string | null;
  due: string | null;
  overdue: boolean;
  priority: 'High' | 'Medium';
}

export function disputeRows(disputes: Dispute[], parties: DisputeParty[], cases: CaseTrackerCase[], today: string, events: DisputeEvent[] = [], agreementsOut: string[] = []): DisputeRow[] {
  return disputes
    .filter(d => d.status === 'open')
    .map(d => {
      const c = cases.find(x => x.id === d.caseId);
      if (d.track === 'mediation') {
        // A sealed mediation: the stage and a date, read from the dispute row alone. Never who has answered, never what.
        const stage = stageOf(d);
        const due = stageDue(d);
        return {
          d, c, title: d.title, note: d.caseId ?? '', where: STAGE_FOR_BOARD[stage], temperature: 'Sealed mediation', next: STAGE_NEXT[stage],
          leadUserId: d.leadUserId, leadRole: d.leadRole, due, overdue: !!due && daysBetween(today, due) < 0, priority: 'Medium' as const,
        };
      }
      const due = stepDue(d, events);
      const unit = d.unitNumber || c?.unit || '';
      return {
        d, c,
        title: d.title,
        note: [d.caseId, unit ? `Unit ${unit}` : ''].filter(Boolean).join(' · '),
        where: `Step ${stepNumber(d.step)} of 5 · ${STEP_NAME[d.step]}`,
        temperature: TEMPERATURE_LABEL[d.temperature],
        next: nextMove(d, parties, { agreementOut: agreementsOut.includes(d.id) }).short,
        leadUserId: d.leadUserId,
        leadRole: d.leadRole,
        due,
        overdue: !!due && daysBetween(today, due) < 0,
        priority: d.temperature === 'heated' || d.temperature === 'hostile' ? 'High' as const : 'Medium' as const,
      };
    })
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.priority === b.priority ? 0 : a.priority === 'High' ? -1 : 1) || (a.due ?? '9999').localeCompare(b.due ?? '9999'));
}

/** A promise from a signed agreement: who owes it, by when, and whether it was kept. */
export interface PromiseRow {
  term: DisputeTerm;
  due: string | null;
  done: boolean;
  /** Seven days past due and not done, or a plan installment more than 10 days late. */
  missed: boolean;
  /** "2 of 5 paid", for a payment plan on an invoice. */
  progress: { paid: number; months: number } | null;
}

const MISSED_AFTER_DAYS = 7;

/** The promises of one dispute, in date order. Held lines are not promises. */
export function promiseRows(
  disputeId: string,
  terms: DisputeTerm[],
  plans: PaymentPlan[],
  invoices: Pick<UnitInvoice, 'id' | 'status' | 'paidAmount'>[],
  today: string,
): PromiseRow[] {
  const plan = plans.filter(p => p.disputeId === disputeId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return terms
    .filter(t => t.disputeId === disputeId && t.kind === 'agreed' && t.termType !== 'held' && t.status !== 'proposed')
    .map(t => {
      if (t.termType === 'payment_plan' && plan) {
        const progress = planProgress(plan, invoices);
        const done = plan.status === 'completed' || (!!progress && progress.paid >= progress.months);
        return { term: t, due: plan.endsOn, done, missed: !done && (plan.status === 'defaulted' || (plan.status === 'active' && !planCurrent(plan, invoices, today))), progress };
      }
      const done = t.status === 'done' || !!t.doneAt;
      return { term: t, due: t.dueOn, done, missed: !done && (t.status === 'missed' || (!!t.dueOn && daysBetween(today, t.dueOn) < -MISSED_AFTER_DAYS)), progress: null };
    })
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || a.term.sortOrder - b.term.sortOrder);
}

export interface DisputeAsk { id: string; key: string; title: string; next: string; due: string }

/**
 * What the disputes ask of one board member, each with its day: the next step
 * of the ones they lead, an agreement waiting for their signature, a promise
 * they own, a missed promise or a check-in on an agreement they led, and for
 * the secretary a notice practice no meeting has picked up.
 */
export function disputeAsks(
  me: { id: string; roleKey?: string | null },
  src: {
    disputes: Dispute[]; parties: DisputeParty[]; events: DisputeEvent[]; terms: DisputeTerm[]; plans: PaymentPlan[];
    agreements: { id: string; disputeId: string; status: string; boardSigners: string[] }[];
    signatures: { agreementId: string; tenantUserId: string | null }[];
    invoices: Pick<UnitInvoice, 'id' | 'status' | 'paidAmount'>[];
  },
  today: string,
): DisputeAsk[] {
  const out: DisputeAsk[] = [];
  for (const d of src.disputes) {
    // A mediation between two owners is sealed and has its own steps.
    if (d.track === 'mediation') continue;
    const unit = d.unitNumber ? `Unit ${d.unitNumber}` : 'the unit';
    const leads = d.leadUserId === me.id;
    const out_ = src.agreements.find(a => a.disputeId === d.id && a.status === 'sent');
    if (d.status === 'open') {
      const due = stepDue(d, src.events);
      if (leads && due) out.push({ id: d.id, key: 'step', title: d.title, next: nextMove(d, src.parties, { agreementOut: !!out_ }).short, due });
      if (out_ && out_.boardSigners.includes(me.id) && !src.signatures.some(s => s.agreementId === out_.id && s.tenantUserId === me.id)) {
        out.push({ id: d.id, key: 'sign', title: d.title, next: `Sign the agreement with ${unit}`, due: today });
      }
      continue;
    }
    if (d.status !== 'resolved' || d.step !== 'closed') continue;
    const promises = promiseRows(d.id, src.terms, src.plans, src.invoices, today);
    for (const r of promises) {
      if (r.done) continue;
      if (r.term.ownerUserId === me.id && r.due) out.push({ id: d.id, key: `term-${r.term.id}`, title: d.title, next: `Promise due: ${r.term.body}`, due: r.due });
      if (me.roleKey === 'secretary' && r.term.termType === 'notice_practice' && r.term.data?.bring && !r.term.data.meeting_id) {
        out.push({ id: d.id, key: `agenda-${r.term.id}`, title: d.title, next: `Add to the next board meeting: Policy: ${r.term.body}`, due: today });
      }
    }
    if (leads && promises.some(r => r.missed)) out.push({ id: d.id, key: 'missed', title: d.title, next: `A promise was missed on the ${unit} agreement.`, due: today });
    if (leads && d.checkinOn && !d.checkin?.board) out.push({ id: d.id, key: 'checkin', title: d.title, next: `Ask if the ${unit} agreement is holding`, due: d.checkinOn });
  }
  return out;
}
