import { describe, expect, it } from 'vitest';
import type { AgendaAttachment, AgendaItem } from '@/ux2/community/meetingRecord';
import { composeMinutes } from '@/ux2/community/meetingRecord';
import { floorLine, tabledLine } from '@/ux2/community/floor/floorMinutes';
import { VOTE_RECORDED, actionDue, askSuggestions, bringBackSteps, nextBoardMeeting, notOfferedText, parkItem, parkedSummary, suggestPair, type CaseInput, type ParkCtx, type ParkInput } from '@/ux2/community/floor/park';
import type { Concern, FloorSpeaker, ItemFloor } from '@/ux2/community/floor/types';

const board = [
  { name: 'Robert Mitchell', role: 'President' },
  { name: 'Jennifer Adams', role: 'Vice President' },
  { name: 'David Chen', role: 'Treasurer' },
  { name: 'Maria Rodriguez', role: 'Secretary' },
  { name: 'Thomas Baker', role: 'Member at Large' },
];
const boardNames = board.map(b => b.name);
const speaker = (name: string, kind: 'owner' | 'board', unit?: string): FloorSpeaker => ({ id: name, name, kind, unit, turns: 1, status: 'done' });

describe('askSuggestions', () => {
  const cases: [Concern | undefined, string[]][] = [
    ['more_bids', ['Another bid', 'All bids side by side', 'References for each bidder']],
    ['more_time', ['A short written summary for owners', 'Questions collected from owners']],
    ['more_information', ['The numbers behind it', 'What the governing documents say', 'What other buildings do']],
    ['who_decides', ['What the governing documents say', 'An opinion from counsel']],
    ['cost', ['The numbers behind it', 'A cheaper option', 'What happens if we do nothing']],
    ['fairness', ['How it has been applied so far', 'What the governing documents say']],
    ['other', ['The numbers behind it', 'A short written summary for owners']],
    [undefined, ['The numbers behind it', 'A short written summary for owners']],
  ];
  it.each(cases)('%s', (concern, asks) => { expect(askSuggestions(concern)).toEqual(asks); });
});

describe('suggestPair', () => {
  it('pairs the first eligible board member by seat with the owner who spoke first', () => {
    const p = suggestPair({ boardNames, board, queue: [speaker('Thomas Baker', 'board'), speaker('Karen Liu', 'owner', '201'), speaker('James Park', 'owner', '305')] });
    expect(p.people).toEqual([{ name: 'Jennifer Adams', kind: 'board' }, { name: 'Karen Liu', kind: 'owner', unit: '201' }]);
    expect(p.noOwner).toBe(false);
    expect(p.notOffered).toEqual([]);
  });

  it('never offers a recused treasurer who moved the motion', () => {
    const p = suggestPair({ boardNames, board, rollCall: { 'David Chen': 'recused' }, mover: 'David Chen', queue: [speaker('Karen Liu', 'owner', '201')] });
    expect(p.eligibleBoard).not.toContain('David Chen');
    expect(p.people.map(x => x.name)).not.toContain('David Chen');
    expect(p.notOffered).toEqual([{ name: 'David Chen', title: 'the Treasurer', reason: 'recused on this item' }]);
    expect(notOfferedText(p.notOffered)).toBe('Not offered: the Treasurer, recused on this item.');
  });

  it('skips the mover and anyone recused, in seat order', () => {
    const p = suggestPair({ boardNames, board, rollCall: { 'Jennifer Adams': 'recused' }, mover: 'Maria Rodriguez', queue: [] });
    expect(p.people).toEqual([{ name: 'Thomas Baker', kind: 'board' }, { name: 'Robert Mitchell', kind: 'board' }]);
    expect(p.notOffered.map(n => n.reason)).toEqual(['recused on this item', 'moved the motion']);
  });

  it('with no owner in the queue the second person is the next eligible board member', () => {
    const p = suggestPair({ boardNames, board, queue: [speaker('Thomas Baker', 'board')] });
    expect(p.people).toEqual([{ name: 'Jennifer Adams', kind: 'board' }, { name: 'Maria Rodriguez', kind: 'board' }]);
    expect(p.noOwner).toBe(true);
  });
});

describe('dates', () => {
  const meetings = [
    { id: 'a', type: 'BOARD', status: 'COMPLETED', date: '2027-01-10' },
    { id: 'now', type: 'BOARD', status: 'IN_PROGRESS', date: '2027-02-10' },
    { id: 'annual', type: 'ANNUAL', status: 'SCHEDULED', date: '2027-02-20' },
    { id: 'later', type: 'BOARD', status: 'SCHEDULED', date: '2027-04-14' },
    { id: 'next', type: 'BOARD', status: 'SCHEDULED', date: '2027-03-10' },
  ];
  it('finds the next scheduled board meeting', () => {
    expect(nextBoardMeeting(meetings, { id: 'now', date: '2027-02-10' }, '2027-02-10')?.id).toBe('next');
    expect(nextBoardMeeting(meetings.slice(0, 3), { id: 'now', date: '2027-02-10' }, '2027-02-10')).toBeUndefined();
  });
  it('makes the action due a week before, or on the day when that is under a week away', () => {
    expect(actionDue('2027-03-10', '2027-02-10')).toBe('2027-03-03');
    expect(actionDue('2027-02-14', '2027-02-10')).toBe('2027-02-14');
  });
});

