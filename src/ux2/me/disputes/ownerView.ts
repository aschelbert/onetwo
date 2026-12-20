/**
 * What an owner may see of their concern (pure). The database builds the same
 * thing in owner_dispute; this builds it for the demo building, and for the
 * board's "What the owner sees" line. Never the temperature, the step, what is
 * unknown, the timeline, the board's side or what matters underneath.
 */
import type {
  AgreementLine, CheckinAnswer, Dispute, DisputeAgreement, DisputeParty, DisputeSignature, DisputeTerm, PaymentPlan,
} from '@/types/disputes';
import type { UnitInvoice } from '@/types/financial';
import { addDays } from '../../runbook/model';
import { signatureState } from '../../boardroom/disputes/agreement';
import { checkinDue } from '../../boardroom/disputes/checkin';
import { firstName, whatOf } from '../../boardroom/disputes/defaults';
import { planProgress } from '../../boardroom/disputes/feePause';

export type WaitingOn = 'confirm' | 'sign' | 'checkin' | null;

export interface OwnerTerm { id: string; body: string; dueOn: string | null; doneAt: string | null; canMarkDone: boolean; plan: { months: number; paid: number | null } | null }

export interface OwnerConcern {
  id: string;
  what: string;
  unit: string;
  firstName: string;
  open: boolean;
  feesPaused: boolean;
  waitingOnYou: WaitingOn;
  nextPlain: string;
  nextDate: string | null;
  summary: { lines: string[]; leadFirst: string; leadTitle: string } | null;
  confirmedAt: string | null;
  correctionText: string | null;
  agreement: {
    id: string; body: AgreementLine[]; bodyHash: string; version: number; status: 'sent' | 'signed';
    mySignature: { typedName: string; signedAt: string } | null; boardSigned: number; boardRequired: number;
  } | null;
  terms: OwnerTerm[];
  checkin: { question: string; mine: CheckinAnswer | null } | null;
}

export interface OwnerSources {
  disputes: Dispute[]; parties: DisputeParty[]; terms: DisputeTerm[]; agreements: DisputeAgreement[]; signatures: DisputeSignature[]; plans: PaymentPlan[];
  invoices: Pick<UnitInvoice, 'id' | 'status' | 'paidAmount'>[];
  /** The lead, as the owner is told: a first name and a title. */
  leadOf: (d: Dispute) => { name: string; title: string } | undefined;
  today: string;
}

const key = (u?: string | null) => (u ?? '').trim().toLowerCase();
const OWNER_DOES: DisputeTerm['termType'][] = ['document_share', 'cure_date', 'other'];

