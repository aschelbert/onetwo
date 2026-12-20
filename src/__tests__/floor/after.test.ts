import { describe, expect, it } from 'vitest';
import type { AgendaItem } from '@/ux2/community/meetingRecord';
import { afterCards, minutesFlags, minutesFor, ownersOnFloor, thankYouNote } from '@/ux2/community/floor/after';
import { tabledLine } from '@/ux2/community/floor/floorMinutes';
import type { ItemFloor, Parked } from '@/ux2/community/floor/types';

const item = (over: Partial<AgendaItem> = {}): AgendaItem => ({ id: 'i1', title: 'Roof contract', kind: 'decision', minutes: '', attachments: [], ...over });
const floor = (over: Partial<ItemFloor> = {}): ItemFloor => ({
  slowedAt: '2027-02-10T19:10:00Z', slowedBy: 'Robert Mitchell', question: 'Should the board get another bid?', speakerSeconds: 120, endedAt: '2027-02-10T19:30:00Z',
  queue: [{ id: 'a', name: 'Karen Liu', unit: '201', kind: 'owner', turns: 1, status: 'done' }, { id: 'b', name: 'Thomas Baker', kind: 'board', turns: 1, status: 'done' }, { id: 'c', name: 'James Park', unit: '305', kind: 'owner', turns: 0, status: 'waiting' }],
  ...over,
});
const parked: Parked = { asks: ['Another bid', 'References for each bidder'], people: [{ name: 'Jennifer Adams', kind: 'board' }, { name: 'Karen Liu', kind: 'owner', unit: '201' }], dueDate: '2027-03-10', toMeetingId: 'next', actionId: 'c1', shareAttachments: false };
const karen = { name: 'Karen Liu' };

describe('thankYouNote', () => {
  it('parked: the owner and the board member own bringing it back', () => {
    expect(thankYouNote(item(), floor({ parked }), karen, 'Jennifer Adams').body)
      .toBe('Karen, thank you for pressing on roof contract tonight. You and Jennifer now own bringing back another bid and references for each bidder, and it is first on the agenda on March 10, 2027.');
  });
  it('parked, to an owner who is not one of the two', () => {
    expect(thankYouNote(item(), floor({ parked: { ...parked, toMeetingId: undefined } }), { name: 'James Park' }).body)
      .toBe('James, thank you for pressing on roof contract tonight. Jennifer and Karen now own bringing back another bid and references for each bidder, and it comes back by March 10, 2027.');
  });
  it('went to a vote: the result, plainly', () => {
    const vote = { who: 'board' as const, question: 'Approve?', threshold: 'majority_board' as const, status: 'closed' as const, result: { for: 3, against: 2, abstain: 0, notVoted: 0, passed: true, closedAt: '', closedBy: '' } };
    expect(thankYouNote(item({ vote }), floor(), karen).body)
      .toBe('Karen, thank you for speaking on roof contract tonight. The board passed it, 3 to 2. If something still does not sit right, I would rather hear it from you directly than at the next meeting.');
    expect(thankYouNote(item({ vote: { ...vote, result: { ...vote.result, passed: false, for: 1, against: 4 } } }), floor(), karen).body).toContain('The board did not pass it, 1 to 4.');
  });
  it('neither: asks for ten minutes', () => {
    expect(thankYouNote(item(), floor(), karen).body)
      .toBe('Karen, thank you for raising roof contract tonight. I would like to hear more before the next meeting. When is a good time for ten minutes?');
  });
  it('has no em dashes and comes with a subject', () => {
    for (const f of [floor(), floor({ parked })]) {
      const n = thankYouNote(item(), f, karen);
      expect(n.body).not.toMatch(/—/);
      expect(n.subject).toBe("About tonight's meeting: Roof contract");
    }
  });
});

describe('afterCards', () => {
  const items = [item({ id: 'i1' }), item({ id: 'i2', title: 'Pet policy' }), item({ id: 'i3', title: 'Budget' })];
  it('returns slowed items in agenda order, and not a dismissed one', () => {
    const floors = { i3: floor(), i1: floor(), i2: floor({ followUp: { dismissedAt: '2027-02-11T09:00:00Z' } }) };
    expect(afterCards(items, floors).map(i => i.id)).toEqual(['i1', 'i3']);
    expect(afterCards(items, {})).toEqual([]);
    expect(afterCards(items, undefined)).toEqual([]);
  });
});

describe('the minutes on the card', () => {
  it('is the secretary\'s text plus the generated line', () => {
    expect(minutesFor(item({ minutes: 'Two bids were reviewed.' }), floor()))
      .toBe('Two bids were reviewed.\n1 owner and 1 board member spoke on the question: Should the board get another bid?');
  });
  it('does not flag the two people named in the tabling, and does flag a name in the secretary\'s own text', () => {
    const names = ['Jennifer Adams', 'Karen Liu', 'David Chen'];
    const tabled = tabledLine(parked);
    expect(minutesFlags(item({ minutes: `Two bids were reviewed.\n${tabled}` }), floor({ parked }), names)).toEqual([]);
    expect(minutesFlags(item({ minutes: `David was hiding the second bid.\n${tabled}` }), floor({ parked }), names)).toEqual(['David', 'hiding']);
  });
  it('lists the owners in the queue, first to speak first', () => {
    expect(ownersOnFloor(floor())).toEqual([{ name: 'Karen Liu', kind: 'owner', unit: '201' }, { name: 'James Park', kind: 'owner', unit: '305' }]);
  });
});
