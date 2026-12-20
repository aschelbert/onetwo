/**
 * What slowing an item adds to the minutes: how many spoke on the question,
 * that a recess was taken, that a straw poll was taken, that it was tabled.
 * Neutral and generated.
 * It never quotes anyone and knows nothing of the order people spoke in. The
 * only names it carries are the two people assigned to bring a tabled item back.
 */
import type { ItemFloor, Parked } from './types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "March 4, 2027", from an ISO date, with no time zone drift. */
export function longDate(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

/** "a, b and c" */
export function listOf(parts: string[]): string {
  const p = parts.map(x => x.trim()).filter(Boolean);
  return p.length <= 1 ? p.join('') : `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`;
}

const lowerFirst = (s: string) => (s ? s[0].toLowerCase() + s.slice(1) : s);

/** What the people assigned will bring back, as it reads mid-sentence. */
export const asksText = (asks: string[]) => listOf(asks.map(a => lowerFirst(a.trim().replace(/[.]+$/, ''))));

/**
 * The tabling, as the minutes carry it. It names the two people because they
 * were assigned work. It never says why the item was tabled.
 */
export function tabledLine(parked: Pick<Parked, 'asks' | 'people' | 'dueDate'>): string {
  const names = listOf(parked.people.map(p => p.name));
  return `Tabled to ${longDate(parked.dueDate)}.${names ? ` ${names} to return with ${asksText(parked.asks)}.` : ''}`;
}

/**
 * The neutral sentences for one item's floor record. Empty when there is nothing to say.
 * `alreadyIn` is the secretary's text: a tabling already written there is not repeated.
 */
export function floorLine(floor: Pick<ItemFloor, 'queue' | 'question' | 'recessMinutes' | 'strawPoll' | 'parked'>, alreadyIn = ''): string {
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
    floor.parked && !alreadyIn.includes(tabledLine(floor.parked)) ? tabledLine(floor.parked) : '',
  ];
  return lines.filter(Boolean).join(' ');
}

/** "David Chen was recorded as recused." A recusal is a disclosure, so the minutes carry it by name. */
export function recusedLine(rollCall: Record<string, string> | undefined): string {
  const names = Object.entries(rollCall ?? {}).filter(([, c]) => c === 'recused').map(([n]) => n);
  return names.length ? `${listOf(names)} ${names.length === 1 ? 'was' : 'were'} recorded as recused.` : '';
}

/** Everything a slowed item adds to the minutes after the secretary's own text. */
export function floorAddition(item: { minutes: string; vote?: { rollCall?: Record<string, string> } }, floor: ItemFloor): string {
  return [floorLine(floor, item.minutes), recusedLine(item.vote?.rollCall)].filter(Boolean).join(' ');
}
