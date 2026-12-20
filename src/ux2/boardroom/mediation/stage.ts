/**
 * Where a mediation stands and what the mediator does next (pure).
 *
 * The stage is read from the dispute row alone, so the rest of the board can
 * be shown it without anything an owner wrote. `nextFor` is for the mediator
 * only: it also reads who has answered.
 */
import type { Dispute } from '@/types/disputes';
import type { Decision, MediationParty, PartyResponse, Submission } from '@/types/mediation';
import { responseState } from '@/lib/mediation/responses';
import { submissionWindow } from '@/lib/mediation/deadlines';
import { daysBetween } from '../../runbook/model';
import { dayLabel } from '../../home/calendar';

export type MediationStage = 'inviting' | 'submitting' | 'deciding' | 'released' | 'closed';

type StageSource = Pick<Dispute, 'status' | 'step' | 'invitedAt'>;

export function stageOf(d: StageSource): MediationStage {
  if (d.status !== 'open' || d.step === 'closed') return 'closed';
  if (d.step === 'agreement') return 'released';
  if (d.step === 'trade') return 'deciding';
  return d.invitedAt ? 'submitting' : 'inviting';
}

/** The stage as the mediator's own chip words it. */
export const STAGE_LABEL: Record<MediationStage, string> = {
  inviting: 'Inviting', submitting: 'Waiting for both', deciding: 'Your decision', released: 'Released', closed: 'Closed',
};
/** The stage as everyone else on the board sees it. */
export const STAGE_FOR_BOARD: Record<MediationStage, string> = {
  inviting: 'Inviting', submitting: 'Waiting for both owners', deciding: 'With the mediator', released: 'Decision released', closed: 'Closed',
};
/** The one generic phrase a row may show. Never who has answered, never anything they wrote. */
export const STAGE_NEXT: Record<MediationStage, string> = {
  inviting: 'Invitations going out', submitting: 'Waiting for both owners', deciding: 'Mediator deciding', released: 'Waiting for answers', closed: 'Nothing',
};

/** How a closed mediation reads to the board. */
export function closedLabel(status: Dispute['status']): string {
  return status === 'resolved' ? 'Resolved by mediation' : 'Mediation ended';
}

/** The date a row or the calendar shows for the stage: answers are due, then the decision. */
export function stageDue(d: StageSource & Pick<Dispute, 'submitBy' | 'decideBy'>): string | null {
  const stage = stageOf(d);
  if (stage === 'inviting' || stage === 'submitting') return d.submitBy ?? null;
  if (stage === 'deciding') return d.decideBy ?? null;
  return null;
}

/** The mediator's own dated step, for their calendar. Read from the dispute row only. */
export function mediatorDeadline(d: StageSource & Pick<Dispute, 'submitBy' | 'decideBy' | 'openedAt'>): { next: string; due: string } | null {
  const stage = stageOf(d);
  if (stage === 'inviting') return { next: 'Send both invitations', due: d.openedAt.slice(0, 10) };
  if (stage === 'submitting' && d.submitBy) return { next: 'Both owners\' answers are due', due: d.submitBy };
  if (stage === 'deciding' && d.decideBy) return { next: 'Write the decision', due: d.decideBy };
  return null;
}

export type NextKind =
  | 'send_invites' | 'waiting_none' | 'waiting_one' | 'overdue' | 'decide'
  | 'answers_none' | 'answers_one' | 'reconsider' | 'stuck' | 'ready_to_close' | 'closed';

export interface MediationNext {
  kind: NextKind;
  stage: MediationStage;
  sentence: string;
  /** Parties still to submit, or still to answer the decision. */
  waitingOn: MediationParty[];
  /** The party who has done their part, when exactly one has. */
  done?: MediationParty;
}

const first = (name: string) => name.trim().split(/\s+/)[0] || name;
export const partyFirstName = (p: Pick<MediationParty, 'displayName' | 'unitNumber'>) => (p.displayName ? first(p.displayName) : `Unit ${p.unitNumber ?? ''}`.trim());

/**
 * What the mediator does next. `decision` is the one the owners have now, or
 * the draft being written; pass the newest.
 */
export function nextFor(
  dispute: StageSource & Pick<Dispute, 'submitBy'>,
  parties: MediationParty[],
  submissions: Pick<Submission, 'partyId' | 'submittedAt'>[],
  decision: Decision | null | undefined,
  responses: PartyResponse[],
  today: string,
): MediationNext {
  const stage = stageOf(dispute);
  const base = { stage, waitingOn: [] as MediationParty[] };
  if (stage === 'closed') return { ...base, kind: 'closed', sentence: 'This mediation is closed.' };

  if (stage === 'inviting' || stage === 'submitting') {
    const inIds = new Set(submissions.filter(s => s.submittedAt).map(s => s.partyId));
    const waitingOn = parties.filter(p => !inIds.has(p.id));
    const done = parties.find(p => inIds.has(p.id));
    // An answer that is already in means the invitation arrived, whatever the button says.
    if (stage === 'inviting' && inIds.size === 0) return { ...base, waitingOn, kind: 'send_invites', sentence: 'Send both invitations.' };
    const due = dispute.submitBy ? `, due ${dayLabel(dispute.submitBy)}` : '';
    if (submissionWindow({ submitBy: dispute.submitBy ?? null, today, submitted: inIds.size, parties: parties.length }) === 'overdue') {
      const late = dispute.submitBy ? Math.abs(daysBetween(today, dispute.submitBy)) : 0;
      const who = waitingOn.length === 1 ? `${partyFirstName(waitingOn[0])} has not answered` : 'Neither has answered';
      return { ...base, waitingOn, done, kind: 'overdue', sentence: `${who}, and the date passed ${late === 1 ? 'a day' : `${late} days`} ago. Give more time, or close without a decision.` };
    }
    if (inIds.size === 0) return { ...base, waitingOn, kind: 'waiting_none', sentence: `Waiting for both.${dispute.submitBy ? ` Due ${dayLabel(dispute.submitBy)}.` : ''}` };
    return { ...base, waitingOn, done, kind: 'waiting_one', sentence: `${partyFirstName(done!)} has answered. Waiting for ${partyFirstName(waitingOn[0] ?? done!)}${due}.` };
  }

  if (stage === 'deciding' || !decision || decision.status === 'draft') {
    return { ...base, kind: 'decide', sentence: 'Both have answered. Write the decision.' };
  }

  const rs = responseState(decision, responses, parties);
  const waitingOn = parties.filter(p => rs.waitingOn.includes(p.id));
  if (rs.state === 'revise') {
    const asker = parties.find(p => p.id === rs.reconsider[0].partyId);
    return { ...base, waitingOn, kind: 'reconsider', sentence: `${asker ? partyFirstName(asker) : 'One of them'} asked you to reconsider a line.` };
  }
  if (rs.state === 'ready_to_close') return { ...base, kind: 'ready_to_close', sentence: 'Both accepted. Close and file.' };
  if (rs.state === 'waiting_both') return { ...base, waitingOn, kind: 'answers_none', sentence: 'Waiting for both.' };
  if (waitingOn.length === 0) return { ...base, kind: 'stuck', sentence: 'Neither accepted it as written. Revise a line, or close without a decision.' };
  return { ...base, waitingOn, kind: 'answers_one', sentence: `Waiting for ${partyFirstName(waitingOn[0])}.` };
}
