import { describe, it, expect } from 'vitest';
import { eligibleMediators, type BoardMember, type MediatorContext } from '@/lib/mediation/mediators';

const board: BoardMember[] = [
  { id: 't1', userId: 'u1', name: 'Pat', unit: '1A', roleKey: 'president' },
  { id: 't2', userId: 'u2', name: 'Mel', unit: '2A', roleKey: 'treasurer' },
  { id: 't3', userId: 'u3', name: 'Sam', unit: '3b ', roleKey: 'secretary' },
  { id: 't4', userId: 'u4', name: 'Ana', unit: '4B', roleKey: 'member_at_large' },
];
const ctx = (over: Partial<MediatorContext> = {}): MediatorContext => ({ partyUnits: ['4B', '3B'], partyUserIds: ['t4', 'tb'], openMatters: [], ...over });

describe('eligibleMediators', () => {
  it('does not offer a party, or anyone living in either unit', () => {
    const r = eligibleMediators(board, ctx());
    expect(r.eligible.map(m => m.id)).toEqual(['t1', 't2']);
    expect(r.notOffered).toEqual([
      { member: board[2], reason: 'Lives in 3B' },
      { member: board[3], reason: 'Is one of the two owners' },
    ]);
    expect(r.suggestOutside).toBe(false);
  });

  it('matches a party by sign-in as well as by seat', () => {
    const r = eligibleMediators(board, ctx({ partyUnits: [], partyUserIds: ['u1'] }));
    expect(r.notOffered).toEqual([{ member: board[0], reason: 'Is one of the two owners' }]);
  });

  it('does not offer a member who is in an open case or dispute involving either unit', () => {
    const r = eligibleMediators(board, ctx({ openMatters: [
      { kind: 'case', units: ['3B'], memberIds: ['t1'] },
      { kind: 'dispute', units: ['7C'], memberIds: ['t2'] },
    ] }));
    expect(r.eligible.map(m => m.id)).toEqual(['t2']);
    expect(r.notOffered[0]).toEqual({ member: board[0], reason: 'Is in an open case involving 3B' });
  });

  it('takes the opener\'s untick with the reason they typed, and infers nothing about neighbours', () => {
    const r = eligibleMediators(board, ctx({ unticked: [{ memberId: 't2', reason: 'Shares a wall with 3B' }] }));
    expect(r.eligible.map(m => m.id)).toEqual(['t1']);
    expect(r.notOffered).toContainEqual({ member: board[1], reason: 'Shares a wall with 3B' });
  });

  it('suggests an outside mediator when nobody is left', () => {
    const r = eligibleMediators(board, ctx({ openMatters: [{ kind: 'dispute', units: ['4b'], memberIds: ['t1', 't2'] }] }));
    expect(r.eligible).toEqual([]);
    expect(r.notOffered).toHaveLength(4);
    expect(r.notOffered.every(n => n.reason.length > 0)).toBe(true);
    expect(r.suggestOutside).toBe(true);
  });
});
