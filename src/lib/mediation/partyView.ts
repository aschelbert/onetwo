// What one owner may see of a mediation, built from the mediator's room.
//
// On a live building the database builds this (mediation_view_for) and an
// owner's session never holds the room at all. This is the same rule for the
// demo building, which has no database: everything of the other owner's is
// left out here, by construction, before a screen is handed anything.

import type { Dispute } from '@/types/disputes';
import type { Checkin, Decision, DecisionLine, MediationIssue, MediationParty, PartyResponse, PartyView, Submission } from '@/types/mediation';

export interface RoomLike {
  parties: MediationParty[];
  issues: MediationIssue[];
  submissions: Submission[];
  decisions: Decision[];
  lines: DecisionLine[];
  responses: PartyResponse[];
  checkins?: Checkin[];
}

type DisputeLike = Pick<Dispute, 'id' | 'title' | 'step' | 'status' | 'closedAt' | 'submitBy' | 'decideBy' | 'checkinOn'>;

export function partyViewFrom(room: RoomLike, dispute: DisputeLike, partyId: string, mediatorName: string, today: string): PartyView | null {
  const me = room.parties.find(p => p.id === partyId);
  if (!me) return null;
  const other = room.parties.find(p => p.id !== partyId);
  const mine = room.submissions.find(s => s.partyId === partyId);
  const theirs = other ? room.submissions.find(s => s.partyId === other.id) : undefined;
  const everReleased = room.decisions.some(d => d.status !== 'draft');
  // Never a draft, never a superseded version.
  const dec = room.decisions.filter(d => d.status === 'released' || d.status === 'final').sort((a, b) => b.version - a.version)[0];
  const linesOf = (d?: Decision) => (d ? room.lines.filter(l => l.decisionId === d.id).sort((a, b) => a.sortOrder - b.sortOrder) : []);
  const before = dec ? linesOf(room.decisions.find(d => d.version === dec.version - 1)) : [];
  const myResp = dec ? room.responses.find(r => r.decisionId === dec.id && r.partyId === partyId) : undefined;
  const theirResp = dec && other ? room.responses.find(r => r.decisionId === dec.id && r.partyId === other.id) : undefined;
  const myCheckin = (room.checkins ?? []).find(c => c.partyId === partyId);

  return {
    dispute: {
      id: dispute.id, title: dispute.title, step: dispute.step, status: dispute.status, submitBy: dispute.submitBy ?? null,
      decideBy: dispute.decideBy ?? null, checkinOn: dispute.checkinOn ?? null, closedAt: dispute.closedAt ?? null,
    },
    mediatorName,
    partyId,
    yourUnit: me.unitNumber,
    otherUnit: other?.unitNumber ?? null,
    // The shared list, plus this owner's own added issue. Never the other's.
    issues: room.issues
      .filter(i => !i.addedByPartyId || i.addedByPartyId === partyId)
      .sort((a, b) => Number(!!a.addedByPartyId) - Number(!!b.addedByPartyId) || a.sortOrder - b.sortOrder)
      .map(i => ({ id: i.id, label: i.label, sortOrder: i.sortOrder, own: !!i.addedByPartyId })),
    submission: mine ? { rankings: mine.rankings, words: mine.words, goodOutcome: mine.goodOutcome, keepWordsPrivate: mine.keepWordsPrivate, submittedAt: mine.submittedAt } : null,
    canSubmit: dispute.status === 'open' && !everReleased,
    // A yes or no and a date. Nothing else.
    otherSubmitted: !!theirs?.submittedAt,
    otherSubmittedAt: theirs?.submittedAt ?? null,
    decision: dec ? {
      id: dec.id, version: dec.version, status: dec.status as 'released' | 'final', releasedAt: dec.releasedAt, reasonNote: dec.reasonNote,
      // basis is the mediator's working note and is left out.
      lines: linesOf(dec).map(l => ({
        id: l.id, body: l.body, asks: !l.asksPartyId ? 'both' as const : l.asksPartyId === partyId ? 'you' as const : 'them' as const, dueOn: l.dueOn,
        revised: dec.version > 1 && !before.some(p => p.sortOrder === l.sortOrder && p.body === l.body && p.asksPartyId === l.asksPartyId && p.dueOn === l.dueOn),
      })),
      commonGround: dec.shareCommonGround ? dec.commonGround : null,
      otherRankings: dec.shareRankings && theirs
        ? theirs.rankings.flatMap(r => { const i = room.issues.find(x => x.id === r.issueId); return i ? [{ issueId: i.id, label: i.label, rank: r.rank }] : []; }).sort((a, b) => a.rank - b.rank)
        : null,
      otherWords: dec.shareWords && theirs && !theirs.keepWordsPrivate ? theirs.words : null,
      yourResponse: myResp ? { response: myResp.response, lineId: myResp.lineId, reason: myResp.reason, createdAt: myResp.createdAt, keptAt: myResp.keptAt ?? null, keptNote: myResp.keptAt ? myResp.keptNote ?? '' : null } : null,
      // The neighbor's answer only after giving your own, and never the reason.
      otherResponse: myResp && theirResp ? { response: theirResp.response, createdAt: theirResp.createdAt } : null,
    } : null,
    checkin: {
      due: dispute.status === 'resolved' && !!dispute.checkinOn && dispute.checkinOn <= today && !myCheckin,
      answeredAt: myCheckin?.createdAt ?? null,
      holding: myCheckin?.holding ?? null,
    },
  };
}
