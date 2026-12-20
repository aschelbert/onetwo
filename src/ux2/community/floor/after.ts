/**
 * After a heated item: what the chair follows up on once the meeting has
 * ended. Which items get a card, the exact minutes text an item will carry,
 * and a short thank-you note to the owner who raised it. The note is a draft
 * the chair edits and sends; nothing here sends anything.
 */
import type { AgendaItem } from '../meetingRecord';
import { asksText, floorAddition, longDate, tabledLine } from './floorMinutes';
import { flagWords, subjectOf } from './restate';
import type { ItemFloor, ParkPerson } from './types';

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';
const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** The items that need a follow-up card, in agenda order: slowed at some point, and not yet marked done. */
export function afterCards(items: AgendaItem[], floorByItem: Record<string, ItemFloor> | undefined): AgendaItem[] {
  return items.filter(it => { const f = floorByItem?.[it.id]; return !!f && !f.followUp?.dismissedAt; });
}

/** The owners who were in the queue for this item, first to speak first. */
export function ownersOnFloor(floor: Pick<ItemFloor, 'queue'>): ParkPerson[] {
  const out: ParkPerson[] = [];
  for (const s of floor.queue) {
    if (s.kind === 'owner' && !out.some(o => same(o.name, s.name) && (o.unit ?? '') === (s.unit ?? ''))) out.push({ name: s.name, kind: 'owner', ...(s.unit ? { unit: s.unit } : {}) });
  }
  return out;
}

/** The text this item will carry in the minutes: the secretary's own, then the generated line. */
export function minutesFor(item: Pick<AgendaItem, 'minutes' | 'vote'>, floor: ItemFloor): string {
  return [item.minutes.trim(), floorAddition(item, floor)].filter(Boolean).join('\n');
}

/**
 * Words in the secretary's text that point at a person or a motive. The
 * tabling line is left out of the check: it names the two people on purpose.
 */
export function minutesFlags(item: Pick<AgendaItem, 'minutes'>, floor: ItemFloor, names: string[]): string[] {
  const own = floor.parked ? item.minutes.split(tabledLine(floor.parked)).join(' ') : item.minutes;
  return flagWords(own, names);
}

export interface Note { subject: string; body: string }

/**
 * A thank-you note from the chair to the owner who raised it. Three shapes:
 * the item was tabled, it went to a vote, or neither.
 */
export function thankYouNote(item: Pick<AgendaItem, 'title' | 'vote'>, floor: Pick<ItemFloor, 'parked'>, owner: Pick<ParkPerson, 'name'>, boardMember?: string): Note {
  const name = first(owner.name);
  const subject = subjectOf(item.title);
  const head = `About tonight's meeting: ${item.title.trim()}`;
  const parked = floor.parked;
  if (parked) {
    const inPair = parked.people.some(p => p.kind === 'owner' && same(p.name, owner.name));
    const lead = boardMember ?? parked.people.find(p => p.kind === 'board')?.name ?? '';
    const who = inPair && lead ? `You and ${first(lead)} now own` : `${parked.people.map(p => first(p.name)).join(' and ') || 'Two people'} now own`;
    const back = parked.toMeetingId ? `it is first on the agenda on ${longDate(parked.dueDate)}` : `it comes back by ${longDate(parked.dueDate)}`;
    return { subject: head, body: `${name}, thank you for pressing on ${subject} tonight. ${who} bringing back ${asksText(parked.asks)}, and ${back}.` };
  }
  const r = item.vote?.status === 'closed' && !item.vote.candidates ? item.vote.result : undefined;
  if (r) {
    const body = `${name}, thank you for speaking on ${subject} tonight. ${item.vote!.who === 'owners' ? 'The owners' : 'The board'} ${r.passed ? 'passed' : 'did not pass'} it, ${r.for} to ${r.against}. If something still does not sit right, I would rather hear it from you directly than at the next meeting.`;
    return { subject: head, body };
  }
  return { subject: head, body: `${name}, thank you for raising ${subject} tonight. I would like to hear more before the next meeting. When is a good time for ten minutes?` };
}
