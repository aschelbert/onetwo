// Mediation between two owners (The Table).
//
// Two owners in a dispute where the board is not a party. Each submits alone,
// only the mediator reads both, and nothing crosses over until the mediator
// releases a decision. The mediator-side shapes below mirror the sealed
// tables; PartyView is the one shape an owner ever receives, and it comes
// from the database function mediation_party_view, never from a table.

import type { DisputeStatus, DisputeStep } from './disputes';

export interface MediationIssue {
  id: string;
  disputeId: string;
  label: string;
  /** Empty for the shared list both rank; a party id for the one issue that party added. */
  addedByPartyId: string | null;
  sortOrder: number;
}

/** 1 matters most. */
export interface Ranking {
  issueId: string;
  rank: number;
}

/** One of the two owners: the part of a dispute_parties row a mediation uses. Position, interests and summary stay empty. */
export interface MediationParty {
  id: string;
  tenantUserId: string | null;
  unitNumber: string | null;
  displayName: string;
}

export interface Submission {
  id: string;
  disputeId: string;
  partyId: string;
  rankings: Ranking[];
  /** What happened, in their words. */
  words: string;
  goodOutcome: string;
  /** Ticked by default. Their words are shared only when this is off and the mediator turns sharing on. */
  keepWordsPrivate: boolean;
  submittedAt: string | null;
  /** tenant_users.id of the mediator, when they entered these answers for the owner. */
  enteredBy?: string | null;
}

export type DecisionStatus = 'draft' | 'released' | 'superseded' | 'final';

export interface Decision {
  id: string;
  disputeId: string;
  version: number;
  status: DecisionStatus;
  /** Shown to both parties on release. */
  reasonNote: string;
  commonGround: string[];
  shareCommonGround: boolean;
  shareRankings: boolean;
  shareWords: boolean;
  releasedAt: string | null;
  createdBy: string | null;
}

export interface DecisionLine {
  id: string;
  decisionId: string;
  disputeId: string;
  body: string;
  /** Empty means it asks something of both. */
  asksPartyId: string | null;
  dueOn: string | null;
  /** The mediator's working note, e.g. "From 3B's first, 4B's fourth". Never shown to a party. */
  basis: string;
  issueId: string | null;
  sortOrder: number;
}

export type ResponseKind = 'accept' | 'reconsider';

export interface PartyResponse {
  id: string;
  decisionId: string;
  partyId: string;
  response: ResponseKind;
  /** The one line to reconsider. Set when response is 'reconsider'. */
  lineId: string | null;
  reason: string;
  createdAt: string;
  /** Set when the mediator answered a reconsider with "kept as written". That is their final word on it. */
  keptAt?: string | null;
  /** The mediator's note to that owner. Sealed with the response. */
  keptNote?: string;
}

export type GapKind = 'easy_trade' | 'needs_call' | 'low_for_both' | 'close';

export interface GapRow {
  issueId: string;
  label: string;
  rankA: number;
  rankB: number;
  kind: GapKind;
  /** On an easy trade: the party it matters less to. */
  giver?: 'a' | 'b';
}

// ── What an owner receives ──────────────────────────────────────────────────

export interface PartyViewLine {
  id: string;
  body: string;
  /** From the reader's side. */
  asks: 'you' | 'them' | 'both';
  dueOn: string | null;
  /** On a revision: this is the line that changed. */
  revised?: boolean;
}

export interface PartyViewDecision {
  id: string;
  version: number;
  status: 'released' | 'final';
  releasedAt: string | null;
  reasonNote: string;
  lines: PartyViewLine[];
  /** Absent unless the mediator shares it. */
  commonGround: string[] | null;
  /** Absent unless the mediator shares rankings. */
  otherRankings: { issueId: string; label: string; rank: number }[] | null;
  /** Absent unless the mediator shares words and the other party did not keep theirs private. */
  otherWords: string | null;
  yourResponse: { response: ResponseKind; lineId: string | null; reason: string; createdAt: string; keptAt?: string | null; keptNote?: string | null } | null;
  /** Absent until the reader has answered. Never carries the other side's reason. */
  otherResponse: { response: ResponseKind; createdAt: string } | null;
}

/** The shape mediation_party_view returns, in the app's casing. */
export interface PartyView {
  dispute: {
    id: string;
    title: string;
    step: DisputeStep;
    status: DisputeStatus;
    submitBy: string | null;
    decideBy: string | null;
    checkinOn: string | null;
    closedAt?: string | null;
  };
  /** The one other person who can read what this party wrote. */
  mediatorName: string;
  partyId: string;
  /** The reader's own unit. */
  yourUnit?: string | null;
  otherUnit: string | null;
  /** The shared list, then this party's own added issue if they added one. */
  issues: { id: string; label: string; sortOrder: number; own: boolean }[];
  submission: {
    rankings: Ranking[];
    words: string;
    goodOutcome: string;
    keepWordsPrivate: boolean;
    submittedAt: string | null;
  } | null;
  /** Until the first decision is released. */
  canSubmit: boolean;
  /** A yes or no and a date. Nothing else about the other side's submission. */
  otherSubmitted: boolean;
  otherSubmittedAt: string | null;
  decision: PartyViewDecision | null;
  /** A month after it closed as resolved. Only the reader's own answer. */
  checkin?: { due: boolean; answeredAt: string | null; holding: boolean | null };
}

/** An owner's answer, a month on, to whether it is holding. The mediator alone reads these. */
export interface Checkin {
  partyId: string;
  holding: boolean;
  note: string;
  createdAt: string;
}

/** What a board member who is not the mediator may know. */
export interface BoardStatus {
  disputeId: string;
  units: string[];
  step: string;
  status: string;
}

/** A ranking as mediation_submit takes it: 'own' stands for the issue this party is adding. */
export interface SubmitRanking {
  issueId: string | 'own';
  rank: number;
}
