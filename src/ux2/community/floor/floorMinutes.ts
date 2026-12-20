/**
 * What slowing an item adds to the minutes: how many spoke on the question,
 * that a recess was taken, that a straw poll was taken. Neutral and generated.
 * It never names or quotes anyone, and it knows nothing of the order people
 * spoke in.
 */
import type { ItemFloor } from './types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The neutral sentences for one item's floor record. Empty when there is nothing to say. */
export function floorLine(floor: Pick<ItemFloor, 'queue' | 'question' | 'recessMinutes' | 'strawPoll'>): string {
  const spoke = new Map<string, 'owner' | 'board'>();
  for (const s of floor.queue) {
    if (s.status === 'done' || s.turns > 0) spoke.set(`${s.kind}|${s.name.trim().toLowerCase()}|${(s.unit ?? '').trim().toLowerCase()}`, s.kind);
  }
  const owners = [...spoke.values()].filter(k => k === 'owner').length;
  const board = spoke.size - owners;
  const who = [owners ? plural(owners, 'owner', 'owners') : '', board ? plural(board, 'board member', 'board members') : ''].filter(Boolean).join(' and ');
  const q = floor.question.trim();
  const lines = [
    who ? `${who} spoke on the question${q ? `: ${q}${/[.?!]$/.test(q) ? '' : '.'}` : '.'}` : '',
    floor.recessMinutes ? `A recess of ${plural(floor.recessMinutes, 'minute', 'minutes')} was taken.` : '',
    floor.strawPoll ? 'A non-binding straw poll was taken.' : '',
  ];
  return lines.filter(Boolean).join(' ');
}
