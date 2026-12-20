/**
 * Recess: what the chair's screen holds while a heated agenda item is slowed
 * down. One ItemFloor per item that was slowed; an item that never was has
 * none. Board members only: none of this is on the meeting everyone reads.
 */

/** One person in the speaking queue. `turns` is how many times they have already spoken on this item. */
export interface FloorSpeaker {
  id: string;
  name: string;
  unit?: string;
  tenantUserId?: string;
  kind: 'owner' | 'board';
  turns: number;
  status: 'waiting' | 'speaking' | 'done';
  startedAt?: string;
  /** Waiting for a second turn while someone has not yet had a first. */
  held?: boolean;
}

/** A show of hands to see where the room is. It decides nothing. */
export interface StrawPoll { question: string; for: number; against: number; unsure: number; takenAt: string }

export type FloorExit = 'vote' | 'parked' | 'tabled' | 'resolved';
export type ResumePlan = 'queue' | 'park' | 'straw_poll';

/** What the chair heard underneath the remark. Picks the pattern for the restated question. */
export type FloorConcern = 'more_bids' | 'more_time' | 'more_information' | 'who_decides' | 'cost' | 'fairness';

export interface ParkedPerson { name: string; tenantUserId?: string; kind: 'board' | 'owner'; unit?: string }

export interface FloorFollowup {
  kind: 'note' | 'disclosure' | 'dispute';
  to: string;
  body: string;
  doneAt?: string;
  /** What it became: an Outbox message, a dispute, a case. */
  ref?: string;
}

/** A board member's declared relationship to someone with a stake in the item. */
export interface ConflictDeclared {
  /** The board member, by the name used on the roll call. */
  name: string;
  /** Their seat, as it reads in minutes: "Treasurer". */
  title?: string;
  /** Who the relationship is with, as a kind and never a name: "a bidder". */
  partyType?: string;
}

/** A seat on the board, as the building's board list has it. */
export interface BoardSeat { name: string; role: string; tenantUserId?: string }

/** Mirrors meeting_item_floor. */
export interface ItemFloor {
  meetingId: string;
  /** The agenda item's id inside the meeting's items. */
  itemId: string;
  tenantId: string;
  slowedAt: string;
  slowedBy: string | null;
  /** What was said that set the room off. The chair's eyes only: never in minutes, notes, the audit log or the Outbox. */
  originalRemark: string;
  restatedQuestion: string;
  speakerSeconds: number;
  queue: FloorSpeaker[];
  recessMinutes: number | null;
  recessUntil: string | null;
  resumePlan: ResumePlan | null;
  strawPoll: StrawPoll | null;
  exit: FloorExit | null;
  /** What should come back when a parked item returns. */
  parkedAsks: string[];
  parkedPeople: ParkedPerson[];
  parkedToMeetingId: string | null;
  parkedDue: string | null;
  followups: FloorFollowup[];
  createdAt: string;
  updatedAt: string;
}

/** What meeting_room_display hands the screen the room looks at. Nothing else leaves the floor record. */
export interface RoomDisplay {
  title: string;
  restatedQuestion: string;
  speaker: { name: string; secondsLeft: number } | null;
  recessUntil: string | null;
}

export const DEFAULT_SPEAKER_SECONDS = 120;
