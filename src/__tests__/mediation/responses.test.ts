import { describe, it, expect } from 'vitest';
import { nextVersion, responseState } from '@/lib/mediation/responses';
import type { Decision, DecisionLine, MediationParty, PartyResponse } from '@/types/mediation';

const parties: MediationParty[] = [
  { id: 'pa', tenantUserId: 'ta', unitNumber: '4B', displayName: 'Ana' },
  { id: 'pb', tenantUserId: 'tb', unitNumber: '3B', displayName: 'Ben' },
];
const decision = (over: Partial<Decision> = {}): Decision => ({
  id: 'd1', disputeId: 'x', version: 1, status: 'released', reasonNote: 'Thank you both.', commonGround: ['Quiet evenings'],
  shareCommonGround: true, shareRankings: false, shareWords: false, releasedAt: '2026-12-20T10:00:00.000Z', createdBy: 'tm', ...over,
});
const line = (id: string, sortOrder: number, over: Partial<DecisionLine> = {}): DecisionLine => ({
  id, decisionId: 'd1', disputeId: 'x', body: `Line ${id}`, asksPartyId: null, dueOn: null, basis: 'note', issueId: null, sortOrder, ...over,
});
const resp = (partyId: string, response: 'accept' | 'reconsider', over: Partial<PartyResponse> = {}): PartyResponse => ({
  id: `r-${partyId}`, decisionId: 'd1', partyId, response, lineId: null, reason: '', createdAt: '2026-12-21T10:00:00.000Z', ...over,
});

describe('responseState', () => {
  it('waits for both, then one, then is ready to close', () => {
    expect(responseState(decision(), [], parties)).toMatchObject({ state: 'waiting_both', waitingOn: ['pa', 'pb'], suggestEscalation: false });
    expect(responseState(decision(), [resp('pa', 'accept')], parties)).toMatchObject({ state: 'waiting_one', waitingOn: ['pb'] });
    expect(responseState(decision(), [resp('pa', 'accept'), resp('pb', 'accept')], parties)).toMatchObject({ state: 'ready_to_close', waitingOn: [] });
  });

  it('turns to revise on any reconsider, with the line and the reason', () => {
    const s = responseState(decision(), [resp('pb', 'reconsider', { lineId: 'l2', reason: '10pm is too early on Saturdays' })], parties);
    expect(s.state).toBe('revise');
    expect(s.reconsider).toEqual([{ partyId: 'pb', lineId: 'l2', reason: '10pm is too early on Saturdays' }]);
    expect(responseState(decision(), [resp('pa', 'accept'), resp('pb', 'reconsider', { lineId: 'l2', reason: 'why' })], parties).state).toBe('revise');
  });

  it('ignores answers to an earlier version', () => {
    const v2 = decision({ id: 'd2', version: 2 });
    expect(responseState(v2, [resp('pa', 'accept'), resp('pb', 'accept')], parties).state).toBe('waiting_both');
  });

  it('suggests escalation after two revisions, unless both accepted', () => {
    const v3 = decision({ id: 'd3', version: 3 });
    expect(responseState(decision({ version: 2 }), [], parties).suggestEscalation).toBe(false);
    expect(responseState(v3, [], parties).suggestEscalation).toBe(true);
    expect(responseState(v3, [resp('pa', 'reconsider', { decisionId: 'd3', lineId: 'l1', reason: 'r' })], parties)).toMatchObject({ state: 'revise', suggestEscalation: true });
    expect(responseState(v3, [resp('pa', 'accept', { decisionId: 'd3' }), resp('pb', 'accept', { decisionId: 'd3' })], parties).suggestEscalation).toBe(false);
  });
});

describe('nextVersion', () => {
  const lines = [line('l2', 2), line('l1', 1, { asksPartyId: 'pa' }), line('other', 1, { decisionId: 'zzz' })];
  let n = 0;
  const opts = { now: new Date('2026-12-22T09:00:00.000Z'), newId: () => `new-${++n}` };

  it('issues version n+1 as released and supersedes the old one', () => {
    n = 0;
    const next = nextVersion(decision(), lines, { id: 'l2', body: 'Weekend music: off by 11pm' }, opts);
    expect(next.superseded).toMatchObject({ id: 'd1', version: 1, status: 'superseded' });
    expect(next.decision).toMatchObject({ id: 'new-1', version: 2, status: 'released', releasedAt: '2026-12-22T09:00:00.000Z', reasonNote: 'Thank you both.' });
  });

  it('carries the lines over in order with new ids, changing only the edited one', () => {
    n = 0;
    const next = nextVersion(decision(), lines, { id: 'l2', body: 'Weekend music: off by 11pm', dueOn: '2027-01-15' }, opts);
    expect(next.lines).toEqual([
      { ...line('l1', 1, { asksPartyId: 'pa' }), id: 'new-2', decisionId: 'new-1' },
      { ...line('l2', 2), id: 'new-3', decisionId: 'new-1', body: 'Weekend music: off by 11pm', dueOn: '2027-01-15' },
    ]);
  });

  it('means both must answer again', () => {
    n = 0;
    const next = nextVersion(decision(), lines, { id: 'l2', body: 'Changed' }, opts);
    const old = [resp('pa', 'accept'), resp('pb', 'reconsider', { lineId: 'l2', reason: 'r' })];
    expect(responseState(next.decision, old, parties)).toMatchObject({ state: 'waiting_both', waitingOn: ['pa', 'pb'] });
  });

  it('refuses a draft, a line from elsewhere and an unfinished line', () => {
    expect(() => nextVersion(decision({ status: 'draft' }), lines, { id: 'l2' })).toThrow();
    expect(() => nextVersion(decision(), lines, { id: 'other' })).toThrow();
    expect(() => nextVersion(decision(), lines, { id: 'l2', body: 'Weekend music: [your call]' })).toThrow();
  });
});
