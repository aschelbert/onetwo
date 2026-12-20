/**
 * Recess: what the board keeps while a heated agenda item is slowed down.
 * It sits on the board-only side of the meeting, by agenda item id. Nothing
 * about the argument is stored: the restated question is the only free text.
 */

/** One person in the speaking queue. `turns` is how many times they have already spoken on this item. */
export interface FloorSpeaker { id: string; name: string; unit?: string; kind: 'owner' | 'board'; turns: number; status: 'waiting' | 'speaking' | 'done'; startedAt?: string; held?: boolean }

/** A read of the room. It decides nothing. */
export interface StrawPoll { question: string; for: number; against: number; unsure: number; takenAt: string }

export type Concern = 'more_bids' | 'more_time' | 'more_information' | 'who_decides' | 'cost' | 'fairness' | 'other';

export interface ItemFloor {
  slowedAt: string; slowedBy: string;
  concern?: Concern;
  /** The restated question; the only free text. */
  question: string;
  /** How long one turn is. Default 120. */
  speakerSeconds: number;
  queue: FloorSpeaker[];
  recessUntil?: string; recessMinutes?: number;
  strawPoll?: StrawPoll;
  /** 'parked' is set by the park-it work that follows this. */
  exit?: 'vote' | 'parked' | 'resumed';
  endedAt?: string;
}

export const DEFAULT_SPEAKER_SECONDS = 120;

/** Whether an item is slowed right now. */
export const isSlowed = (f: ItemFloor | undefined | null): f is ItemFloor => !!f && !f.endedAt;
