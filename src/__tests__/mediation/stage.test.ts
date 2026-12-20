import { describe, expect, it } from 'vitest';
import { mediatorDeadline, nextFor, stageDue, stageOf, STAGE_FOR_BOARD, STAGE_NEXT } from '@/ux2/boardroom/mediation/stage';
import { issueListProblem, issueSuggestions, addIssue } from '@/ux2/boardroom/mediation/issueSuggestions';
import { disputeRows } from '@/ux2/boardroom/disputes/rows';
import { responseState } from '@/lib/mediation/responses';
import type { Dispute } from '@/types/disputes';
import type { Decision, MediationParty, PartyResponse } from '@/types/mediation';

const A: MediationParty = { id: 'pa', tenantUserId: null, unitNumber: '4B', displayName: 'Dana Reyes' };
const B: MediationParty = { id: 'pb', tenantUserId: null, unitNumber: '3B', displayName: 'Sam Ortiz' };
const d = (over: Partial<Dispute> = {}): Dispute => ({
  id: 'd1', caseId: 'c1', title: 'Between Unit 4B and Unit 3B: Noise after quiet hours', track: 'mediation', origin: 'other', originRef: null, disputeType: 'neighbor_conflicts',
  unitNumber: null, temperature: 'tense', step: 'hear', status: 'open', leadUserId: 'bm2', leadRole: 'Vice President', openedBy: 'bm1', feesPaused: false,
  legalRef: null, unknowns: [], groundRules: [], openedAt: '2026-12-20T15:00:00Z', closedAt: null, submitBy: '2026-12-25', decideBy: '2026-12-28', invitedAt: null, checkinOn: null, ...over,
});
const dec = (over: Partial<Decision> = {}): Decision => ({ id: 'dec1', disputeId: 'd1', version: 1, status: 'released', reasonNote: 'r', commonGround: [], shareCommonGround: true, shareRankings: false, shareWords: false, releasedAt: '2026-12-27T10:00:00Z', createdBy: 'bm2', ...over });
const resp = (partyId: string, response: 'accept' | 'reconsider', over: Partial<PartyResponse> = {}): PartyResponse => ({ id: `r-${partyId}`, decisionId: 'dec1', partyId, response, lineId: response === 'reconsider' ? 'l1' : null, reason: response === 'reconsider' ? 'Too early for me' : '', createdAt: '2026-12-28T10:00:00Z', ...over });
const sub = (partyId: string) => ({ partyId, submittedAt: '2026-12-22T10:00:00Z' });
const invited = { invitedAt: '2026-12-20T16:00:00Z' };

describe('stageOf', () => {
  it('reads the stage from the dispute row alone', () => {
    expect(stageOf(d())).toBe('inviting');
    expect(stageOf(d(invited))).toBe('submitting');
    expect(stageOf(d({ step: 'trade' }))).toBe('deciding');
    expect(stageOf(d({ step: 'agreement' }))).toBe('released');
    expect(stageOf(d({ step: 'closed', status: 'resolved' }))).toBe('closed');
    expect(stageOf(d({ status: 'withdrawn' }))).toBe('closed');
  });
  it('dates the stage: answers first, then the decision', () => {
    expect(stageDue(d(invited))).toBe('2026-12-25');
    expect(stageDue(d({ step: 'trade' }))).toBe('2026-12-28');
    expect(stageDue(d({ step: 'agreement' }))).toBeNull();
    expect(mediatorDeadline(d())).toEqual({ next: 'Send both invitations', due: '2026-12-20' });
    expect(mediatorDeadline(d({ step: 'trade' }))).toEqual({ next: 'Write the decision', due: '2026-12-28' });
    expect(mediatorDeadline(d({ step: 'agreement' }))).toBeNull();
  });
});

describe('nextFor', () => {
  const run = (dispute: Dispute, subs: ReturnType<typeof sub>[] = [], decision: Decision | null = null, responses: PartyResponse[] = [], today = '2026-12-22') =>
    nextFor(dispute, [A, B], subs, decision, responses, today);

  it('inviting: send both invitations', () => {
    expect(run(d())).toMatchObject({ kind: 'send_invites', sentence: 'Send both invitations.' });
  });
  it('submitting, none in', () => {
    expect(run(d(invited))).toMatchObject({ kind: 'waiting_none', sentence: 'Waiting for both. Due Dec 25.' });
  });
  it('submitting, one in: names who is in and who is not', () => {
    const n = run(d(invited), [sub('pa')]);
    expect(n).toMatchObject({ kind: 'waiting_one', sentence: 'Dana has answered. Waiting for Sam, due Dec 25.' });
    expect(n.waitingOn.map(p => p.id)).toEqual(['pb']);
  });
  it('an answer that is in counts as invited, whatever the button says', () => {
    expect(run(d(), [sub('pb')]).kind).toBe('waiting_one');
  });
  it('past the date with a side missing: more time, or close', () => {
    expect(run(d(invited), [sub('pa')], null, [], '2026-12-27')).toMatchObject({ kind: 'overdue' });
    expect(run(d(invited), [], null, [], '2026-12-26').sentence).toContain('Neither has answered');
  });
  it('deciding', () => {
    expect(run(d({ step: 'trade' }), [sub('pa'), sub('pb')])).toMatchObject({ kind: 'decide', sentence: 'Both have answered. Write the decision.' });
    expect(run(d({ step: 'trade' }), [sub('pa'), sub('pb')], dec({ status: 'draft' })).kind).toBe('decide');
  });
  it('released: waiting, a reconsider, or ready to close', () => {
    const r = d({ step: 'agreement' });
    const both = [sub('pa'), sub('pb')];
    expect(run(r, both, dec())).toMatchObject({ kind: 'answers_none', sentence: 'Waiting for both.' });
    expect(run(r, both, dec(), [resp('pa', 'accept')])).toMatchObject({ kind: 'answers_one', sentence: 'Waiting for Sam.' });
    expect(run(r, both, dec(), [resp('pb', 'reconsider')])).toMatchObject({ kind: 'reconsider', sentence: 'Sam asked you to reconsider a line.' });
    expect(run(r, both, dec(), [resp('pa', 'accept'), resp('pb', 'accept')])).toMatchObject({ kind: 'ready_to_close', sentence: 'Both accepted. Close and file.' });
  });
  it('a request the mediator kept as written is settled', () => {
    const kept = resp('pb', 'reconsider', { keptAt: '2026-12-29T10:00:00Z', keptNote: 'It stays.' });
    expect(run(d({ step: 'agreement' }), [], dec(), [kept]).kind).toBe('answers_one');
    expect(run(d({ step: 'agreement' }), [], dec(), [resp('pa', 'accept'), kept]).kind).toBe('ready_to_close');
    expect(run(d({ step: 'agreement' }), [], dec(), [resp('pa', 'reconsider', { keptAt: 'x' }), kept]).kind).toBe('stuck');
    expect(responseState(dec(), [resp('pa', 'accept'), kept], [A, B]).reconsider).toEqual([]);
  });
  it('closed: nothing to do', () => {
    expect(run(d({ step: 'closed', status: 'resolved' })).kind).toBe('closed');
  });
});

