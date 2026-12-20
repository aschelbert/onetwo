import { describe, it, expect } from 'vitest';
import { addSpeaker, addTime, canGoToVote, currentSpeaker, endTurn, nextSpeaker, queueEmpty, removeSpeaker, secondsLeft, speakingOrder, startTurn } from '@/ux2/community/floor/queue';
import type { FloorSpeaker } from '@/ux2/community/floor/types';

const T0 = '2026-12-10T19:00:00.000Z';
const dana = { id: 'dana', name: 'Dana Ruiz', unit: '4B', kind: 'owner' as const };
const treasurer = { id: 'tre', name: 'David Chen', kind: 'board' as const };
const sam = { id: 'sam', name: 'Sam Lee', unit: '2A', kind: 'owner' as const };

/** Dana has spoken; the Treasurer and Sam are waiting for a first turn. */
function danaDone(): FloorSpeaker[] {
  let q = addSpeaker([], dana);
  q = endTurn(startTurn(q, 'dana', T0));
  q = addSpeaker(q, treasurer);
  return addSpeaker(q, sam);
}

describe('speaking queue', () => {
  it('appends in the order people ask', () => {
    const q = addSpeaker(addSpeaker([], dana), sam);
    expect(q.map(s => s.name)).toEqual(['Dana Ruiz', 'Sam Lee']);
    expect(q.every(s => s.status === 'waiting' && s.turns === 0 && !s.held)).toBe(true);
  });

  it('holds someone who has spoken while anyone waits for a first turn, turns preserved', () => {
    const q = addSpeaker(danaDone(), { ...dana, id: 'dana2' });
    const again = q.find(s => s.id === 'dana2')!;
    expect(again.held).toBe(true);
    expect(again.turns).toBe(1);
    expect(speakingOrder(q).map(s => s.id)).toEqual(['tre', 'sam', 'dana2']);
    expect(nextSpeaker(q)!.id).toBe('tre');
  });

  it('Dana comes after Sam, and is released once no first turn is waiting', () => {
    let q = addSpeaker(danaDone(), { ...dana, id: 'dana2' });
    q = endTurn(startTurn(q, 'tre', T0));
    expect(nextSpeaker(q)!.id).toBe('sam');
    expect(q.find(s => s.id === 'dana2')!.held).toBe(true);
    q = startTurn(q, 'sam', T0);
    expect(q.find(s => s.id === 'dana2')!.held).toBeUndefined();
    q = endTurn(q);
    expect(nextSpeaker(q)!.id).toBe('dana2');
  });

  it('a first-timer who joins late still goes before a second turn', () => {
    let q = endTurn(startTurn(addSpeaker([], dana), 'dana', T0));
    q = addSpeaker(q, { ...dana, id: 'dana2' });
    expect(q.find(s => s.id === 'dana2')!.held).toBeUndefined();
    q = addSpeaker(q, sam);
    expect(q.find(s => s.id === 'dana2')!.held).toBe(true);
    expect(nextSpeaker(q)!.id).toBe('sam');
  });

  it('does not add someone twice while they wait or speak', () => {
    const q = addSpeaker([], dana);
    expect(addSpeaker(q, { ...dana, name: ' dana ruiz ' })).toBe(q);
    expect(addSpeaker(startTurn(q, 'dana', T0), dana)).toHaveLength(1);
  });

  it('only one person holds the floor; starting the next ends the current turn', () => {
    let q = addSpeaker(addSpeaker([], dana), sam);
    q = startTurn(q, 'dana', T0);
    expect(currentSpeaker(q)!.id).toBe('dana');
    q = startTurn(q, 'sam', T0);
    expect(q.find(s => s.id === 'dana')).toMatchObject({ status: 'done', turns: 1 });
    expect(q.filter(s => s.status === 'speaking').map(s => s.id)).toEqual(['sam']);
  });

  it('removing takes out a waiting entry only', () => {
    const q = danaDone();
    expect(removeSpeaker(q, 'sam').map(s => s.id)).toEqual(['dana', 'tre']);
    expect(removeSpeaker(q, 'dana')).toHaveLength(3);
  });

  it('does not change the queue it is given', () => {
    const q = addSpeaker([], dana);
    const frozen = JSON.stringify(q);
    startTurn(q, 'dana', T0); addSpeaker(q, sam); endTurn(q);
    expect(JSON.stringify(q)).toBe(frozen);
  });

  it('is empty when nobody is waiting or speaking', () => {
    expect(queueEmpty([])).toBe(true);
    let q = addSpeaker([], dana);
    expect(queueEmpty(q)).toBe(false);
    q = startTurn(q, 'dana', T0);
    expect(queueEmpty(q)).toBe(false);
    expect(queueEmpty(endTurn(q))).toBe(true);
  });
});

