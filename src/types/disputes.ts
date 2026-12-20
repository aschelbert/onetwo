// Disputes (Common Ground): a calmer track beside a case, never a case type.
// The values below mirror the CHECK constraints in
// supabase/migrations/20261219120000_disputes.sql.

export type Temperature = 'calm' | 'tense' | 'heated' | 'hostile';
export type DisputeStep = 'cool_down' | 'hear' | 'confirm' | 'trade' | 'agreement' | 'closed';
export type DisputeTrack = 'board_party' | 'mediation';
export type DisputeOrigin = 'meeting' | 'call' | 'one_on_one' | 'email' | 'hallway' | 'case_step' | 'other';
export type DisputeStatus = 'open' | 'paused' | 'resolved' | 'escalated' | 'withdrawn';
export type DisputeSide = 'owner' | 'board' | 'other';
export type Channel = 'call' | 'in_person' | 'meeting' | 'email';

export const TEMPERATURES: Temperature[] = ['calm', 'tense', 'heated', 'hostile'];
export const DISPUTE_STEPS: DisputeStep[] = ['cool_down', 'hear', 'confirm', 'trade', 'agreement', 'closed'];

/** Something the board does not know yet, and who to ask. */
export interface DisputeUnknown {
  question: string;
  askWhom: string;
  answeredAt: string | null;
  answer: string;
}

export interface Dispute {
  id: string;
  caseId: string | null;
  title: string;
  track: DisputeTrack;
  origin: DisputeOrigin;
  /** The call, agenda item or case step it came out of. */
  originRef: string | null;
  /** A key from DISPUTE_TYPES, or 'any'. */
  disputeType: string;
  unitNumber: string | null;
  temperature: Temperature;
  step: DisputeStep;
  status: DisputeStatus;
  /** tenant_users.id of the board member leading the conversation. */
  leadUserId: string | null;
  leadRole: string | null;
  openedBy: string | null;
  feesPaused: boolean;
  legalRef: string | null;
  unknowns: DisputeUnknown[];
  groundRules: string[];
  openedAt: string;
  closedAt: string | null;
  // A mediation between two owners only (track 'mediation'):
  /** Both owners answer by this date. */
  submitBy?: string | null;
  /** The mediator's decision is expected by this date. */
  decideBy?: string | null;
  /** When the mediator said both invitations went out. */
  invitedAt?: string | null;
  /** Thirty days after it closes as resolved. */
  checkinOn?: string | null;
}

export interface DisputeParty {
  id: string;
  disputeId: string;
  side: DisputeSide;
  tenantUserId: string | null;
  unitNumber: string | null;
  displayName: string;
  /** In their own words. */
  positionText: string;
  /** What matters underneath. */
  interests: string[];
  /** What the board says it heard. */
  summaryText: string | null;
  summarySentAt: string | null;
  /** "That's right." */
  confirmedAt: string | null;
  /** "Not quite", in their words. */
  correctionText: string | null;
}

export type DisputeTermKind = 'fixed' | 'flexible' | 'agreed';
export type DisputeTermStatus = 'proposed' | 'accepted' | 'done' | 'missed';

export interface DisputeTerm {
  id: string;
  disputeId: string;
  kind: DisputeTermKind;
  body: string;
  ownerSide: DisputeSide | null;
  ownerUserId: string | null;
  ownerRole: string | null;
  dueOn: string | null;
  status: DisputeTermStatus;
  sortOrder: number;
}

export type DisputeEventKind =
  | 'flagged' | 'temperature' | 'step' | 'note' | 'talk' | 'summary_sent' | 'confirmed' | 'not_quite'
  | 'agreement_sent' | 'signed' | 'reopened' | 'closed' | 'lead_changed' | 'play_used';

export interface DisputeEvent {
  id: string;
  disputeId: string;
  kind: DisputeEventKind;
  body: string;
  tempBefore: Temperature | null;
  tempAfter: Temperature | null;
  playId: string | null;
  moment: string | null;
  createdBy: string | null;
  createdAt: string;
}

// ── Coach ───────────────────────────────────────────────────────────────────

export type Technique =
  | 'label' | 'mirror' | 'calibrated_question' | 'accusation_audit' | 'no_oriented_question'
  | 'summary' | 'reframe' | 'pause' | 'boundary';
export type PlayStatus = 'draft' | 'active' | 'retired';

/** One entry in the "what to say next" library. 'any' means the play fits every value. */
export interface CoachPlay {
  id: string;
  /** null for the shared library; a building's id for a play its board wrote. */
  tenantId: string | null;
  moment: string;
  temperature: Temperature | 'any';
  disputeType: string;
  step: Exclude<DisputeStep, 'closed'> | 'any';
  channel: Channel | 'any';
  technique: Technique;
  say: string;
  thenDo: string;
  avoid: string;
  status: PlayStatus;
  shownCount: number;
  cooledCount: number;
}

/** The taps: what is happening in the conversation right now. */
export const MOMENTS = [
  'open_talk', 'first_contact', 'raised_voice', 'personal_attack', 'threat_to_sue', 'threat_to_stop_paying',
  'threat_of_harm', 'same_point_again', 'gone_quiet', 'stuck_on_amount', 'singled_out', 'blames_past_board',
  'demands_answer_now', 'upset_or_crying', 'interrupting', 'old_grievance', 'hung_up_or_walked_out',
  'third_party_joins', 'you_are_heated', 'deliver_firm_no', 'get_to_thats_right', 'propose_trade',
  'test_agreement', 'close_talk', 'crowd_piles_on', 'board_vs_board', 'written_hostile',
] as const;
export type Moment = (typeof MOMENTS)[number];

/**
 * Safety, not negotiation. Plays for this moment end the conversation and
 * point to 911; the screen must never frame them as "what to say next".
 */
export const SAFETY_MOMENT: Moment = 'threat_of_harm';

/** The dispute types the play library is written for. */
export const DISPUTE_TYPES = [
  'delinquent_accounts', 'covenant_violations', 'neighbor_conflicts', 'damage_responsibility', 'special_assessment',
  'pet_animal', 'architectural_review', 'common_area_repairs', 'records_request', 'move_in_out', 'amenities',
  'governing_docs', 'fine_hearing', 'conflict_of_interest', 'security', 'insurance_claims', 'vendor_issue', 'any',
] as const;
export type DisputeType = (typeof DISPUTE_TYPES)[number];