function world(over: { item?: Partial<AgendaItem>; privateAtts?: AgendaAttachment[] } = {}) {
  const state = {
    items: [
      { id: 'i1', title: 'Roof contract', kind: 'decision', minutes: 'Two bids were reviewed.', attachments: [], startedAt: '2027-02-10T19:05:00Z', vote: { who: 'board', question: 'Approve the roof contract?', threshold: 'majority_board', status: 'open', openedAt: '2027-02-10T19:06:00Z', movedBy: 'David Chen', rollCall: { 'David Chen': 'for' } }, ...over.item },
      { id: 'i2', title: 'Pet policy', kind: 'discussion', minutes: '', attachments: [] },
    ] as AgendaItem[],
    floor: { i1: { slowedAt: '2027-02-10T19:10:00Z', slowedBy: 'Robert Mitchell', concern: 'more_bids', question: 'Should the board get another bid?', speakerSeconds: 120, queue: [speaker('Karen Liu', 'owner', '201'), speaker('Thomas Baker', 'board')], recessMinutes: 5 } } as Record<string, ItemFloor>,
    current: 'i1' as string | undefined,
    cases: [] as CaseInput[],
    agendas: { next: [{ id: 'n1', title: 'Call to order', kind: 'procedure', minutes: '', attachments: [] }] } as Record<string, AgendaItem[]>,
    privateAtts: over.privateAtts ?? [],
  };
  const ctx: ParkCtx = {
    meetingId: 'now',
    items: () => state.items,
    floorOf: id => state.floor[id],
    setFloor: (id, patch) => { state.floor[id] = { ...state.floor[id], ...patch }; },
    setItems: next => { state.items = next(state.items); },
    currentItemId: () => state.current,
    setCurrentItem: id => { state.current = id; },
    createCase: data => { state.cases.push(data); return `case-${state.cases.length}`; },
    agendaOf: id => state.agendas[id],
    setAgenda: (id, items) => { state.agendas[id] = items; },
    privateAttachments: () => state.privateAtts,
    setPrivateAttachments: a => { state.privateAtts = a; },
  };
  return { state, ctx };
}
const input = (over: Partial<ParkInput> = {}): ParkInput => ({
  itemId: 'i1', asks: ['Another bid', 'All bids side by side'],
  people: [{ name: 'Jennifer Adams', kind: 'board' }, { name: 'Karen Liu', kind: 'owner', unit: '201' }],
  dueDate: '2027-03-10', toMeetingId: 'next', shareAttachments: false, board, today: '2027-02-10', at: '2027-02-10T19:30:00Z', ...over,
});
const TABLED = 'Tabled to March 10, 2027. Jennifer Adams and Karen Liu to return with another bid and all bids side by side.';

