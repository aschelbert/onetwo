// Where a released decision stands with the two owners, and how a revision
// is made. Each owner answers the mediator, never the other owner.

import type { Decision, DecisionLine, MediationParty, PartyResponse } from '@/types/mediation';
import { hasOpenPrompt } from './draftDecision';

export type ResponseStateKind = 'waiting_both' | 'waiting_one' | 'ready_to_close' | 'revise';

export interface ResponseState {
  state: ResponseStateKind;
  /** Parties who have not answered this version. */
  waitingOn: string[];
  /** On 'revise': who asked for which line to be reconsidered, and why. */
  reconsider: { partyId: string; lineId: string | null; reason: string }[];
  /**
   * After two revisions without agreement: time to suggest an outside
   * mediator, then a hearing, per the dispute room's "If talks stall" ladder.
   */
  suggestEscalation: boolean;
}

/** A version past the second revision that still is not accepted. */
const REVISIONS_BEFORE_ESCALATION = 2;

/**
 * Only answers to this version count; a revision asks both again.
 * Any open reconsider means revise, even while the other owner has yet to answer.
 * Closing needs every owner settled (accepted, or kept as written) and at least one accept.
 */
export function responseState(decision: Decision, responses: PartyResponse[], parties: MediationParty[]): ResponseState {
  const mine = responses.filter(r => r.decisionId === decision.id);
  const answered = new Set(mine.map(r => r.partyId));
  const waitingOn = parties.filter(p => !answered.has(p.id)).map(p => p.id);
  // A request the mediator answered with "kept as written" is settled: that was their final word.
  const reconsider = mine
    .filter(r => r.response === 'reconsider' && !r.keptAt)
    .map(r => ({ partyId: r.partyId, lineId: r.lineId, reason: r.reason }));

  let state: ResponseStateKind;
  if (reconsider.length > 0) state = 'revise';
  else if (waitingOn.length === 0 && parties.length > 0 && mine.some(r => r.response === 'accept')) state = 'ready_to_close';
  else if (answered.size === 0) state = 'waiting_both';
  else state = 'waiting_one';

  return {
    state,
    waitingOn,
    reconsider,
    suggestEscalation: decision.version > REVISIONS_BEFORE_ESCALATION && state !== 'ready_to_close',
  };
}

export type LineEdit = Pick<DecisionLine, 'id'> & Partial<Pick<DecisionLine, 'body' | 'asksPartyId' | 'dueOn' | 'basis'>>;

export interface NextVersion {
  /** The version the owners had, now superseded. */
  superseded: Decision;
  /** Version n+1, released. Both owners answer again. */
  decision: Decision;
  /** Its lines: the old ones carried over with new ids, the edited one changed. */
  lines: DecisionLine[];
}

/**
 * A revision after one owner asked for a line to be reconsidered. The whole
 * decision is issued again as version n+1 with that one line edited, and the
 * old version is superseded. Answers do not carry over.
 */
export function nextVersion(
  decision: Decision,
  lines: DecisionLine[],
  editedLine: LineEdit,
  opts: { now?: Date; newId?: () => string } = {},
): NextVersion {
  if (decision.status !== 'released') throw new Error('Only the decision the owners have now can be revised.');
  const target = lines.find(l => l.id === editedLine.id && l.decisionId === decision.id);
  if (!target) throw new Error('That line is not part of this decision.');
  const body = editedLine.body ?? target.body;
  if (!body.trim() || hasOpenPrompt(body)) throw new Error('Finish the line before releasing the revision.');

  const newId = opts.newId ?? (() => crypto.randomUUID());
  const id = newId();
  const { id: _editedId, ...changes } = editedLine;
  return {
    superseded: { ...decision, status: 'superseded' },
    decision: {
      ...decision,
      id,
      version: decision.version + 1,
      status: 'released',
      releasedAt: (opts.now ?? new Date()).toISOString(),
    },
    lines: lines
      .filter(l => l.decisionId === decision.id)
      .slice()
      .sort((x, y) => x.sortOrder - y.sortOrder)
      .map(l => ({ ...l, ...(l.id === target.id ? changes : {}), id: newId(), decisionId: id })),
  };
}
