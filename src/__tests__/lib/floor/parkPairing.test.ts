import { describe, it, expect } from 'vitest';
import { parkPairing, roleKey } from '@/lib/floor/parkPairing';
import type { BoardSeat, FloorSpeaker } from '@/types/floor';

const board: BoardSeat[] = [
  { name: 'Robert Mitchell', role: 'President' },
  { name: 'Jennifer Adams', role: 'Vice President', tenantUserId: 'tu-jen' },
  { name: 'David Chen', role: 'Treasurer' },
  { name: 'Maria Rodriguez', role: 'Secretary' },
  { name: 'Thomas Baker', role: 'Member at Large' },
];
const sp = (name: string, kind: 'owner' | 'board', unit?: string): FloorSpeaker => ({ id: name, name, kind, unit, turns: 1, status: 'done' });
const speakers = [sp('David Chen', 'board'), sp('Dana Ruiz', 'owner', '4B'), sp('Sam Lee', 'owner', '2A')];

describe('parkPairing', () => {
  it('pairs the vice president with the first owner who spoke', () => {
    const r = parkPairing({ board, speakers, conflictsDeclared: [] });
    expect(r.pair).toEqual([
      { name: 'Jennifer Adams', kind: 'board', tenantUserId: 'tu-jen' },
      { name: 'Dana Ruiz', kind: 'owner', unit: '4B' },
    ]);
    expect(r.notOffered).toEqual([]);
  });

  it('passes over a declared conflict and the mover, each with a reason', () => {
    const r = parkPairing({ board, speakers, conflictsDeclared: [{ name: 'Jennifer Adams' }], movedBy: 'maria rodriguez' });
    expect(r.pair[0]).toEqual({ name: 'Thomas Baker', kind: 'board' });
    expect(r.notOffered).toEqual([
      { name: 'Jennifer Adams', reason: 'Declared a relationship on this item.' },
      { name: 'Maria Rodriguez', reason: 'Moved the motion.' },
    ]);
  });

  it('asks in role order: vice president, secretary, member at large, president, treasurer', () => {
    const order: string[] = [];
    const out: { name: string }[] = [];
    for (let i = 0; i < board.length; i++) {
      const r = parkPairing({ board: [...board].reverse(), speakers, conflictsDeclared: out });
      order.push(r.pair[0].name);
      out.push({ name: r.pair[0].name });
    }
    expect(order).toEqual(['Jennifer Adams', 'Maria Rodriguez', 'Thomas Baker', 'Robert Mitchell', 'David Chen']);
    expect(roleKey('Member at Large')).toBe('member_at_large');
    expect(roleKey('vice-president')).toBe('vice_president');
  });

  it('takes the owner who raised the concern when named', () => {
    const r = parkPairing({ board, speakers, conflictsDeclared: [], raisedBy: { name: 'Sam Lee', kind: 'owner', unit: '2A', tenantUserId: 'tu-sam' } });
    expect(r.pair[1]).toEqual({ name: 'Sam Lee', kind: 'owner', unit: '2A', tenantUserId: 'tu-sam' });
  });

  it('pairs two board members when no owner spoke', () => {
    const r = parkPairing({ board, speakers: [sp('David Chen', 'board')], conflictsDeclared: [] });
    expect(r.pair.map(p => p.name)).toEqual(['Jennifer Adams', 'Maria Rodriguez']);
    expect(r.pair.every(p => p.kind === 'board')).toBe(true);
  });

  it('offers what it can when nobody on the board is free', () => {
    const r = parkPairing({ board: board.slice(0, 1), speakers, conflictsDeclared: [{ name: 'Robert Mitchell' }] });
    expect(r.pair).toEqual([{ name: 'Dana Ruiz', kind: 'owner', unit: '4B' }]);
    expect(r.notOffered).toHaveLength(1);
  });
});
