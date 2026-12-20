import { describe, it, expect } from 'vitest';
import {
  NO_QUORUM_WITHOUT_CONFLICT, builtInChairLine, canCallVote, chairLine, extendRecess, recess, recessSecondsLeft,
  recordStrawPoll, turnLength, votingMembers, votingQuorumMet, type ChairPlayContext, type FloorItem,
} from '@/lib/floor/exits';
import { addSpeaker } from '@/lib/floor/queue';
import type { ConflictDeclared, FloorSpeaker } from '@/types/floor';

const BOARD = ['Robert Mitchell', 'Jennifer Adams', 'David Chen', 'Maria Rodriguez', 'Thomas Baker'];
const table = { present: BOARD, seats: 5 };
const david: ConflictDeclared = { name: 'David Chen', title: 'Treasurer', partyType: 'a bidder' };
const item = (over: Partial<NonNullable<FloorItem['vote']>> = {}): FloorItem => ({
  vote: { who: 'board', question: 'Approve the roof contract?', movedBy: 'Jennifer Adams', secondedBy: 'Thomas Baker', rollCall: {}, ...over },
});
const empty: { queue: FloorSpeaker[] } = { queue: [] };

describe('canCallVote', () => {
  it('is ok with an empty queue, a moved and seconded motion and no conflicts', () => {
    expect(canCallVote(item(), empty, [], table)).toEqual({ ok: true });
  });
  it('waits for the queue', () => {
    const floor = { queue: addSpeaker([], { name: 'Sam Lee', kind: 'owner' }) };
    expect(canCallVote(item(), floor, [], table)).toMatchObject({ ok: false, reason: expect.stringMatching(/queue/) });
  });
  it('needs a motion, a mover and a second', () => {
    expect(canCallVote({}, empty, [], table).ok).toBe(false);
    expect(canCallVote(item({ question: '  ' }), empty, [], table).reason).toMatch(/no motion/);
    expect(canCallVote(item({ movedBy: '' }), empty, [], table).reason).toMatch(/mover/);
    expect(canCallVote(item({ secondedBy: undefined }), empty, [], table).reason).toMatch(/second/);
  });
  it('needs every declared conflict recorded on the item', () => {
    const r = canCallVote(item(), empty, [david], table);
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('Record the Treasurer as recused on this item before the vote.');
    expect(canCallVote(item({ rollCall: { 'David Chen': 'abstain' } }), empty, [david], table).ok).toBe(false);
    expect(canCallVote(item({ rollCall: { 'David Chen': 'recused' } }), empty, [david], table)).toEqual({ ok: true });
  });
  it('fails when the members without a conflict no longer make a quorum', () => {
    const three = { present: ['Robert Mitchell', 'Jennifer Adams', 'David Chen'], seats: 5 };
    expect(canCallVote(item(), empty, [], three).ok).toBe(true);
    expect(canCallVote(item({ rollCall: { 'David Chen': 'recused' } }), empty, [david], three)).toEqual({ ok: false, reason: NO_QUORUM_WITHOUT_CONFLICT });
    expect(NO_QUORUM_WITHOUT_CONFLICT).toBe('Not enough voting members without a conflict. Park or table the item.');
  });
  it('does not hold an owner vote to the board roll call', () => {
    expect(canCallVote(item({ who: 'owners' }), empty, [david], { present: [], seats: 5 })).toEqual({ ok: true });
  });
});

describe('votingMembers', () => {
  it('is the board present minus anyone with a declared conflict', () => {
    expect(votingMembers(BOARD, [david])).toEqual(['Robert Mitchell', 'Jennifer Adams', 'Maria Rodriguez', 'Thomas Baker']);
    expect(votingMembers(BOARD, [{ name: ' david chen ' }])).toHaveLength(4);
    expect(votingMembers(BOARD, [])).toEqual(BOARD);
  });
  it('recomputes quorum on that set with the meeting record\'s own rule', () => {
    expect(votingQuorumMet(table, [david])).toBe(true);
    expect(votingQuorumMet({ present: BOARD.slice(0, 3), seats: 5 }, [david])).toBe(false);
    expect(votingQuorumMet({ present: BOARD.slice(0, 3), seats: 5, quorumPct: 40 }, [david])).toBe(true);
  });
});

describe('recess', () => {
  const floor = { recessMinutes: null, recessUntil: null, restatedQuestion: 'Q?' };
  const now = '2026-12-10T19:20:00.000Z';
  it('sets when it ends', () => {
    const r = recess(floor, 10, now);
    expect(r).toMatchObject({ recessMinutes: 10, recessUntil: '2026-12-10T19:30:00.000Z', restatedQuestion: 'Q?' });
    expect(floor.recessUntil).toBeNull();
    expect(recessSecondsLeft(r, '2026-12-10T19:29:30.000Z')).toBe(30);
    expect(recessSecondsLeft(r, '2026-12-10T20:00:00.000Z')).toBe(0);
  });
  it('extends from the end, not from now', () => {
    expect(extendRecess(recess(floor, 10, now), 5)).toMatchObject({ recessMinutes: 15, recessUntil: '2026-12-10T19:35:00.000Z' });
  });
  it('does not extend a recess that was never called', () => {
    expect(extendRecess(floor, 5)).toBe(floor);
    expect(recessSecondsLeft(floor, now)).toBe(0);
  });
});

