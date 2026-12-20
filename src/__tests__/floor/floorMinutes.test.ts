import { describe, it, expect } from 'vitest';
import { floorLine } from '@/ux2/community/floor/floorMinutes';
import { composeMinutes, type AgendaItem } from '@/ux2/community/meetingRecord';
import type { FloorSpeaker, ItemFloor } from '@/ux2/community/floor/types';

const sp = (name: string, kind: 'owner' | 'board', over: Partial<FloorSpeaker> = {}): FloorSpeaker => ({ id: name, name, kind, turns: 1, status: 'done', ...over });
const queue: FloorSpeaker[] = [
  sp('Dana Ruiz', 'owner', { unit: '4B' }),
  sp('David Chen', 'board'),
  sp('Sam Lee', 'owner', { unit: '2A' }),
  sp('Dana Ruiz', 'owner', { unit: '4B', id: 'dana-2', turns: 2 }),
  sp('Priya Shah', 'owner', { unit: '3C', turns: 0, status: 'waiting' }),
];
const question = 'Should the board get another bid before it decides on roof contract?';
const floor = (over: Partial<ItemFloor> = {}): ItemFloor => ({ slowedAt: '2026-12-10T19:10:00Z', slowedBy: 'Robert Mitchell', question, speakerSeconds: 120, queue, ...over });

describe('floorLine', () => {
  it('counts who spoke on the question, each person once', () => {
    expect(floorLine(floor())).toBe(`2 owners and 1 board member spoke on the question: ${question}`);
  });
  it('omits a side with nobody', () => {
    expect(floorLine(floor({ queue: [sp('Dana Ruiz', 'owner')] }))).toBe(`1 owner spoke on the question: ${question}`);
    expect(floorLine(floor({ queue: [sp('David Chen', 'board'), sp('Maria Rodriguez', 'board')] }))).toBe(`2 board members spoke on the question: ${question}`);
  });
  it('ends the sentence when the question does not', () => {
    expect(floorLine(floor({ question: 'The roof contract', queue: [sp('Dana Ruiz', 'owner')] }))).toBe('1 owner spoke on the question: The roof contract.');
  });
  it('adds a recess and a straw poll, and nothing else', () => {
    const text = floorLine(floor({ recessMinutes: 10, strawPoll: { question: 'Zebra?', for: 14, against: 6, unsure: 3, takenAt: 'x' } }));
    expect(text).toBe(`2 owners and 1 board member spoke on the question: ${question} A recess of 10 minutes was taken. A non-binding straw poll was taken.`);
    expect(text).not.toMatch(/Zebra|14/);
  });
  it('says nothing when nothing happened', () => {
    expect(floorLine(floor({ queue: [] }))).toBe('');
    expect(floorLine(floor({ queue: [sp('Priya Shah', 'owner', { turns: 0, status: 'waiting' })] }))).toBe('');
  });
  it('never includes a speaker’s name or unit, or who slowed the item', () => {
    const text = floorLine(floor({ recessMinutes: 5, strawPoll: { question, for: 1, against: 1, unsure: 1, takenAt: 'x' } }));
    for (const w of ['Dana', 'Ruiz', 'David', 'Chen', 'Sam', 'Lee', 'Priya', 'Shah', '4B', '2A', '3C', 'Robert', 'Mitchell']) expect(text).not.toContain(w);
  });
  it('is the same whatever order people spoke in', () => {
    expect(floorLine(floor({ queue: [...queue].reverse() }))).toBe(floorLine(floor()));
  });
});

describe('composeMinutes with a floor record', () => {
  const result = { for: 3, against: 1, abstain: 0, notVoted: 0, passed: true, closedAt: '2026-12-10T19:50:00Z', closedBy: 'Maria Rodriguez' };
  const items: AgendaItem[] = [
    { id: 'i1', title: 'Call to order', kind: 'procedure', minutes: 'Called to order at 7:00.', attachments: [] },
    { id: 'i2', title: 'Roof contract', kind: 'decision', minutes: 'The board reviewed two bids.', attachments: [], vote: { who: 'board', question: 'Approve the roof contract?', threshold: 'majority_board', status: 'closed', result } },
  ];
  it('puts the neutral line after the secretary’s text and before the vote', () => {
    const text = composeMinutes(items, 'Board meeting', { i2: floor({ exit: 'vote', endedAt: '2026-12-10T19:45:00Z', recessMinutes: 5 }) });
    expect(text).toContain(`2. Roof contract\nThe board reviewed two bids.\n2 owners and 1 board member spoke on the question: ${question} A recess of 5 minutes was taken.\nVote: Passed: 3 for, 1 against.`);
    for (const w of ['Dana', 'Ruiz', 'Chen', 'Sam Lee', 'Priya', '4B']) expect(text).not.toContain(w);
  });
  it('leaves out an item still on the floor, and is unchanged with no floor records', () => {
    const plain = composeMinutes(items, 'Board meeting');
    expect(composeMinutes(items, 'Board meeting', { i2: floor() })).toBe(plain);
    expect(composeMinutes(items, 'Board meeting', {})).toBe(plain);
    expect(plain).not.toContain('spoke on the question');
  });
});
