import type { Dispute, DisputeParty, DisputeStep, DisputeTerm, Temperature } from '@/types/disputes';

export interface GateResult {
  ok: boolean;
  /** A plain sentence for the screen when the answer is no; empty when it is yes. */
  reason: string;
}

const yes: GateResult = { ok: true, reason: '' };
const no = (reason: string): GateResult => ({ ok: false, reason });

/**
 * Whether a dispute may move to a step.
 *
 *   trade      every owner-side party has said "that's right", and things are calm or tense
 *   agreement  at least one agreed term
 *   closed     every agreed term accepted
 *
 * The earlier steps are always open: a conversation can go back to cooling
 * down or listening at any time.
 */
export function canEnterStep(
  dispute: Pick<Dispute, 'temperature'>,
  parties: Pick<DisputeParty, 'side' | 'confirmedAt' | 'displayName'>[],
  target: DisputeStep,
  terms: Pick<DisputeTerm, 'kind' | 'status'>[] = [],
): GateResult {
  if (target === 'trade') {
    const owners = parties.filter(p => p.side === 'owner');
    if (owners.length === 0) return no('Add the owner to this dispute before talking about terms.');
    const waiting = owners.filter(p => !p.confirmedAt);
    if (waiting.length > 0) {
      const names = waiting.map(p => p.displayName).filter(Boolean).join(' and ');
      return no(`${names || 'The owner'} has not yet said the summary is right. Get to "that's right" before talking about terms.`);
    }
    if (dispute.temperature !== 'calm' && dispute.temperature !== 'tense') {
      return no('Things are still too heated to trade. Cool down first, then come back to terms.');
    }
    return yes;
  }

  const agreed = terms.filter(t => t.kind === 'agreed');
  if (target === 'agreement') {
    return agreed.length > 0 ? yes : no('There is nothing agreed yet. Add at least one agreed term before writing the agreement.');
  }
  if (target === 'closed') {
    if (agreed.length === 0) return no('There is nothing agreed yet, so there is nothing to close on.');
    const open = agreed.filter(t => t.status === 'proposed').length;
    return open === 0 ? yes : no(open === 1
      ? 'One agreed term has not been accepted yet. Every term must be accepted before this closes.'
      : `${open} agreed terms have not been accepted yet. Every term must be accepted before this closes.`);
  }
  return yes;
}

/** Where a new dispute starts: heated and hostile ones cool down first; the rest go straight to listening. */
export function openingStep(temperature: Temperature): DisputeStep {
  return temperature === 'hostile' || temperature === 'heated' ? 'cool_down' : 'hear';
}
