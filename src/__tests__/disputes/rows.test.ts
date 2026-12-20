import { describe, expect, it } from 'vitest';
import { disputeRows } from '@/ux2/boardroom/disputes/rows';
import type { Dispute, DisputeParty } from '@/types/disputes';
import type { CaseTrackerCase } from '@/types/issues';

const dispute = (over: Partial<Dispute>): Dispute => ({
  id: 'd1', caseId: 'c1', title: 'Unit 4B disputes the late fee', track: 'board_party', origin: 'call', originRef: null, disputeType: 'delinquent_accounts',
  unitNumber: '4B', temperature: 'tense', step: 'hear', status: 'open', leadUserId: 'bm2', leadRole: 'Vice President', openedBy: 'bm3', feesPaused: true,
  legalRef: null, unknowns: [], groundRules: [], openedAt: '2026-12-10T15:00:00Z', closedAt: null, ...over,
});
const party = (disputeId: string, side: 'owner' | 'board', positionText = ''): DisputeParty => ({ id: `${disputeId}-${side}`, disputeId, side, tenantUserId: null, unitNumber: null, displayName: side === 'owner' ? 'Dana Reyes' : 'The board', positionText, interests: [], summaryText: null, summarySentAt: null, confirmedAt: null, correctionText: null });
const cases = [{ id: 'c1', unit: '4B' } as CaseTrackerCase];

describe('disputeRows', () => {
  it('describes an open dispute the way Current Actions lists it', () => {
    const [r] = disputeRows([dispute({})], [party('d1', 'owner'), party('d1', 'board')], cases, '2026-12-11');
    expect(r).toMatchObject({
      title: 'Unit 4B disputes the late fee', note: 'c1 · Unit 4B', where: 'Step 2 of 5 · Hear both sides', temperature: 'Tense',
      next: "Hear Dana's side", leadUserId: 'bm2', due: '2026-12-13', overdue: false, priority: 'Medium',
    });
    expect(r.c?.id).toBe('c1');
  });
  it('leaves out closed disputes', () => {
    expect(disputeRows([dispute({ status: 'resolved' }), dispute({ id: 'd2', status: 'withdrawn' })], [], cases, '2026-12-11')).toEqual([]);
  });
  it('ranks heated and hostile disputes High, and puts an overdue step first', () => {
    const rows = disputeRows([
      dispute({ id: 'calm', temperature: 'calm' }),
      dispute({ id: 'hot', temperature: 'hostile', step: 'cool_down' }),
      dispute({ id: 'late', temperature: 'tense', openedAt: '2026-12-01T10:00:00Z' }),
    ], [], cases, '2026-12-11');
    expect(rows.map(r => [r.d.id, r.priority, r.overdue])).toEqual([['late', 'Medium', true], ['hot', 'High', false], ['calm', 'Medium', false]]);
    expect(rows[1].next).toBe('Send the cooling-off note');
  });
  it('moves on to confirming once both sides are written down', () => {
    const [r] = disputeRows([dispute({ step: 'confirm' })], [party('d1', 'owner', 'a'), party('d1', 'board', 'b')], cases, '2026-12-11');
    expect(r.where).toBe('Step 3 of 5 · Confirm what we heard');
    expect(r.next).toBe('Confirm what you heard with Dana');
  });
});
