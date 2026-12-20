import { describe, expect, it } from 'vitest';
import { assigneeOf, boardForLeads, leadChoice, memberFor, theTitle } from '@/ux2/boardroom/disputes/leads';

const board = [
  { id: 'bm1', name: 'Robert Mitchell', role: 'President', email: 'robert@example.com' },
  { id: 'bm2', name: 'Jennifer Adams', role: 'Vice President', email: 'jennifer@example.com' },
  { id: 'bm3', name: 'David Chen', role: 'Treasurer', email: 'david@example.com' },
  { id: 'bm4', name: 'Maria Rodriguez', role: 'Secretary', email: 'maria@example.com' },
];
const members = [
  { name: 'Robert Mitchell', email: 'robert@example.com', unit: '401' },
  { name: 'Jennifer Adams', email: 'jennifer@example.com', unit: '202' },
  { name: 'David Chen', email: 'david@example.com', unit: '102' },
];
const demo = boardForLeads({ live: false, board, members });

describe('boardForLeads', () => {
  it('builds the demo board with seats and units', () => {
    expect(demo.map(m => [m.id, m.roleKey, m.unit, m.title])).toEqual([
      ['bm1', 'president', '401', 'President'], ['bm2', 'vice_president', '202', 'Vice President'], ['bm3', 'treasurer', '102', 'Treasurer'], ['bm4', 'secretary', null, 'Secretary'],
    ]);
  });
  it('builds a live board from tenant_users rows that hold a seat, with tenant_users ids', () => {
    const live = boardForLeads({ live: true, board, tenantUsers: [
      { id: 'tu1', user_id: 'u1', role: 'board_member', role_key: 'vice_president', board_title: null, unit: '2A', name: 'Vee', email: 'vee@example.com' },
      { id: 'tu2', user_id: 'u2', role: 'board_member', role_key: null, board_title: 'Treasurer', unit: null, name: 'Tee', email: 'tee@example.com' },
      { id: 'tu3', user_id: 'u3', role: 'resident', role_key: null, board_title: null, unit: '3A', name: 'Olu', email: 'olu@example.com' },
      { id: 'tu4', user_id: 'u4', role: 'board_member', role_key: null, board_title: null, unit: null, name: 'No Seat', email: 'n@example.com' },
    ] });
    expect(live.map(m => [m.id, m.roleKey, m.title])).toEqual([['tu1', 'vice_president', 'Vice President'], ['tu2', 'treasurer', 'Treasurer']]);
    expect(memberFor(live, { id: 'u2' })?.id).toBe('tu2');
    expect(memberFor(live, { id: 'nobody', email: 'VEE@example.com' })?.id).toBe('tu1');
  });
});

describe('leadChoice', () => {
  it('never offers the assignee, so they are never first', () => {
    for (const m of demo) {
      const choice = leadChoice({ assignedTo: m.name, assignedRole: m.title }, '999', demo);
      expect(choice.eligible.map(x => x.id)).not.toContain(m.id);
      expect(choice.notOffered.find(n => n.member.id === m.id)?.reason).toBe('Took the action this dispute is about.');
    }
    // The Vice President leads by default; when they are the assignee the Secretary does.
    expect(leadChoice({ assignedTo: 'Robert Mitchell' }, '999', demo).eligible[0].id).toBe('bm2');
    expect(leadChoice({ assignedTo: 'Jennifer Adams' }, '999', demo).eligible[0].id).toBe('bm4');
  });
  it('resolves an action assigned to a seat to the one person holding it', () => {
    expect(assigneeOf({ assignedRole: 'Treasurer' }, demo)?.id).toBe('bm3');
    expect(leadChoice({ assignedRole: 'Vice President' }, '999', demo).eligible[0].id).toBe('bm4');
  });
  it('does not offer a member who lives in the owner\'s unit', () => {
    const choice = leadChoice({ assignedTo: 'David Chen' }, '202', demo);
    expect(choice.eligible.map(x => x.id)).toEqual(['bm4', 'bm1']);
    expect(choice.notOffered.find(n => n.member.id === 'bm2')?.reason).toContain('202');
  });
  it('says so when nobody on the board is neutral', () => {
    const one = demo.slice(0, 1);
    const choice = leadChoice({ assignedTo: 'Robert Mitchell' }, '999', one);
    expect(choice.eligible).toEqual([]);
    expect(choice.suggestOutside).toBe(true);
  });
  it('names a lead by seat, or by name without one', () => {
    expect(theTitle(demo[1])).toBe('the Vice President');
    expect(theTitle({ title: '', name: 'Sam Lee' })).toBe('Sam Lee');
  });
});