describe('recordStrawPoll', () => {
  const floor = { strawPoll: null, restatedQuestion: 'Should the board get another bid?', exit: null, queue: [] as FloorSpeaker[] };
  it('records the counts under the restated question', () => {
    const f = recordStrawPoll(floor, { for: 14, against: 6, unsure: 3 }, '2026-12-10T19:40:00.000Z');
    expect(f.strawPoll).toEqual({ question: 'Should the board get another bid?', for: 14, against: 6, unsure: 3, takenAt: '2026-12-10T19:40:00.000Z' });
  });
  it('never writes a tally or an outcome: only the straw poll changes', () => {
    const f = recordStrawPoll(floor, { for: 1, against: 2, unsure: 0, question: 'Another bid?' }, '2026-12-10T19:40:00.000Z');
    const { strawPoll: _poll, ...rest } = f;
    const { strawPoll: _was, ...before } = floor;
    expect(rest).toEqual(before);
    expect(Object.keys(f).sort()).toEqual(Object.keys(floor).sort());
    expect(f).not.toHaveProperty('tally');
    expect(f).not.toHaveProperty('outcome');
    expect(f.exit).toBeNull();
  });
  it('cleans up bad counts', () => {
    expect(recordStrawPoll(floor, { for: -2, against: 2.9, unsure: NaN }, 0).strawPoll).toMatchObject({ for: 0, against: 2, unsure: 0 });
  });
});

describe('chairLine', () => {
  const BUILT_IN = 'I can hear this matters to a lot of people. Everyone who wants to speak gets two minutes, once, before anyone speaks twice. Dana, you are first.';
  const plays = [
    { id: 'P2', moment: 'crowd_piles_on', channel: 'meeting', status: 'retired', say: 'Old line.' },
    { id: 'P1', moment: 'crowd_piles_on', channel: 'meeting', status: 'active', say: '{first_name}, you have the floor for {time}. Everyone else, one at a time.' },
    { id: 'P3', moment: 'interrupting', channel: 'call', status: 'active', say: 'A phone line.' },
  ];

  it('falls back to the built-in line when there is no play library', () => {
    expect(chairLine({ moment: 'crowd_piles_on', firstName: 'Dana' })).toBe(BUILT_IN);
    expect(chairLine({ firstName: 'Dana', plays })).toBe(BUILT_IN);
    expect(builtInChairLine('Dana')).toBe(BUILT_IN);
  });
  it('drops the last sentence when nobody is first yet, and follows the turn length', () => {
    expect(chairLine({})).toBe('I can hear this matters to a lot of people. Everyone who wants to speak gets two minutes, once, before anyone speaks twice.');
    expect(chairLine({ speakerSeconds: 90 })).toContain('gets 90 seconds, once');
    expect(turnLength(60)).toBe('one minute');
    expect(turnLength(180)).toBe('three minutes');
  });
  it('uses the first active play for the moment, slots filled', () => {
    expect(chairLine({ moment: 'crowd_piles_on', firstName: 'Dana', plays })).toBe('Dana, you have the floor for two minutes. Everyone else, one at a time.');
  });
  it('shows a gap as a prompt, never as nothing', () => {
    expect(chairLine({ moment: 'crowd_piles_on', plays })).toBe('[first name], you have the floor for two minutes. Everyone else, one at a time.');
  });
  it('falls back when no play is live for the moment on the meeting channel', () => {
    expect(chairLine({ moment: 'interrupting', firstName: 'Dana', plays })).toBe(BUILT_IN);
    expect(chairLine({ moment: 'threat_of_harm', firstName: 'Dana', plays })).toBe(BUILT_IN);
  });
  it("asks the coach's own selectPlays for the meeting channel, and its slot filler", () => {
    let asked: ChairPlayContext | null = null;
    const selectPlays = (all: typeof plays, ctx: ChairPlayContext) => { asked = ctx; return [...all].reverse(); };
    const line = chairLine({ moment: 'board_vs_board', firstName: 'Dana', plays, selectPlays, fillSlots: (t, v) => `${t} <${v.first_name}>` });
    expect(asked).toEqual({ moment: 'board_vs_board', temperature: 'heated', disputeType: 'any', step: 'cool_down', channel: 'meeting' });
    expect(line).toBe('A phone line. <Dana>');
  });
});
