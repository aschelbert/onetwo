/**
 * The minutes for an item that was slowed. Minutes record decisions and
 * disclosures and never the heat: how many spoke, what was disclosed, that a
 * straw poll happened, and how the item ended.
 *
 * This reads only the fields picked out below. It is never handed the remark
 * that started it, the item's own notes, or the order people spoke in, so
 * none of that can reach the minutes from here.
 */
import { longDate, type ItemVote } from '@/ux2/community/meetingRecord';
import type { BoardSeat, ConflictDeclared, FloorExit, FloorSpeaker, ItemFloor, ParkedPerson } from '@/types/floor';

/** The agenda item, as much of it as minutes need. `n` is its place on the agenda, from 1. */
export interface MinutesItem {
  n: number;
  title: string;
  vote?: Pick<ItemVote, 'result'> & Partial<Pick<ItemVote, 'rollCall'>>;
}

const norm = (s?: string | null) => (s ?? '').trim().toLowerCase();
const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const numberWord = (n: number) => WORDS[n] ?? String(n);
const list = (parts: string[]) => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);
const upperFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const sentence = (s: string) => s.trim().replace(/[.\s]+$/, '');

/** Whether an entry in the queue is someone who actually spoke. */
const spoke = (s: FloorSpeaker) => s.turns > 0 || s.status === 'speaking' || s.status === 'done';

/** How many owners spoke and which board seats, as counts and titles. The order people spoke in is thrown away. */
function whoSpoke(queue: FloorSpeaker[], board: BoardSeat[]): string {
  const people = new Map<string, FloorSpeaker>();
  for (const s of queue) if (spoke(s)) people.set(s.tenantUserId ?? `${s.kind}|${norm(s.name)}|${norm(s.unit)}`, s);
  const owners = [...people.values()].filter(s => s.kind === 'owner').length;
  const titleOf = (s: FloorSpeaker) => board.find(b => (s.tenantUserId && b.tenantUserId === s.tenantUserId) || norm(b.name) === norm(s.name))?.role?.trim() ?? '';
  const boardSpeakers = [...people.values()].filter(s => s.kind === 'board');
  const titles = [...new Set(boardSpeakers.map(titleOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const untitled = boardSpeakers.filter(s => !titleOf(s)).length;
  const parts = [
    owners ? `${numberWord(owners).toLowerCase()} owner${owners === 1 ? '' : 's'}` : '',
    ...titles.map(t => `the ${t}`),
    untitled ? `${numberWord(untitled).toLowerCase()} ${titles.length ? 'other ' : ''}board member${untitled === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  return parts.length ? `${upperFirst(list(parts))} spoke.` : '';
}

const seat = (c: ConflictDeclared, capital: boolean) => (c.title?.trim() ? `${capital ? 'The' : 'the'} ${c.title.trim()}` : capital ? 'A board member' : 'a board member');

function parkedPeople(people: ParkedPerson[]): string {
  return list(people.map(p => (p.kind === 'owner' && p.unit ? `${p.name} (Unit ${p.unit})` : p.name)));
}

function exitLine(item: MinutesItem, exit: FloorExit | null, floor: Pick<ItemFloor, 'parkedAsks' | 'parkedPeople' | 'parkedDue'>, conflicts: ConflictDeclared[]): string {
  const r = item.vote?.result;
  if (exit === 'parked' || exit === 'tabled') {
    const asks = floor.parkedAsks.map(sentence).filter(Boolean);
    const who = parkedPeople(floor.parkedPeople);
    const back = who && asks.length ? ` ${who} to return with ${list(asks)}.`
      : who ? ` ${who} to report back.`
      : asks.length ? ` To return with ${list(asks)}.` : '';
    return `Tabled${floor.parkedDue ? ` to ${longDate(floor.parkedDue)}` : ''}.${back}`;
  }
  if (exit === 'resolved') return 'Settled in discussion; no vote was taken.';
  if (r && (exit === 'vote' || exit === null)) {
    const tally = `${r.for} for, ${r.against} against${r.abstain ? `, ${r.abstain} abstaining` : ''}`;
    const out = conflicts.length
      ? ` ${upperFirst(list(conflicts.map(c => seat(c, false))))} did not vote because of the disclosed relationship.`
      : '';
    return `The motion ${r.passed ? 'passed' : 'failed'}: ${tally}.${out}`;
  }
  return '';
}

/**
 * Neutral minutes text for one slowed item: "Item 4, Roof contract." then who
 * spoke (counts and seats), each disclosure, that a straw poll was taken, and
 * how it ended. An owner is named only when they were given work to bring back.
 */
export function minutesEntry(item: MinutesItem, floor: ItemFloor, conflictsDeclared: ConflictDeclared[], board: BoardSeat[] = []): string {
  // Only these leave the floor record.
  const { queue, strawPoll, exit, parkedAsks, parkedPeople: people, parkedDue } = floor;
  const lines = [
    `Item ${item.n}, ${sentence(item.title)}.`,
    whoSpoke(queue, board),
    ...conflictsDeclared.map(c => `${seat(c, true)} disclosed a relationship with ${c.partyType?.trim() || 'a party to this item'}.`),
    strawPoll ? 'A non-binding straw poll was taken.' : '',
    exitLine(item, exit, { parkedAsks, parkedPeople: people, parkedDue }, conflictsDeclared),
  ];
  return lines.filter(Boolean).join(' ');
}
