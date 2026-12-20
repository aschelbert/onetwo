/**
 * The speaking queue for a slowed item. One rule runs through all of it:
 * everyone who wants to speak gets one turn before anyone gets a second.
 * Pure: every function returns a new queue and leaves the old one alone.
 */
import type { AgendaItem } from '../meetingRecord';
import type { FloorSpeaker, ItemFloor } from './types';

export type SpeakerPerson = Pick<FloorSpeaker, 'name' | 'kind'> & Partial<Pick<FloorSpeaker, 'unit' | 'id'>>;

const norm = (s?: string) => (s ?? '').trim().toLowerCase();

/** The same person: by name and unit. */
export function samePerson(a: SpeakerPerson, b: SpeakerPerson): boolean {
  return a.kind === b.kind && norm(a.name) === norm(b.name) && norm(a.unit) === norm(b.unit);
}

function newSpeakerId(): string {
  return `sp_${Math.random().toString(36).slice(2, 10)}`;
}

const firstTurnWaiting = (queue: FloorSpeaker[]) => queue.some(s => s.status === 'waiting' && s.turns === 0);

/** Marks who is being held back: anyone waiting to speak again while somebody still waits for a first turn. */
function rehold(queue: FloorSpeaker[]): FloorSpeaker[] {
  const hold = firstTurnWaiting(queue);
  return queue.map(s => {
    const held = s.status === 'waiting' && s.turns > 0 && hold;
    if (!!s.held === held) return s;
    const { held: _was, ...rest } = s;
    return held ? { ...rest, held: true } : rest;
  });
}

/**
 * Adds a person to the end of the queue. Someone already waiting or speaking is
 * not added twice. Someone who has spoken keeps their count of turns, and is
 * held while anyone is still waiting for a first turn.
 */
export function addSpeaker(queue: FloorSpeaker[], person: SpeakerPerson): FloorSpeaker[] {
  if (!person.name.trim()) return queue;
  if (queue.some(s => s.status !== 'done' && samePerson(s, person))) return queue;
  const turns = queue.filter(s => samePerson(s, person)).reduce((n, s) => Math.max(n, s.turns), 0);
  const entry: FloorSpeaker = {
    id: person.id ?? newSpeakerId(),
    name: person.name.trim(),
    ...(person.unit ? { unit: person.unit } : {}),
    kind: person.kind,
    turns,
    status: 'waiting',
  };
  return rehold([...queue, entry]);
}

/** Takes someone who is waiting out of the queue. A turn already taken stays on the record. */
export function removeSpeaker(queue: FloorSpeaker[], id: string): FloorSpeaker[] {
  return rehold(queue.filter(s => !(s.id === id && s.status === 'waiting')));
}

/** Who is waiting, in the order they will be called: first turns in the order they joined, then second turns. */
export function speakingOrder(queue: FloorSpeaker[]): FloorSpeaker[] {
  const waiting = queue.filter(s => s.status === 'waiting');
  return [...waiting.filter(s => s.turns === 0), ...waiting.filter(s => s.turns > 0)];
}

/** Who speaks next: the first person waiting who is not held. Held people are released only when no first turn is waiting. */
export function nextSpeaker(queue: FloorSpeaker[]): FloorSpeaker | null {
  return speakingOrder(queue)[0] ?? null;
}

export function currentSpeaker(queue: FloorSpeaker[]): FloorSpeaker | null {
  return queue.find(s => s.status === 'speaking') ?? null;
}

/** Gives the floor to one person. Whoever was speaking is finished first, so only one person ever holds it. */
export function startTurn(queue: FloorSpeaker[], id: string, now: string): FloorSpeaker[] {
  const target = queue.find(s => s.id === id);
  if (!target || target.status !== 'waiting') return queue;
  const cleared = queue.some(s => s.status === 'speaking') ? endTurn(queue) : queue;
  return rehold(cleared.map(s => {
    if (s.id !== id) return s;
    const { held: _held, ...rest } = s;
    return { ...rest, status: 'speaking' as const, startedAt: now };
  }));
}

/** Ends the current turn (or the named one) and counts it. */
export function endTurn(queue: FloorSpeaker[], id?: string): FloorSpeaker[] {
  return rehold(queue.map(s => (s.status === 'speaking' && (id === undefined || s.id === id)
    ? { ...s, status: 'done' as const, turns: s.turns + 1 }
    : s)));
}

/** Whole seconds left in a turn. Never below zero. */
export function secondsLeft(speaker: Pick<FloorSpeaker, 'startedAt'> | null | undefined, speakerSeconds: number, now: string | number | Date): number {
  const allowance = Math.max(0, Math.floor(speakerSeconds));
  if (!speaker?.startedAt) return allowance;
  const started = new Date(speaker.startedAt).getTime();
  const at = new Date(now).getTime();
  if (Number.isNaN(started) || Number.isNaN(at)) return allowance;
  const left = Math.ceil(allowance - (at - started) / 1000);
  return Math.max(0, left);
}

/** Nobody waiting and nobody speaking. */
export function queueEmpty(queue: FloorSpeaker[]): boolean {
  return !queue.some(s => s.status === 'waiting' || s.status === 'speaking');
}

/** Gives the person speaking more time, by moving their start forward. */
export function addTime(queue: FloorSpeaker[], seconds: number, now: string | number | Date, speakerSeconds: number): FloorSpeaker[] {
  return queue.map(s => {
    if (s.status !== 'speaking' || !s.startedAt) return s;
    // Once time is up, the extra counts from now, not from when the turn ran out.
    const started = new Date(s.startedAt).getTime();
    const base = Math.max(started, new Date(now).getTime() - speakerSeconds * 1000);
    return { ...s, startedAt: new Date(base + seconds * 1000).toISOString() };
  });
}

const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

export interface Gate { ok: boolean; reason?: string }

/**
 * Whether the item can go to its vote: nobody is waiting or speaking, and a
 * board vote has its mover and its second.
 */
export function canGoToVote(item: Pick<AgendaItem, 'vote'>, floor: Pick<ItemFloor, 'queue'>): Gate {
  const left = floor.queue.filter(s => s.status === 'waiting' || s.status === 'speaking').length;
  if (left === 1 && floor.queue.some(s => s.status === 'speaking')) return { ok: false, reason: 'One person is still speaking.' };
  if (left === 1) return { ok: false, reason: 'One person is still waiting to speak.' };
  if (left > 1) return { ok: false, reason: `${COUNT_WORDS[left] ?? left} people are still waiting to speak.` };
  const v = item.vote;
  if (v?.who === 'board' && !(v.movedBy?.trim() && v.secondedBy?.trim())) return { ok: false, reason: 'The motion needs a mover and a second.' };
  return { ok: true };
}