describe('issueSuggestions', () => {
  it('offers the neighbor list for a neighbor conflict and the general one otherwise', () => {
    expect(issueSuggestions({ sitId: 'neighbor-conflicts' })).toEqual([
      'Noise after quiet hours', 'Noise during the day', 'A knock on the door before any report to the board', 'Smoke or smells', 'Shared wall or floor', 'Who pays for any fix',
    ]);
    expect(issueSuggestions({ sitId: 'delinquent-accounts' })).toEqual(['What happened', 'What should change', 'Who pays for any fix', 'How the two of you raise problems next time']);
  });
  it('needs three to six', () => {
    expect(issueListProblem(['a', 'b'])).toBeTruthy();
    expect(issueListProblem(['a', 'b', 'c'])).toBeNull();
    expect(issueListProblem(['a', 'b', 'c', 'd', 'e', 'f'])).toBeNull();
    expect(issueListProblem(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toBeTruthy();
  });
  it('adds an issue once', () => {
    expect(addIssue(['Parking'], '  parking ')).toEqual(['Parking']);
    expect(addIssue(['Parking'], ' Bins  on the landing ')).toEqual(['Parking', 'Bins on the landing']);
    expect(addIssue(['Parking'], '  ')).toEqual(['Parking']);
  });
});

describe('a mediation in Current Actions', () => {
  it('shows the stage, a generic next step, the mediator and a date, and nothing an owner wrote', () => {
    const [row] = disputeRows([d(invited)], [], [], '2026-12-22');
    expect(row).toMatchObject({
      title: 'Between Unit 4B and Unit 3B: Noise after quiet hours', where: 'Waiting for both owners', next: 'Waiting for both owners',
      temperature: 'Sealed mediation', leadUserId: 'bm2', due: '2026-12-25', overdue: false, priority: 'Medium',
    });
    // The row is built from the dispute row only; no submission, decision or answer is passed in at all.
    const text = JSON.stringify({ ...row, d: undefined });
    for (const word of ['answered', 'accepted', 'reconsider', 'rank', '1 of 2']) expect(text).not.toContain(word);
    expect(Object.values(STAGE_NEXT).join(' ') + Object.values(STAGE_FOR_BOARD).join(' ')).not.toMatch(/\d/);
  });
  it('is dated by the decision once both have answered', () => {
    expect(disputeRows([d({ step: 'trade' })], [], [], '2026-12-30')[0]).toMatchObject({ where: 'With the mediator', next: 'Mediator deciding', due: '2026-12-28', overdue: true });
  });
});

describe('a sealed mediation and the board-party asks', () => {
  it('never turns a mediation into a board-party step, signature or check-in', async () => {
    const { disputeAsks } = await import('@/ux2/boardroom/disputes/rows');
    const base = { id: 'd1', tenantId: 't', caseId: null, title: 'Between Unit 4B and Unit 3B: Noise', origin: 'other', originRef: null, disputeType: 'neighbor', unitNumber: '4B', temperature: 'tense', leadUserId: 'me', leadRole: null, openedBy: null, feesPaused: false, legalRef: null, unknowns: [], groundRules: [], openedAt: '2026-12-01T00:00:00Z', closedAt: null };
    const src = { parties: [], events: [], terms: [], plans: [], agreements: [], signatures: [], invoices: [] };
    const open = { ...base, track: 'mediation', step: 'hear', status: 'open' };
    const closed = { ...base, id: 'd2', track: 'mediation', step: 'closed', status: 'resolved', checkinOn: '2026-12-10' };
    expect(disputeAsks({ id: 'me' }, { ...src, disputes: [open, closed] as never }, '2026-12-20')).toEqual([]);
    expect(disputeAsks({ id: 'me' }, { ...src, disputes: [{ ...closed, track: 'board_party' }] as never }, '2026-12-20').map(a => a.key)).toEqual(['checkin']);
  });
});