describe('parkItem', () => {
  it('writes the tabled line after the secretary\'s text and records the tabling', () => {
    const { state, ctx } = world();
    const res = parkItem(ctx, input());
    expect(res.ok).toBe(true);
    expect(state.items[0].minutes).toBe(`Two bids were reviewed.\n${TABLED}`);
    expect(state.floor.i1).toMatchObject({ exit: 'parked', endedAt: '2027-02-10T19:30:00Z', parked: { asks: ['Another bid', 'All bids side by side'], dueDate: '2027-03-10', toMeetingId: 'next', actionId: 'case-1', shareAttachments: false } });
    expect(tabledLine(state.floor.i1.parked!)).toBe(TABLED);
    expect(parkedSummary(state.floor.i1.parked!)).toBe('Tabled to March 10, 2027. Jennifer Adams and Karen Liu return with another bid and all bids side by side.');
  });

  it('carries the tabling once in the minutes, and never why the room was upset', () => {
    const { state, ctx } = world();
    parkItem(ctx, input());
    const text = composeMinutes(state.items, 'Minutes', state.floor);
    expect(text.split(TABLED)).toHaveLength(2);
    expect(text).toContain('1 owner and 1 board member spoke on the question: Should the board get another bid?');
    expect(text).not.toMatch(/Vote:/);
    expect(floorLine(state.floor.i1)).toMatch(/A recess of 5 minutes was taken\. Tabled to March 10, 2027\./);
    expect(JSON.stringify(state.floor.i1)).not.toMatch(/upset|angry|heated|argu/i);
  });

  it('puts an open vote back to draft and clears the roll call and room count', () => {
    const { state, ctx } = world();
    parkItem(ctx, input());
    expect(state.items[0].vote).toMatchObject({ status: 'draft', question: 'Approve the roof contract?', movedBy: 'David Chen' });
    expect(state.items[0].vote!.rollCall).toBeUndefined();
    expect(state.items[0].vote!.roomCount).toBeUndefined();
    expect(state.items[0].vote!.result).toBeUndefined();
  });

  it('keeps a recusal when it clears the votes, and the minutes record it', () => {
    const { state, ctx } = world({ item: { vote: { who: 'board', question: 'Approve the roof contract?', threshold: 'majority_board', status: 'open', rollCall: { 'David Chen': 'recused', 'Maria Rodriguez': 'for' } } } });
    parkItem(ctx, input());
    expect(state.items[0].vote!.rollCall).toEqual({ 'David Chen': 'recused' });
    expect(composeMinutes(state.items, 'Minutes', state.floor)).toContain('David Chen was recorded as recused.');
  });

  it('refuses when the vote is already recorded, and changes nothing', () => {
    const { state, ctx } = world({ item: { vote: { who: 'board', question: 'Approve the roof contract?', threshold: 'majority_board', status: 'closed' } } });
    expect(parkItem(ctx, input())).toEqual({ ok: false, reason: VOTE_RECORDED });
    expect(state.floor.i1.parked).toBeUndefined();
    expect(state.cases).toHaveLength(0);
    expect(state.agendas.next).toHaveLength(1);
    expect(state.items[0].minutes).toBe('Two bids were reviewed.');
  });

  it('ends the item and moves the agenda on, the way Next item does', () => {
    const { state, ctx } = world();
    parkItem(ctx, input());
    expect(state.items[0].endedAt).toBe('2027-02-10T19:30:00Z');
    expect(state.items[1].startedAt).toBe('2027-02-10T19:30:00Z');
    expect(state.current).toBe('i2');
  });

  it('opens one action for the board member of the pair, with a step per ask', () => {
    const { state, ctx } = world();
    parkItem(ctx, input());
    expect(state.cases).toHaveLength(1);
    expect(state.cases[0]).toMatchObject({
      catId: 'governance', sitId: 'board-action-item', title: 'Bring back: Roof contract',
      assignedTo: 'Jennifer Adams', assignedRole: 'Vice President', dueDate: '2027-03-03', source: 'meeting', sourceId: 'now:i1',
    });
    expect(state.cases[0].notes).toContain('Karen Liu');
    expect(state.cases[0].customSteps!.map(s => s.s)).toEqual(['Get another bid', 'Get all bids side by side', 'Send it to the board before the meeting', 'Present it at the March 10, 2027 meeting']);
    expect(bringBackSteps(['A cheaper option'], '2027-03-10')).toHaveLength(3);
  });

  it('adds exactly one return item, first on the next agenda, even when called twice', () => {
    const { state, ctx } = world();
    parkItem(ctx, input());
    const again = parkItem(ctx, input());
    expect(again.ok).toBe(true);
    expect(state.agendas.next.map(i => i.title)).toEqual(['Roof contract (returns)', 'Call to order']);
    expect(state.agendas.next[0]).toMatchObject({ kind: 'decision', minutes: '', attachments: [], vote: { who: 'board', question: 'Approve the roof contract?', status: 'draft' } });
    expect(state.agendas.next[0].vote!.rollCall).toBeUndefined();
    expect(state.cases).toHaveLength(1);
    expect(state.items[0].minutes.split(TABLED)).toHaveLength(2);
  });

  it('adds no return when no meeting is scheduled', () => {
    const { state, ctx } = world();
    const res = parkItem(ctx, input({ toMeetingId: undefined, dueDate: '2027-02-24' }));
    expect(res.ok && res.parked.toMeetingId).toBeUndefined();
    expect(state.agendas.next).toHaveLength(1);
    expect(state.cases[0].dueDate).toBe('2027-02-17');
  });

  it('leaves board-only attachments alone unless the box was ticked', () => {
    const att = (id: string, itemId: string): AgendaAttachment => ({ id, itemId, name: `${id}.pdf`, source: 'upload', mode: 'frozen', audience: 'board', capturedAt: '2027-02-01', capturedBy: 'Maria Rodriguez' });
    const kept = world({ privateAtts: [att('bid-a', 'i1'), att('other', 'i2')] });
    parkItem(kept.ctx, input());
    expect(kept.state.privateAtts).toHaveLength(2);
    expect(kept.state.items[0].attachments).toHaveLength(0);

    const shared = world({ privateAtts: [att('bid-a', 'i1'), att('other', 'i2')] });
    parkItem(shared.ctx, input({ shareAttachments: true }));
    expect(shared.state.privateAtts.map(a => a.id)).toEqual(['other']);
    expect(shared.state.items[0].attachments).toEqual([expect.objectContaining({ id: 'bid-a', audience: 'all' })]);
    expect(shared.state.items[0].attachments[0].itemId).toBeUndefined();
  });

  it('needs at least one ask', () => {
    const { state, ctx } = world();
    expect(parkItem(ctx, input({ asks: [' '] })).ok).toBe(false);
    expect(state.floor.i1.parked).toBeUndefined();
  });
});
