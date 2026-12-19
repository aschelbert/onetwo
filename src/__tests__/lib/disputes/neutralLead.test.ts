import { describe, it, expect } from 'vitest';
import { eligibleLeads, type BoardMember } from '@/lib/disputes/neutralLead';

const board: BoardMember[] = [
  { id: 'u-pres', name: 'Pat', roleKey: 'president', unit: '1A' },
  { id: 'u-treas', name: 'Terry', roleKey: 'treasurer', unit: '2B' },
  { id: 'u-sec', name: 'Sasha', roleKey: 'secretary', unit: '3C' },
  { id: 'u-vp', name: 'Val', roleKey: 'vice_president', unit: '4D' },
  { id: 'u-mal', name: 'Morgan', roleKey: 'member_at_large', unit: '5E' },
];
const none = { partyUnits: [], partyUserIds: [], actorUserIds: [] };

describe('eligibleLeads', () => {
  it('offers everyone, in role order, when nobody is involved', () => {
    const r = eligibleLeads(board, none);
    expect(r.eligible.map(m => m.roleKey)).toEqual(['vice_president', 'secretary', 'member_at_large', 'president', 'treasurer']);
    expect(r.notOffered).toEqual([]);
    expect(r.suggestOutside).toBe(false);
  });

  it('removes a board member who is a party', () => {
    const r = eligibleLeads(board, { ...none, partyUserIds: ['u-vp'] });
    expect(r.eligible.map(m => m.id)).not.toContain('u-vp');
    expect(r.notOffered).toHaveLength(1);
    expect(r.notOffered[0].member.id).toBe('u-vp');
    expect(r.notOffered[0].reason).toBeTruthy();
  });

  it("removes anyone whose unit is a party's unit, however the unit is typed", () => {
    const r = eligibleLeads(board, { ...none, partyUnits: [' 3c '] });
    expect(r.eligible.map(m => m.id)).not.toContain('u-sec');
    expect(r.notOffered[0].reason).toContain('3C');
  });

  it('removes whoever took the action in dispute', () => {
    const r = eligibleLeads(board, { ...none, actorUserIds: ['u-treas'] });
    expect(r.eligible.map(m => m.id)).toEqual(['u-vp', 'u-sec', 'u-mal', 'u-pres']);
    expect(r.notOffered.map(n => n.member.id)).toEqual(['u-treas']);
  });

  it('gives one reason per person left out', () => {
    const r = eligibleLeads(board, { partyUnits: ['4D'], partyUserIds: ['u-vp'], actorUserIds: ['u-vp', 'u-pres'] });
    expect(r.notOffered.map(n => n.member.id).sort()).toEqual(['u-pres', 'u-vp']);
    for (const n of r.notOffered) expect(n.reason).toMatch(/\.$/);
  });

  it('does not match on a blank unit', () => {
    const r = eligibleLeads([{ id: 'u-x', name: 'No Unit', roleKey: 'secretary', unit: '' }], { ...none, partyUnits: ['', '  '] });
    expect(r.eligible.map(m => m.id)).toEqual(['u-x']);
  });

  it('puts board members without a named seat after the named seats', () => {
    const r = eligibleLeads([{ id: 'u-dir', name: 'Drew', roleKey: null }, ...board], none);
    expect(r.eligible[r.eligible.length - 1].id).toBe('u-dir');
  });

  it('suggests someone from outside when nobody is eligible', () => {
    const r = eligibleLeads(board, { partyUnits: ['5E'], partyUserIds: ['u-pres', 'u-vp'], actorUserIds: ['u-treas', 'u-sec'] });
    expect(r.eligible).toEqual([]);
    expect(r.suggestOutside).toBe(true);
    expect(r.notOffered).toHaveLength(5);
  });

  it('suggests someone from outside for a board with no members', () => {
    expect(eligibleLeads([], none)).toEqual({ eligible: [], notOffered: [], suggestOutside: true });
  });
});
