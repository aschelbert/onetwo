/**
 * The four ways a slowed item leaves the floor (recess, straw poll, park it,
 * call the vote) and the line the chair says to slow the room. Pure.
 */
import { quorumUnits, type ItemVote } from '@/ux2/community/meetingRecord';
import type { ConflictDeclared, ItemFloor, StrawPoll } from '@/types/floor';
import { DEFAULT_SPEAKER_SECONDS } from '@/types/floor';
import { queueEmpty } from './queue';

const norm = (s?: string | null) => (s ?? '').trim().toLowerCase();

// ── Call the vote ────────────────────────────────────────────────────────────

/** The part of an agenda item the vote gate looks at. */
export interface FloorItem {
  vote?: Pick<ItemVote, 'question'> & Partial<Pick<ItemVote, 'who' | 'movedBy' | 'secondedBy' | 'rollCall'>>;
}

/** The board at this meeting: who is present by name, how many seats there are, and the quorum rule. */
export interface BoardAtTable { present: string[]; seats: number; quorumPct?: number }

export interface Gate { ok: boolean; reason?: string }

export const NO_QUORUM_WITHOUT_CONFLICT = 'Not enough voting members without a conflict. Park or table the item.';

/** Board members present, minus anyone with a declared relationship on this item. */
export function votingMembers(boardPresent: string[], conflictsDeclared: ConflictDeclared[]): string[] {
  const out = new Set(conflictsDeclared.map(c => norm(c.name)));
  return boardPresent.filter(n => !out.has(norm(n)));
}

/** Whether the members who may vote on this item still make a quorum of the board. */
export function votingQuorumMet(board: BoardAtTable, conflictsDeclared: ConflictDeclared[]): boolean {
  return votingMembers(board.present, conflictsDeclared).length >= quorumUnits(board.seats, board.quorumPct);
}

/**
 * Whether the chair may call the vote: everyone in the queue has spoken, there
 * is a motion with a mover and a second, every declared relationship is on the
 * item's roll call as a recusal, and the members left still make a quorum.
 * An owner vote is counted in units, so the last two do not apply to it.
 */
export function canCallVote(item: FloorItem, floor: Pick<ItemFloor, 'queue'>, conflicts: ConflictDeclared[], board: BoardAtTable): Gate {
  if (!queueEmpty(floor.queue)) return { ok: false, reason: 'People are still waiting to speak. Finish the queue first.' };
  const v = item.vote;
  if (!v || !v.question.trim()) return { ok: false, reason: 'There is no motion on this item yet.' };
  if (!norm(v.movedBy)) return { ok: false, reason: 'The motion needs a mover.' };
  if (!norm(v.secondedBy)) return { ok: false, reason: 'The motion needs a second.' };
  if (v.who === 'owners') return { ok: true };
  const rc = Object.fromEntries(Object.entries(v.rollCall ?? {}).map(([n, c]) => [norm(n), c]));
  const unrecorded = conflicts.filter(c => rc[norm(c.name)] !== 'recused');
  if (unrecorded.length) {
    return { ok: false, reason: `Record ${unrecorded.map(c => c.title ? `the ${c.title}` : c.name).join(' and ')} as recused on this item before the vote.` };
  }
  if (!votingQuorumMet(board, conflicts)) return { ok: false, reason: NO_QUORUM_WITHOUT_CONFLICT };
  return { ok: true };
}

// ── Recess ───────────────────────────────────────────────────────────────────

type RecessFields = Pick<ItemFloor, 'recessMinutes' | 'recessUntil'>;
const whole = (minutes: number) => Math.max(0, Math.round(minutes));

/** Calls a recess of so many minutes from now. */
export function recess<F extends RecessFields>(floor: F, minutes: number, now: string | number | Date): F {
  const m = whole(minutes);
  return { ...floor, recessMinutes: m, recessUntil: new Date(new Date(now).getTime() + m * 60_000).toISOString() };
}

/** Adds minutes to a recess already called. With no recess on, nothing changes. */
export function extendRecess<F extends RecessFields>(floor: F, minutes: number): F {
  if (!floor.recessUntil) return floor;
  const m = whole(minutes);
  return {
    ...floor,
    recessMinutes: (floor.recessMinutes ?? 0) + m,
    recessUntil: new Date(new Date(floor.recessUntil).getTime() + m * 60_000).toISOString(),
  };
}

/** Whole seconds until the recess ends; zero when it is over or none was called. */
export function recessSecondsLeft(floor: Pick<ItemFloor, 'recessUntil'>, now: string | number | Date): number {
  if (!floor.recessUntil) return 0;
  return Math.max(0, Math.ceil((new Date(floor.recessUntil).getTime() - new Date(now).getTime()) / 1000));
}

// ── Straw poll ───────────────────────────────────────────────────────────────

