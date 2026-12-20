import { describe, it, expect } from 'vitest';
import { eligibleMediators, type BoardMember, type MediatorContext } from '@/lib/mediation/mediators';
import { eligibleLeads } from '@/lib/disputes/neutralLead';

const board: BoardMember[] = [
  { id: 't1', name: 'Pat', unit: '1A', roleKey: 'president' },
  { id: 't2', name: 'Mel', unit: '2A', roleKey: 'treasurer' },
  { id: 't3', name: 'Sam', unit: '3b ', roleKey: 'secretary' },
  { id: 't4', name: 'Ana', unit: '4B', roleKey: 'member_at_large' },
  { id: 't5', name: 'Vic', unit: '5C', roleKey: 'vice_president' },
];
const ctx = (over: Partial<MediatorContext> = {}): MediatorContext => ({ partyUnits: ['4B', '3B'], partyUserIds: ['t4', 'tb'], openMatters: [], ...over });

describe('eligibleMediators', () => {
  it('starts from the dispute lead rule: no party, nobody living in either unit, same order', () => {
    const r = eligibleMediators(board, ctx());
    const leads = eligibleLeads(board, { partyUnits: ['4B', '3B'], partyUserIds: ['t4', 'tb'], actorUserIds: [] });
    expect(r).toEqual(leads);
    expect(r.eligible.map(m => m.id)).toEqual(['t5', 't1', 't2']);
    expect(r.notOffered.map(n => n.member.id)).toEqual(['t3', 't4']);
    expect(r.suggestOutside).toBe(false);
  });

  it('also leaves out a member who is in an open case or dispute involving either unit', () => {
    const r = eligibleMediators(board, ctx({ openMatters: [
      { kind: 'case', units: ['3B'], memberIds: ['t1'] },
      { kind: 'dispute', units: ['7C'], memberIds: ['t2'] },
    ] }));
    expect(r.eligible.map(m => m.id)).toEqual(['t5', 't2']);
    expect(r.notOffered).toContainEqual({ member: board[0], reason: 'Is in an open case involving unit 3B.' });
  });

  it('takes the opener\'s untick with the reason they typed, and infers nothing about neighbours', () => {
    const r = eligibleMediators(board, ctx({ unticked: [{ memberId: 't2', reason: 'Shares a wall with 3B' }] }));
    expect(r.eligible.map(m => m.id)).toEqual(['t5', 't1']);
    expect(r.notOffered).toContainEqual({ member: board[1], reason: 'Shares a wall with 3B' });
  });

  it('suggests an outside mediator when nobody is left, with a reason for each', () => {
    const r = eligibleMediators(board, ctx({ openMatters: [{ kind: 'dispute', units: ['4b'], memberIds: ['t1', 't2', 't5'] }] }));
    expect(r.eligible).toEqual([]);
    expect(r.notOffered).toHaveLength(5);
    expect(r.notOffered.every(n => n.reason.length > 0)).toBe(true);
    expect(r.suggestOutside).toBe(true);
  });
});
