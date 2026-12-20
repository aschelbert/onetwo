/**
 * Building the agreement from what can move (pure): one draft per "Room to
 * move" term the lead decides to use, and why a review is held back.
 */
import type { DisputeTerm, DisputeTermType } from '@/types/disputes';
import type { AgreedDraft } from '@/store/useDisputesStore';
import { feeSentence, planSentence } from './agreement';
import type { LeadMember } from './leads';

export type TradeKind = Exclude<DisputeTermType, 'held'>;
export const TRADE_KINDS: { id: TradeKind; label: string }[] = [
  { id: 'other', label: 'Other' }, { id: 'payment_plan', label: 'Payment plan' }, { id: 'fee_waiver', label: 'Fee waiver' },
  { id: 'document_share', label: 'Share a document' }, { id: 'cure_date', label: 'A cure date' }, { id: 'notice_practice', label: 'Notice practice' },
];

export interface TermDraft {
  /** The "Room to move" term this is built from. */
  from: string;
  body: string;
  /** 'owner', a board member's id, or '' when nobody is picked yet. */
  who: string;
  /** A date, 'signing', or '' when not picked yet. */
  when: string;
  type: TradeKind;
  total: string; months: number; firstDue: string; invoiceId: string;
  feeIndex: number | null; feeAmount: number;
  bring: boolean;
}

export const newDraft = (from: Pick<DisputeTerm, 'id' | 'body'>, o: { total?: number; invoiceId?: string } = {}): TermDraft => ({
  from: from.id, body: from.body, who: '', when: '', type: 'other', total: o.total ? String(o.total) : '', months: 3, firstDue: '', invoiceId: o.invoiceId ?? '',
  feeIndex: null, feeAmount: 0, bring: true,
});

/** The promise as it will read. A payment plan and a fee waiver write their own sentence. */
export function draftSentence(d: TermDraft, unit: string): string {
  if (d.type === 'payment_plan') return Number(d.total) > 0 && d.firstDue ? planSentence(unit, Number(d.total), d.months, d.firstDue) : '';
  if (d.type === 'fee_waiver') return d.feeIndex !== null ? feeSentence(d.feeAmount) : '';
  return d.body.trim();
}

/** When the promise falls due, as the draft has it. */
export function draftWhen(d: TermDraft): string {
  if (d.type === 'payment_plan') return d.firstDue;
  if (d.type === 'notice_practice' && d.bring) return 'meeting';
  return d.when;
}

/** Cutting the amount for one unit is a vote, not a trade. Same pattern as the terms card. */
const REDUCES_AMOUNT = /\b(half|split|reduce|knock off|waive half)\b/i;
export const NEEDS_ONE = 'Use at least one traded term.';
export const NEEDS_WHO_WHEN = 'Each traded term needs who and by when.';
export const NEEDS_VOTE = 'That needs a board vote, not a trade.';

/** Why the agreement cannot be reviewed yet, or null when it can. */
export function reviewBlock(drafts: TermDraft[], unit: string): string | null {
  if (drafts.length === 0) return NEEDS_ONE;
  if (drafts.some(d => REDUCES_AMOUNT.test(draftSentence(d, unit)))) return NEEDS_VOTE;
  if (drafts.some(d => !draftSentence(d, unit) || !d.who || !draftWhen(d))) return NEEDS_WHO_WHEN;
  return null;
}

export function toAgreed(d: TermDraft, unit: string, roster: Pick<LeadMember, 'id' | 'name' | 'title'>[]): AgreedDraft {
  const member = roster.find(m => m.id === d.who);
  const when = draftWhen(d);
  const dated = /^\d{4}-\d{2}-\d{2}$/.test(when);
  return {
    body: draftSentence(d, unit), termType: d.type,
    ownerSide: d.who === 'owner' ? 'owner' : 'board', ownerUserId: member?.id ?? null, ownerRole: member ? member.title || member.name : null,
    dueOn: dated && d.type !== 'payment_plan' ? when : null,
    data: {
      from: d.from, when: when === 'signing' ? 'signing' : when === 'meeting' ? 'meeting' : 'date',
      ...(d.type === 'payment_plan' ? { total: Number(d.total), months: d.months, first_due: d.firstDue, invoice_id: d.invoiceId || null } : {}),
      ...(d.type === 'fee_waiver' && d.feeIndex !== null ? { unit, fee_index: d.feeIndex, amount: d.feeAmount } : {}),
      ...(d.type === 'notice_practice' ? { bring: d.bring } : {}),
    },
  };
}

/** A draft from a term agreed earlier, so coming back to the form shows what was built. */
export function fromAgreed(t: DisputeTerm): TermDraft | null {
  if (t.kind !== 'agreed' || t.termType === 'held' || !t.data?.from) return null;
  const type = (t.termType ?? 'other') as TradeKind;
  return {
    from: t.data.from, body: t.body, who: t.ownerSide === 'owner' ? 'owner' : t.ownerUserId ?? '',
    when: t.data.when === 'signing' ? 'signing' : t.dueOn ?? '', type,
    total: t.data.total ? String(t.data.total) : '', months: t.data.months ?? 3, firstDue: t.data.first_due ?? '', invoiceId: t.data.invoice_id ?? '',
    feeIndex: t.data.fee_index ?? null, feeAmount: t.data.amount ?? 0, bring: t.data.bring ?? true,
  };
}
