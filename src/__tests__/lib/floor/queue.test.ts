import { describe, it, expect } from 'vitest';
import { addSpeaker, currentSpeaker, endTurn, nextSpeaker, queueEmpty, removeSpeaker, secondsLeft, speakingOrder, startTurn } from '@/lib/floor/queue';
import type { FloorSpeaker } from '@/types/floor';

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

  it('matches people by account when both have one', () => {
    let q = addSpeaker([], { name: 'D. Ruiz', kind: 'owner', tenantUserId: 'tu1', id: 'a' });
    q = endTurn(startTurn(q, 'a', T0));
    q = addSpeaker(q, sam);
    q = addSpeaker(q, { name: 'Dana Ruiz', kind: 'owner', tenantUserId: 'tu1', id: 'b' });
    expect(q.find(s => s.id === 'b')).toMatchObject({ turns: 1, held: true });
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
  it('never goes above the allowance, whatever the clocks say', () => {
    expect(secondsLeft(speaking, 120, '2026-12-10T18:59:00.000Z')).toBe(120);
    expect(secondsLeft({ startedAt: 'not a time' }, 120, T0)).toBe(120);
    expect(secondsLeft({}, 90, T0)).toBe(90);
    expect(secondsLeft(null, 90, T0)).toBe(90);
  });
});