describe('secondsLeft', () => {
  const speaking = { startedAt: T0 };
  it('counts down from the allowance', () => {
    expect(secondsLeft(speaking, 120, T0)).toBe(120);
    expect(secondsLeft(speaking, 120, '2026-12-10T19:00:45.000Z')).toBe(75);
    expect(secondsLeft(speaking, 120, '2026-12-10T19:02:00.000Z')).toBe(0);
  });
  it('never goes below zero', () => {
    expect(secondsLeft(speaking, 120, '2026-12-10T19:30:00.000Z')).toBe(0);
    expect(secondsLeft(speaking, 0, T0)).toBe(0);
  });
  it('is the whole turn before it starts, and whatever the clock says it never breaks', () => {
    expect(secondsLeft({ startedAt: 'not a time' }, 120, T0)).toBe(120);
    expect(secondsLeft({}, 90, T0)).toBe(90);
    expect(secondsLeft(null, 90, T0)).toBe(90);
  });
});

describe('addTime', () => {
  it('gives the speaker 30 more seconds', () => {
    const q = startTurn(addSpeaker([], dana), 'dana', T0);
    const at = '2026-12-10T19:01:30.000Z';
    expect(secondsLeft(q[0], 120, at)).toBe(30);
    expect(secondsLeft(addTime(q, 30, at, 120)[0], 120, at)).toBe(60);
  });
  it('counts from now once time has run out', () => {
    const q = startTurn(addSpeaker([], dana), 'dana', T0);
    const late = '2026-12-10T19:10:00.000Z';
    expect(secondsLeft(q[0], 120, late)).toBe(0);
    expect(secondsLeft(addTime(q, 30, late, 120)[0], 120, late)).toBe(30);
  });
  it('leaves people who are waiting alone', () => {
    const q = addSpeaker([], dana);
    expect(addTime(q, 30, T0, 120)).toEqual(q);
  });
});

describe('canGoToVote', () => {
  const boardVote = (over = {}) => ({ vote: { who: 'board' as const, question: 'Approve the roof contract?', threshold: 'majority_board' as const, status: 'open' as const, ...over } });
  it('waits for the queue', () => {
    const two = addSpeaker(addSpeaker([], dana), sam);
    expect(canGoToVote({}, { queue: two })).toEqual({ ok: false, reason: 'Two people are still waiting to speak.' });
    expect(canGoToVote({}, { queue: addSpeaker([], dana) })).toEqual({ ok: false, reason: 'One person is still waiting to speak.' });
    expect(canGoToVote({}, { queue: startTurn(addSpeaker([], dana), 'dana', T0) })).toEqual({ ok: false, reason: 'One person is still speaking.' });
  });
  it('a board vote needs a mover and a second', () => {
    expect(canGoToVote(boardVote(), { queue: [] })).toEqual({ ok: false, reason: 'The motion needs a mover and a second.' });
    expect(canGoToVote(boardVote({ movedBy: 'Jennifer Adams' }), { queue: [] }).ok).toBe(false);
    expect(canGoToVote(boardVote({ movedBy: 'Jennifer Adams', secondedBy: 'Thomas Baker' }), { queue: [] })).toEqual({ ok: true });
  });
  it('an item with no vote, or an owner vote, only needs the queue empty', () => {
    expect(canGoToVote({}, { queue: [] })).toEqual({ ok: true });
    expect(canGoToVote({ vote: { ...boardVote().vote, who: 'owners' } }, { queue: danaDone().filter(s => s.status === 'done') })).toEqual({ ok: true });
  });
});
