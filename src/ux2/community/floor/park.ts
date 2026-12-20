/**
 * Park it: when the room is not ready to decide, the item is tabled, two
 * people take the question away, and it comes back first on the next agenda.
 * Everything here is pure except `parkItem`, which does the whole tabling once
 * through the calls it is handed.
 */
import { newItemId, type AgendaAttachment, type AgendaItem, type RollCallChoice } from '../meetingRecord';
import { asksText, listOf, longDate, tabledLine } from './floorMinutes';
import type { Concern, FloorSpeaker, ItemFloor, ParkPerson, Parked } from './types';

const ASKS: Record<Concern | 'none', string[]> = {
  more_bids: ['Another bid', 'All bids side by side', 'References for each bidder'],
  more_time: ['A short written summary for owners', 'Questions collected from owners'],
  more_information: ['The numbers behind it', 'What the governing documents say', 'What other buildings do'],
  who_decides: ['What the governing documents say', 'An opinion from counsel'],
  cost: ['The numbers behind it', 'A cheaper option', 'What happens if we do nothing'],
  fairness: ['How it has been applied so far', 'What the governing documents say'],
  other: ['The numbers behind it', 'A short written summary for owners'],
  none: ['The numbers behind it', 'A short written summary for owners'],
};

/** What could come back, given what the room was worried about. */
export function askSuggestions(concern?: Concern): string[] {
  return [...ASKS[concern ?? 'none']];
}

// ── The pair ─────────────────────────────────────────────────────────────────

export interface Seat { name: string; role: string }
export interface NotOffered { name: string; title: string; reason: string }

/** Seat order for the pair: the seats least tied to the money and the chair go first. */
function seatRank(role: string): number {
  if (/vice/i.test(role)) return 0;
  if (/secretary/i.test(role)) return 1;
  if (/at.?large|member/i.test(role)) return 2;
  if (/president|chair/i.test(role)) return 3;
  if (/treasurer/i.test(role)) return 4;
  return 5;
}

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** "the Treasurer", or the name when the seat is not known. */
export function seatTitle(name: string, board: Seat[]): string {
  const role = board.find(b => same(b.name, name))?.role;
  return role ? `the ${role}` : name;
}

/**
 * Who brings a parked item back. One board member and the owner who raised
 * it, so both sides of the room trust the answer. With no owner in the queue
 * it is two board members. Anyone recused on the item's roll call is not
 * offered, and neither is whoever moved the motion.
 */
export function suggestPair(input: {
  boardNames: string[]; board: Seat[]; rollCall?: Record<string, RollCallChoice>;
  queue: FloorSpeaker[]; viewerName?: string; mover?: string;
}): { people: ParkPerson[]; eligibleBoard: string[]; owners: ParkPerson[]; notOffered: NotOffered[]; noOwner: boolean } {
  const { boardNames, board, rollCall = {}, queue, mover } = input;
  const notOffered: NotOffered[] = [];
  const eligible: string[] = [];
  for (const name of boardNames) {
    const recused = Object.entries(rollCall).some(([n, c]) => c === 'recused' && same(n, name));
    const reason = recused ? 'recused on this item' : same(name, mover) ? 'moved the motion' : '';
    if (reason) notOffered.push({ name, title: seatTitle(name, board), reason });
    else eligible.push(name);
  }
  const rank = (n: string) => seatRank(board.find(b => same(b.name, n))?.role ?? '');
  const eligibleBoard = eligible.map((n, i) => ({ n, i })).sort((a, b) => rank(a.n) - rank(b.n) || a.i - b.i).map(x => x.n);
  const owners: ParkPerson[] = [];
  for (const s of queue) {
    if (s.kind === 'owner' && !owners.some(o => same(o.name, s.name) && (o.unit ?? '') === (s.unit ?? ''))) owners.push({ name: s.name, kind: 'owner', ...(s.unit ? { unit: s.unit } : {}) });
  }
  const people: ParkPerson[] = [];
  if (eligibleBoard[0]) people.push({ name: eligibleBoard[0], kind: 'board' });
  if (owners[0]) people.push(owners[0]);
  else if (eligibleBoard[1]) people.push({ name: eligibleBoard[1], kind: 'board' });
  return { people, eligibleBoard, owners, notOffered, noOwner: owners.length === 0 };
}

/** "Not offered: the Treasurer, recused on this item." */
export function notOfferedText(list: NotOffered[]): string {
  return list.length ? `Not offered: ${list.map(n => `${n.title}, ${n.reason}`).join('; ')}.` : '';
}

