import { describe, it, expect } from 'vitest';
import { minutesEntry, type MinutesItem } from '@/lib/floor/minutesEntry';
import type { BoardSeat, ConflictDeclared, FloorSpeaker, ItemFloor } from '@/types/floor';

const REMARK = 'You are hiding the cheaper bids because Keystone is your brother-in-law, you crooked liar. This whole kickback scheme stinks!';

const board: BoardSeat[] = [
  { name: 'Robert Mitchell', role: 'President' },
  { name: 'Jennifer Adams', role: 'Vice President' },
  { name: 'David Chen', role: 'Treasurer' },
];
const sp = (name: string, kind: 'owner' | 'board', over: Partial<FloorSpeaker> = {}): FloorSpeaker => ({ id: name, name, kind, turns: 1, status: 'done', ...over });
const queue: FloorSpeaker[] = [
  sp('Dana Ruiz', 'owner', { unit: '4B' }),
  sp('David Chen', 'board'),
  sp('Sam Lee', 'owner', { unit: '2A' }),
  sp('Jennifer Adams', 'board'),
  sp('Dana Ruiz', 'owner', { unit: '4B', id: 'dana-2', turns: 2 }),
  sp('Priya Shah', 'owner', { unit: '3C', turns: 0, status: 'waiting' }),
];
const david: ConflictDeclared = { name: 'David Chen', title: 'Treasurer', partyType: 'a bidder' };

const floor = (over: Partial<ItemFloor> = {}): ItemFloor => ({
  meetingId: 'm1', itemId: 'it_roof', tenantId: 't1', slowedAt: '2026-12-10T19:10:00Z', slowedBy: null,
  originalRemark: REMARK, restatedQuestion: 'Should the board get another bid before it votes on the roof contract?',
  speakerSeconds: 120, queue, recessMinutes: 10, recessUntil: '2026-12-10T19:30:00Z', resumePlan: 'queue',
  strawPoll: null, exit: null, parkedAsks: [], parkedPeople: [], parkedToMeetingId: null, parkedDue: null, followups: [],
  createdAt: '2026-12-10T19:10:00Z', updatedAt: '2026-12-10T19:10:00Z', ...over,
});
const result = (passed: boolean, f: number, a: number, ab = 0) => ({ for: f, against: a, abstain: ab, notVoted: 0, passed, closedAt: '2026-12-10T19:50:00Z', closedBy: 'Maria Rodriguez' });
const roof: MinutesItem = { n: 4, title: 'Roof contract' };

describe('minutesEntry', () => {
  it('records who spoke as counts and seats, each disclosure, and a passed vote', () => {
    const text = minutesEntry({ ...roof, vote: { result: result(true, 3, 1) } }, floor({ exit: 'vote', strawPoll: { question: 'Another bid?', for: 14, against: 6, unsure: 3, takenAt: 'x' } }), [david], board);
    expect(text).toBe(
      'Item 4, Roof contract. Two owners, the Treasurer and the Vice President spoke. '
      + 'The Treasurer disclosed a relationship with a bidder. '
      + 'A non-binding straw poll was taken. '
      + 'The motion passed: 3 for, 1 against. The Treasurer did not vote because of the disclosed relationship.',
    );
  });

  it('records a failed vote with its tally', () => {
    const text = minutesEntry({ ...roof, vote: { result: result(false, 1, 3, 1) } }, floor({ exit: 'vote' }), [], board);
    expect(text).toContain('The motion failed: 1 for, 3 against, 1 abstaining.');
    expect(text).not.toContain('disclosed');
  });

  it('records a tabled item with who returns with what', () => {
    const text = minutesEntry(roof, floor({
      exit: 'parked', parkedDue: '2027-01-14',
      parkedPeople: [{ name: 'Jennifer Adams', kind: 'board' }, { name: 'Dana Ruiz', kind: 'owner', unit: '4B' }],
      parkedAsks: ['a third bid.', 'the reserve balance after the work'],
    }), [], board);
    expect(text).toContain('Tabled to Thursday, January 14, 2027. Jennifer Adams and Dana Ruiz (Unit 4B) to return with a third bid and the reserve balance after the work.');
  });

  it('names no owner unless they were given work', () => {
    const voted = minutesEntry({ ...roof, vote: { result: result(true, 3, 1) } }, floor({ exit: 'vote' }), [david], board);
    for (const name of ['Dana', 'Ruiz', 'Sam', 'Lee', 'Priya', '4B', '2A']) expect(voted).not.toContain(name);
    expect(voted).not.toMatch(/David|Chen|Jennifer|Adams/);
  });

  it('says only that a straw poll was taken: no question, no counts', () => {
    const text = minutesEntry(roof, floor({ strawPoll: { question: 'Zebra question?', for: 14, against: 6, unsure: 3, takenAt: 'x' } }), [], board);
    expect(text).toContain('A non-binding straw poll was taken.');
    expect(text).not.toMatch(/Zebra|14|\b6\b/);
  });

  it('contains none of the words of an inflammatory remark', () => {
    const entries = [
      minutesEntry({ ...roof, vote: { result: result(true, 3, 1) } }, floor({ exit: 'vote' }), [david], board),
      minutesEntry(roof, floor({ exit: 'parked', parkedDue: '2027-01-14', parkedPeople: [{ name: 'Dana Ruiz', kind: 'owner', unit: '4B' }], parkedAsks: ['a third bid'] }), [david], board),
      minutesEntry(roof, floor({ exit: 'resolved' }), [], board),
      minutesEntry(roof, floor(), [], board),
    ];
    // Words the neutral text may share with any sentence in English.
    const plain = new Set(['the', 'is', 'a', 'are', 'you', 'this', 'because', 'your', 'whole']);
    const words = REMARK.toLowerCase().match(/[a-z-]+/g)!.filter(w => !plain.has(w));
    expect(words).toEqual(expect.arrayContaining(['hiding', 'keystone', 'brother-in-law', 'crooked', 'liar', 'kickback', 'bids']));
    for (const text of entries) {
      for (const w of words) expect(text.toLowerCase()).not.toMatch(new RegExp(`(^|[^a-z])${w}([^a-z]|$)`));
    }
  });

  it('is the same whatever order people spoke in', () => {
    const a = minutesEntry(roof, floor({ exit: 'resolved' }), [david], board);
    const b = minutesEntry(roof, floor({ exit: 'resolved', queue: [...queue].reverse() }), [david], board);
    expect(a).toBe(b);
    expect(a).toContain('Settled in discussion; no vote was taken.');
  });

  it('counts a board member with no known seat without naming them', () => {
    const text = minutesEntry(roof, floor({ queue: [sp('Thomas Baker', 'board'), sp('David Chen', 'board')] }), [{ name: 'Thomas Baker' }], board);
    expect(text).toBe('Item 4, Roof contract. The Treasurer and one other board member spoke. A board member disclosed a relationship with a party to this item.');
  });

  it('says nothing about speakers when nobody spoke', () => {
    expect(minutesEntry(roof, floor({ queue: [] }), [], board)).toBe('Item 4, Roof contract.');
  });
});