export function ownerConcernOf(d: Dispute, p: DisputeParty, src: OwnerSources): OwnerConcern {
  const what = whatOf(d.title);
  const lead = src.leadOf(d);
  const leadFirst = lead ? firstName(lead.name) : 'The board';
  const a = src.agreements.filter(x => x.disputeId === d.id && (x.status === 'sent' || x.status === 'signed')).sort((x, y) => y.version - x.version)[0];
  const sig = a ? signatureState(a, src.signatures) : undefined;
  const mine = d.checkin?.owner ?? null;
  const due = !!a && a.status === 'signed' && checkinDue(d, src.today);
  const open = d.status === 'open';

  let waitingOnYou: WaitingOn = null;
  let nextPlain: string;
  let nextDate: string | null = null;
  if (open && a?.status === 'sent' && !sig?.owner) { waitingOnYou = 'sign'; nextPlain = 'What we agreed is ready for you to read and sign.'; }
  else if (open && a?.status === 'sent') nextPlain = `You have signed. ${sig?.board.length ?? 0} of ${a.boardSignaturesRequired} board members have signed.`;
  else if (open && p.summarySentAt && !p.confirmedAt) { waitingOnYou = 'confirm'; nextPlain = `${leadFirst} wrote down what they heard from you. Please check it.`; nextDate = addDays(p.summarySentAt.slice(0, 10), 2); }
  else if (open && !p.confirmedAt && p.correctionText) nextPlain = `Thank you. ${leadFirst} is fixing the summary and will send it again.`;
  else if (open && p.confirmedAt) nextPlain = 'You confirmed what the board heard. The board is working on what it can offer.';
  else if (open || d.status === 'paused') nextPlain = `The board is reviewing your concern about ${what}.`;
  else if (due && !mine) { waitingOnYou = 'checkin'; nextPlain = `It has been a month since we agreed on ${what}. Is it holding?`; nextDate = d.checkinOn ?? null; }
  else if (d.status === 'resolved' && a?.status === 'signed') nextPlain = 'We agreed on this. Your copy is under Documents for this unit.';
  else nextPlain = 'This is closed.';

  const plan = src.plans.filter(x => x.disputeId === d.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
  const terms: OwnerTerm[] = a?.status !== 'signed' ? [] : src.terms
    .filter(t => t.disputeId === d.id && t.kind === 'agreed' && t.ownerSide === 'owner' && t.termType !== 'held')
    .sort((x, y) => (x.dueOn ?? '').localeCompare(y.dueOn ?? '') || x.sortOrder - y.sortOrder)
    .map(t => ({
      id: t.id, body: t.body, dueOn: t.dueOn, doneAt: t.doneAt ?? null, canMarkDone: !t.doneAt && OWNER_DOES.includes(t.termType ?? 'other'),
      plan: t.termType === 'payment_plan' && plan ? { months: plan.months, paid: planProgress(plan, src.invoices)?.paid ?? null } : null,
    }));

  return {
    id: d.id, what, unit: p.unitNumber ?? d.unitNumber ?? '', firstName: firstName(p.displayName), open: open || d.status === 'paused',
    feesPaused: open && d.feesPaused, waitingOnYou, nextPlain, nextDate,
    summary: p.summarySentAt ? { lines: (p.summaryText ?? '').split('\n').filter(Boolean), leadFirst, leadTitle: lead?.title ?? '' } : null,
    confirmedAt: p.confirmedAt, correctionText: p.correctionText,
    agreement: a ? {
      id: a.id, body: a.body, bodyHash: a.bodyHash, version: a.version, status: a.status as 'sent' | 'signed',
      mySignature: sig?.owner ? { typedName: sig.owner.typedName, signedAt: sig.owner.signedAt } : null, boardSigned: sig?.board.length ?? 0, boardRequired: a.boardSignaturesRequired,
    } : null,
    terms,
    checkin: due ? { question: `It has been a month since we agreed on ${what}. Is it holding?`, mine } : null,
  };
}

const NINETY_DAYS = 90;

/** The concerns for these units: open ones, and those closed in the last 90 days. Never one opened by mistake. */
export function ownerConcerns(units: string[], src: OwnerSources): OwnerConcern[] {
  const mine = new Set(units.map(key).filter(Boolean));
  const cutoff = addDays(src.today, -NINETY_DAYS);
  return src.disputes
    .filter(d => d.track === 'board_party' && d.status !== 'withdrawn' && (d.status === 'open' || d.status === 'paused' || (d.closedAt ?? '').slice(0, 10) >= cutoff))
    .flatMap(d => {
      const p = src.parties.find(x => x.disputeId === d.id && x.side === 'owner' && mine.has(key(x.unitNumber)));
      return p ? [ownerConcernOf(d, p, src)] : [];
    });
}

type Json = Record<string, unknown>;
const s = (v: unknown) => (typeof v === 'string' ? v : null);

/** What owner_dispute returns, as the screens read it. */
export function concernFromRpc(j: Json): OwnerConcern {
  const sum = j.summary as Json | null;
  const a = j.agreement as Json | null;
  const sig = a?.my_signature as Json | null | undefined;
  const c = j.checkin as Json | null;
  return {
    id: String(j.id), what: s(j.what) ?? '', unit: s(j.unit) ?? '', firstName: s(j.first_name) ?? '', open: !!j.open, feesPaused: !!j.fees_paused,
    waitingOnYou: (s(j.waiting_on_you) as WaitingOn) ?? null, nextPlain: s(j.next_plain) ?? '', nextDate: s(j.next_date),
    summary: sum ? { lines: (Array.isArray(sum.lines) ? sum.lines as string[] : []).filter(Boolean), leadFirst: s(sum.lead_first) ?? 'The board', leadTitle: s(sum.lead_title) ?? '' } : null,
    confirmedAt: s(j.confirmed_at), correctionText: s(j.correction_text),
    agreement: a ? {
      id: String(a.id), body: Array.isArray(a.body) ? a.body as AgreementLine[] : [], bodyHash: s(a.body_hash) ?? '', version: Number(a.version) || 1,
      status: a.status === 'signed' ? 'signed' : 'sent', mySignature: sig ? { typedName: s(sig.typed_name) ?? '', signedAt: s(sig.signed_at) ?? '' } : null,
      boardSigned: Number(a.board_signed) || 0, boardRequired: Number(a.board_required) || 2,
    } : null,
    terms: (Array.isArray(j.terms) ? j.terms as Json[] : []).map(t => {
      const plan = t.plan as Json | null;
      return { id: String(t.id), body: s(t.body) ?? '', dueOn: s(t.due_on), doneAt: s(t.done_at), canMarkDone: !!t.can_mark_done, plan: plan ? { months: Number(plan.months) || 1, paid: plan.paid === null || plan.paid === undefined ? null : Number(plan.paid) } : null };
    }),
    checkin: c ? { question: s(c.question) ?? '', mine: (c.mine as CheckinAnswer | null) ?? null } : null,
  };
}