const count = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

/**
 * Records a show of hands on the floor record. It is not a vote: it touches
 * nothing but the floor's own straw poll, never an item's tally or result.
 */
export function recordStrawPoll<F extends Pick<ItemFloor, 'strawPoll' | 'restatedQuestion'>>(
  floor: F,
  counts: Pick<StrawPoll, 'for' | 'against' | 'unsure'> & { question?: string },
  now: string | number | Date = new Date(),
): F {
  return {
    ...floor,
    strawPoll: {
      question: (counts.question ?? floor.restatedQuestion).trim(),
      for: count(counts.for), against: count(counts.against), unsure: count(counts.unsure),
      takenAt: new Date(now).toISOString(),
    },
  };
}

// ── What the chair says ──────────────────────────────────────────────────────

/** What is happening in the room. These are the meeting moments in the coach's play library. */
export type MeetingMoment =
  | 'crowd_piles_on' | 'board_vs_board' | 'interrupting' | 'personal_attack'
  | 'old_grievance' | 'demands_answer_now' | 'you_are_heated' | 'threat_of_harm';

/** The little of a coach play this needs. A CoachPlay fits. */
export interface ChairPlay { say: string; status?: string }

/** What the coach's selectPlays is asked. Always the meeting channel. */
export interface ChairPlayContext {
  moment: string;
  temperature: 'calm' | 'tense' | 'heated' | 'hostile';
  disputeType: string;
  step: 'cool_down';
  channel: 'meeting';
}

export interface ChairLineContext<P extends ChairPlay = ChairPlay> {
  moment?: MeetingMoment;
  /** First name of the person who speaks first. */
  firstName?: string;
  speakerSeconds?: number;
  temperature?: ChairPlayContext['temperature'];
  /** The play library, when the building has it. Without it the built-in line is used. */
  plays?: P[];
  /** The coach's own ranking (selectPlays). Without it, plays for this moment are taken in the order given. */
  selectPlays?: (plays: P[], ctx: ChairPlayContext) => P[];
  /** The coach's own slot filler. Without it, a plain one is used. */
  fillSlots?: (text: string, values: Record<string, string | number | undefined>) => string;
  /** More slot values for a play: unit, item and so on. */
  slots?: Record<string, string | number | undefined>;
}

function plainFill(text: string, values: Record<string, string | number | undefined>): string {
  return text.replace(/\{\s*([A-Za-z0-9_]+)\s*\}/g, (_t, slot: string) => {
    const v = Object.prototype.hasOwnProperty.call(values, slot) ? values[slot] : undefined;
    const filled = v === undefined || v === null ? '' : String(v).trim();
    return filled || `[${slot.replace(/_/g, ' ')}]`;
  });
}

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** "two minutes", "90 seconds". */
export function turnLength(seconds: number): string {
  if (seconds % 60 !== 0) return `${seconds} seconds`;
  const m = seconds / 60;
  return `${NUMBER_WORDS[m] ?? m} minute${m === 1 ? '' : 's'}`;
}

/** The line used when there is no play library, or no live play for the moment. */
export function builtInChairLine(firstName?: string, speakerSeconds = DEFAULT_SPEAKER_SECONDS): string {
  const base = `I can hear this matters to a lot of people. Everyone who wants to speak gets ${turnLength(speakerSeconds)}, once, before anyone speaks twice.`;
  const name = (firstName ?? '').trim();
  return name ? `${base} ${name}, you are first.` : base;
}

/**
 * What the chair says to slow the room. With the coach's library, the first
 * live play for this moment on the meeting channel, slots filled; otherwise
 * one built-in line. A lookup: nothing here calls a service.
 */
export function chairLine<P extends ChairPlay = ChairPlay>(ctx: ChairLineContext<P>): string {
  const seconds = ctx.speakerSeconds ?? DEFAULT_SPEAKER_SECONDS;
  if (ctx.moment && ctx.plays?.length) {
    const playCtx: ChairPlayContext = { moment: ctx.moment, temperature: ctx.temperature ?? 'heated', disputeType: 'any', step: 'cool_down', channel: 'meeting' };
    const ranked = ctx.selectPlays
      ? ctx.selectPlays(ctx.plays, playCtx)
      : ctx.plays.filter(p => {
        const q = p as ChairPlay & { moment?: string; channel?: string };
        return q.moment === ctx.moment && (q.channel === undefined || q.channel === 'any' || q.channel === 'meeting');
      });
    const play = ranked.find(p => (p.status ?? 'active') === 'active' && p.say.trim());
    if (play) {
      const values = { ...ctx.slots, first_name: ctx.firstName, time: turnLength(seconds) };
      return (ctx.fillSlots ?? plainFill)(play.say, values);
    }
  }
  return builtInChairLine(ctx.firstName, seconds);
}