// ── Dates ────────────────────────────────────────────────────────────────────

/** An ISO date moved by whole days. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "Mar 4" */
export function shortDate(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export interface MeetingLike { id: string; type: string; status: string; date: string }

/** The next scheduled board meeting after this one, if there is one. */
export function nextBoardMeeting<T extends MeetingLike>(meetings: T[], current: { id: string; date: string }, today: string): T | undefined {
  const after = current.date > today ? current.date : today;
  return meetings
    .filter(m => m.id !== current.id && /board/i.test(m.type) && (m.status === 'SCHEDULED' || m.status === 'RESCHEDULED') && m.date >= after)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

/** The action is due a week before the item returns, or on the return date when that is under a week away. */
export function actionDue(returnDate: string, today: string): string {
  const early = addDays(returnDate, -7);
  return early > today ? early : returnDate;
}

// ── Parking ──────────────────────────────────────────────────────────────────

export const BRING_BACK = { catId: 'governance', sitId: 'board-action-item' } as const;

export interface CaseInput {
  catId: string; sitId: string; approach: 'pre'; title: string; unit: string; owner: string; priority: 'medium'; notes: string;
  assignedTo?: string; assignedRole?: string; dueDate?: string; source?: string; sourceId?: string;
  customSteps?: { s: string; t?: string }[];
}

/** The calls parking needs. The meeting screen hands these in; a test hands in its own. */
export interface ParkCtx {
  meetingId: string;
  /** The items and the floor record as they are right now, never as rendered. */
  items: () => AgendaItem[];
  floorOf: (itemId: string) => ItemFloor | undefined;
  setFloor: (itemId: string, patch: Partial<ItemFloor>) => void;
  setItems: (next: (cur: AgendaItem[]) => AgendaItem[]) => void;
  currentItemId: () => string | undefined;
  setCurrentItem: (id: string | undefined) => void;
  createCase: (data: CaseInput) => string;
  /** Another meeting's agenda, to put the return on. */
  agendaOf: (meetingId: string) => AgendaItem[] | undefined;
  setAgenda: (meetingId: string, items: AgendaItem[]) => void;
  /** The board-only attachments of this meeting, and the call that replaces them. */
  privateAttachments: () => AgendaAttachment[];
  setPrivateAttachments: (a: AgendaAttachment[]) => void;
}

export interface ParkInput {
  itemId: string;
  asks: string[];
  people: ParkPerson[];
  /** ISO date the item returns. */
  dueDate: string;
  /** The meeting it returns to, when "the next board meeting" was chosen. */
  toMeetingId?: string;
  shareAttachments: boolean;
  board: Seat[];
  today: string;
  /** The time of the tabling. */
  at: string;
}

export type ParkResult = { ok: true; parked: Parked } | { ok: false; reason: string };

export const VOTE_RECORDED = "This item's vote is already recorded.";

/** The steps of the action that tracks a parked item. */
export function bringBackSteps(asks: string[], dueDate: string): { s: string }[] {
  return [...asks.map(a => ({ s: `Get ${asksText([a])}` })), { s: 'Send it to the board before the meeting' }, { s: `Present it at the ${longDate(dueDate)} meeting` }];
}

/**
 * Table an item. Called once: it writes the tabling, puts an undecided vote
 * back to draft (keeping any recusal), ends the item and moves on, opens one action, puts the return
 * first on the next agenda, and shares the attachments when asked. Calling it
 * again on an item already parked changes nothing.
 */
export function parkItem(ctx: ParkCtx, input: ParkInput): ParkResult {
  const item = ctx.items().find(i => i.id === input.itemId);
  const floor = ctx.floorOf(input.itemId);
  if (!item || !floor) return { ok: false, reason: 'This item is not slowed.' };
  if (floor.parked) return { ok: true, parked: floor.parked };
  if (item.vote?.status === 'closed') return { ok: false, reason: VOTE_RECORDED };
  const asks = input.asks.map(a => a.trim()).filter(Boolean);
  if (!asks.length) return { ok: false, reason: 'Pick at least one thing to bring back.' };

  const parked: Parked = { asks, people: input.people, dueDate: input.dueDate, shareAttachments: input.shareAttachments };
  const line = tabledLine(parked);

  // 1. The floor record, first: it is what stops a second tabling.
  ctx.setFloor(item.id, { parked, exit: 'parked', endedAt: input.at, recessUntil: undefined });

  // 2 to 4. The minutes line, the vote back to draft, the item ended, the agenda moved on.
  const all = ctx.items();
  const at = all.findIndex(i => i.id === item.id);
  const next = all[at + 1];
  const wasCurrent = ctx.currentItemId() === item.id;
  ctx.setItems(cur => cur.map(it => {
    if (it.id === item.id) {
      // Nothing was decided, so the votes cast go. A recusal is a disclosure, not a vote: it stays on the record.
      const recused = Object.fromEntries(Object.entries(it.vote?.rollCall ?? {}).filter(([, c]) => c === 'recused'));
      const vote = it.vote && it.vote.status !== 'closed' ? { ...it.vote, status: 'draft' as const, openedAt: undefined, rollCall: Object.keys(recused).length ? recused : undefined, roomCount: undefined, result: undefined } : it.vote;
      const minutes = it.minutes.includes(line) ? it.minutes : `${it.minutes.trim()}${it.minutes.trim() ? '\n' : ''}${line}`;
      return { ...it, minutes, vote, endedAt: it.endedAt ?? input.at };
    }
    if (wasCurrent && next && it.id === next.id && !it.startedAt) return { ...it, startedAt: input.at };
    return it;
  }));
  if (wasCurrent && next) ctx.setCurrentItem(next.id);

  // 5. One action for the board member of the pair.
  const lead = input.people.find(p => p.kind === 'board') ?? input.people[0];
  const second = input.people.find(p => p !== lead);
  const role = lead ? input.board.find(b => same(b.name, lead.name))?.role : undefined;
  const actionId = ctx.createCase({
    ...BRING_BACK, approach: 'pre', priority: 'medium', unit: 'Common', owner: 'N/A',
    title: `Bring back: ${item.title}`,
    notes: `Tabled to ${longDate(input.dueDate)}. To return with ${asksText(asks)}.${second ? ` Working with ${second.name}${second.unit ? ` (Unit ${second.unit})` : ''}.` : ''}`,
    ...(lead ? { assignedTo: lead.name } : {}), ...(role ? { assignedRole: role } : {}),
    dueDate: actionDue(input.dueDate, input.today), source: 'meeting', sourceId: `${ctx.meetingId}:${item.id}`,
    customSteps: bringBackSteps(asks, input.dueDate),
  });

  // 6. First on the next agenda, once.
  let toMeetingId: string | undefined;
  const agenda = input.toMeetingId ? ctx.agendaOf(input.toMeetingId) : undefined;
  if (input.toMeetingId && agenda) {
    const title = `${item.title} (returns)`;
    if (!agenda.some(i => i.title === title)) {
      const back: AgendaItem = { id: newItemId(), title, kind: item.kind, minutes: '', attachments: [] };
      if (item.vote) back.vote = { who: item.vote.who, question: item.vote.question, threshold: item.vote.threshold, status: 'draft', ...(item.vote.candidates ? { candidates: item.vote.candidates, pick: item.vote.pick, secret: item.vote.secret } : {}) };
      ctx.setAgenda(input.toMeetingId, [back, ...agenda]);
    }
    toMeetingId = input.toMeetingId;
  }

  // 7. Board-only attachments go to all owners only when the box was ticked.
  if (input.shareAttachments) {
    const mine = ctx.privateAttachments().filter(a => a.itemId === item.id);
    if (mine.length) {
      ctx.setPrivateAttachments(ctx.privateAttachments().filter(a => a.itemId !== item.id));
      ctx.setItems(cur => cur.map(it => (it.id === item.id ? { ...it, attachments: [...it.attachments, ...mine.map(({ itemId: _itemId, ...a }) => ({ ...a, audience: 'all' as const }))] } : it)));
    }
  }

  const done: Parked = { ...parked, actionId, ...(toMeetingId ? { toMeetingId } : {}) };
  ctx.setFloor(item.id, { parked: done });
  return { ok: true, parked: done };
}

/** "Tabled to March 4, 2027. Ana and Bo return with another bid." for the item once it is parked. */
export function parkedSummary(parked: Parked): string {
  const names = listOf(parked.people.map(p => p.name));
  return `Tabled to ${longDate(parked.dueDate)}.${names ? ` ${names} ${parked.people.length === 1 ? 'returns' : 'return'} with ${asksText(parked.asks)}.` : ''}`;
}
