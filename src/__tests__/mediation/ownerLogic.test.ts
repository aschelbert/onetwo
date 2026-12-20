import { describe, expect, it } from 'vitest';
import { fromRankings, moveDown, moveUp, OWN, toRankings } from '@/ux2/me/mediation/ranking';
import { asksLabel, homeChip, neighborAnswerLine, ownerTask, ownerTitle, statusLine } from '@/ux2/me/mediation/ownerCopy';
import { partyViewFrom, type RoomLike } from '@/lib/mediation/partyView';
import type { PartyView } from '@/types/mediation';

describe('ranking', () => {
  const start = ['a', 'b', 'c', 'd', OWN];
  it('moves one place, and leaves the ends where they are', () => {
    expect(moveUp(start, 'c')).toEqual(['a', 'c', 'b', 'd', OWN]);
    expect(moveDown(start, 'c')).toEqual(['a', 'b', 'd', 'c', OWN]);
    expect(moveUp(start, 'a')).toBe(start);
    expect(moveDown(start, OWN)).toBe(start);
    expect(moveDown(start, 'nope')).toBe(start);
  });
  it('keeps every issue exactly once after any sequence of moves', () => {
    let order = start;
    let seed = 7;
    for (let i = 0; i < 500; i += 1) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const id = start[seed % start.length];
      order = seed % 2 ? moveUp(order, id) : moveDown(order, id);
      expect([...order].sort()).toEqual([...start].sort());
    }
    const ranks = toRankings(order);
    expect(ranks.map(r => r.rank)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(ranks.map(r => r.issueId)).size).toBe(5);
  });
  it('reads an order back from rankings, with anything unranked after it', () => {
    expect(fromRankings(['a', 'b', 'c'], [{ issueId: 'c', rank: 1 }, { issueId: 'a', rank: 2 }])).toEqual(['c', 'a', 'b']);
    expect(fromRankings(['a', 'b'], [{ issueId: 'gone', rank: 1 }])).toEqual(['a', 'b']);
    expect(toRankings(['a', 'a', 'b'])).toEqual([{ issueId: 'a', rank: 1 }, { issueId: 'b', rank: 2 }]);
  });
});

const view = (over: Partial<PartyView> = {}): PartyView => ({
  dispute: { id: 'd1', title: 'Between Unit 4B and Unit 3B: Noise after quiet hours', step: 'hear', status: 'open', submitBy: '2026-12-25', decideBy: '2026-12-28', checkinOn: null, closedAt: null },
  mediatorName: 'Jennifer Adams', partyId: 'pa', yourUnit: '4B', otherUnit: '3B', issues: [{ id: 'i1', label: 'Noise', sortOrder: 1, own: false }],
  submission: null, canSubmit: true, otherSubmitted: false, otherSubmittedAt: null, decision: null, checkin: { due: false, answeredAt: null, holding: null }, ...over,
});
const sent = { rankings: [{ issueId: 'i1', rank: 1 }], words: 'w', goodOutcome: 'g', keepWordsPrivate: true, submittedAt: '2026-12-22T10:00:00Z' };
const decision = (over: Partial<NonNullable<PartyView['decision']>> = {}): NonNullable<PartyView['decision']> => ({
  id: 'dec', version: 1, status: 'released', releasedAt: '2026-12-27T10:00:00Z', reasonNote: 'r', lines: [{ id: 'l1', body: 'Quiet from ten', asks: 'you', dueOn: null }],
  commonGround: null, otherRankings: null, otherWords: null, yourResponse: null, otherResponse: null, ...over,
});

describe('ownerCopy', () => {
  it('takes the unit numbers out of the title', () => {
    expect(ownerTitle('Between Unit 4B and Unit 3B: Noise after quiet hours')).toBe('Noise after quiet hours');
    expect(ownerTitle('Noise after quiet hours')).toBe('Noise after quiet hours');
  });
  it('says where things stand at each point', () => {
    expect(statusLine(view())).toBe('Jennifer is acting as mediator and has three questions for you. Please answer by Dec 25.');
    expect(statusLine(view({ submission: sent }))).toBe('Your answers are in. Your neighbor has not yet answered. The decision is expected by Dec 28.');
    expect(statusLine(view({ submission: sent, otherSubmitted: true }))).toBe('Your answers are in. Your neighbor has answered. The decision is expected by Dec 28.');
    expect(statusLine(view({ submission: sent, decision: decision() }))).toBe("The mediator's decision is ready.");
    expect(statusLine(view({ decision: decision({ yourResponse: { response: 'accept', lineId: null, reason: '', createdAt: 'x' } }) }))).toBe('You accepted. Waiting for the mediator.');
    expect(statusLine(view({ decision: decision({ yourResponse: { response: 'reconsider', lineId: 'l1', reason: 'why', createdAt: 'x' } }) }))).toBe('You asked for one line to be looked at again. Waiting for the mediator.');
    const closed = { ...view().dispute, status: 'resolved' as const, step: 'closed' as const, closedAt: '2026-12-30T10:00:00Z' };
    expect(statusLine(view({ dispute: closed }))).toBe('Resolved on Dec 30. The agreement is under Documents for this unit.');
    expect(statusLine(view({ dispute: closed, checkin: { due: true, answeredAt: null, holding: null } }))).toBe('It has been a month. Is it holding?');
  });
  it('knows what is waiting on the owner, and the one chip Home shows', () => {
    expect(ownerTask(view())).toBe('answer');
    expect(ownerTask(view({ submission: sent }))).toBeNull();
    expect(ownerTask(view({ submission: sent, decision: decision() }))).toBe('decision');
    expect(ownerTask(view({ decision: decision({ yourResponse: { response: 'accept', lineId: null, reason: '', createdAt: 'x' } }) }))).toBeNull();
    expect(homeChip([view()])).toBe('A question from the mediator');
    expect(homeChip([view(), view({ submission: sent, decision: decision() })])).toBe("The mediator's decision is ready");
    expect(homeChip([view({ submission: sent })])).toBeNull();
    expect(homeChip([])).toBeNull();
  });
  it('labels who a line asks, from the reader\'s side', () => {
    expect([asksLabel('you'), asksLabel('them'), asksLabel('both')]).toEqual(['Asks of you', 'Asks of your neighbor', 'Asks of you both']);
  });
  it('never says which line the neighbor asked about, or why', () => {
    const leaky = { response: 'reconsider' as const, lineId: 'line-77', reason: 'The ten o\'clock rule', body: 'Quiet from ten', createdAt: 'x' };
    const line = neighborAnswerLine(leaky);
    expect(line).toBe('Your neighbor asked for one line to be looked at again.');
    for (const secret of ['line-77', 'ten o', 'Quiet from ten']) expect(line).not.toContain(secret);
    expect(neighborAnswerLine({ response: 'accept' })).toBe('Your neighbor accepted.');
    expect(neighborAnswerLine(null)).toBe('');
  });
  it('never uses the words an owner should not read here', () => {
    const all = [view(), view({ submission: sent }), view({ submission: sent, decision: decision() }), view({ dispute: { ...view().dispute, status: 'withdrawn', closedAt: '2026-12-30T00:00:00Z' } })].map(statusLine).join(' ');
    expect(all).not.toMatch(/dispute|case|violation|complaint|other party/i);
  });
});

describe('partyViewFrom (the demo building\'s sealing)', () => {
  const room = (): RoomLike => ({
    parties: [{ id: 'pa', tenantUserId: null, unitNumber: '4B', displayName: 'Dana Reyes' }, { id: 'pb', tenantUserId: null, unitNumber: '3B', displayName: 'Sam Ortiz' }],
    issues: [
      { id: 'i1', disputeId: 'd1', label: 'Noise', addedByPartyId: null, sortOrder: 1 }, { id: 'i2', disputeId: 'd1', label: 'Knock first', addedByPartyId: null, sortOrder: 2 },
      { id: 'ib', disputeId: 'd1', label: 'B OWN ISSUE', addedByPartyId: 'pb', sortOrder: 1000 },
    ],
    submissions: [
      { id: 'sa', disputeId: 'd1', partyId: 'pa', rankings: [{ issueId: 'i1', rank: 1 }, { issueId: 'i2', rank: 2 }], words: 'A WORDS', goodOutcome: 'A OUTCOME', keepWordsPrivate: false, submittedAt: '2026-12-22T10:00:00Z' },
      { id: 'sb', disputeId: 'd1', partyId: 'pb', rankings: [{ issueId: 'i2', rank: 1 }, { issueId: 'i1', rank: 2 }, { issueId: 'ib', rank: 3 }], words: 'B WORDS', goodOutcome: 'B OUTCOME', keepWordsPrivate: true, submittedAt: '2026-12-23T10:00:00Z' },
    ],
    decisions: [], lines: [], responses: [],
  });
  const d = { id: 'd1', title: 'Between Unit 4B and Unit 3B: Noise', step: 'trade' as const, status: 'open' as const, closedAt: null, submitBy: '2026-12-25', decideBy: '2026-12-28', checkinOn: null };
  const released = (over = {}) => ({ id: 'dec1', disputeId: 'd1', version: 1, status: 'released' as const, reasonNote: 'Fair', commonGround: ['Sleep'], shareCommonGround: true, shareRankings: false, shareWords: false, releasedAt: '2026-12-27T10:00:00Z', createdBy: 'bm2', ...over });
  const line = { id: 'l1', decisionId: 'dec1', disputeId: 'd1', body: 'Quiet from ten', asksPartyId: 'pb', dueOn: null, basis: 'BASIS NOTE', issueId: 'i1', sortOrder: 1 };

  it('before a decision: a yes or no and a date for the neighbor, and nothing else of theirs', () => {
    const a = partyViewFrom(room(), d, 'pa', 'Jennifer Adams', '2026-12-24')!;
    expect(a).toMatchObject({ otherSubmitted: true, otherSubmittedAt: '2026-12-23T10:00:00Z', canSubmit: true, decision: null, yourUnit: '4B' });
    expect(a.issues.map(i => i.id)).toEqual(['i1', 'i2']);
    for (const secret of ['B WORDS', 'B OUTCOME', 'B OWN ISSUE', 'BASIS']) expect(JSON.stringify(a)).not.toContain(secret);
    expect(partyViewFrom(room(), d, 'pb', 'J', '2026-12-24')!.issues.map(i => [i.id, i.own])).toEqual([['i1', false], ['i2', false], ['ib', true]]);
    expect(partyViewFrom(room(), d, 'stranger', 'J', '2026-12-24')).toBeNull();
  });
  it('a draft is never shown; a released decision is, without the working notes', () => {
    const r = room();
    r.decisions = [released({ status: 'draft', releasedAt: null })]; r.lines = [line];
    expect(partyViewFrom(r, d, 'pa', 'J', '2026-12-27')!.decision).toBeNull();
    r.decisions = [released()];
    const a = partyViewFrom(r, { ...d, step: 'agreement' }, 'pa', 'J', '2026-12-27')!;
    expect(a.decision).toMatchObject({ commonGround: ['Sleep'], otherRankings: null, otherWords: null, lines: [{ id: 'l1', body: 'Quiet from ten', asks: 'them', revised: false }] });
    expect(a.canSubmit).toBe(false);
    for (const secret of ['B WORDS', 'B OUTCOME', 'B OWN ISSUE', 'BASIS']) expect(JSON.stringify(a)).not.toContain(secret);
  });
  it('words cross over only when the mediator shares them and their writer did not keep them private', () => {
    const r = room();
    r.decisions = [released({ shareWords: true, shareRankings: true })]; r.lines = [line];
    const a = partyViewFrom(r, d, 'pa', 'J', '2026-12-27')!;
    expect(a.decision!.otherWords).toBeNull();
    expect(a.decision!.otherRankings!.map(x => x.label)).toEqual(['Knock first', 'Noise', 'B OWN ISSUE']);
    const b = partyViewFrom(r, d, 'pb', 'J', '2026-12-27')!;
    expect(b.decision!.otherWords).toBe('A WORDS');
    expect(JSON.stringify(b)).not.toContain('A OUTCOME');
  });
  it('the neighbor\'s answer comes only after your own, and never with their reason or the mediator\'s reply', () => {
    const r = room();
    r.decisions = [released()]; r.lines = [line];
    r.responses = [{ id: 'rb', decisionId: 'dec1', partyId: 'pb', response: 'reconsider', lineId: 'l1', reason: 'B REASON', createdAt: '2026-12-28T10:00:00Z', keptAt: '2026-12-29T10:00:00Z', keptNote: 'KEPT NOTE' }];
    const before = partyViewFrom(r, d, 'pa', 'J', '2026-12-29')!;
    expect(before.decision!.otherResponse).toBeNull();
    r.responses.push({ id: 'ra', decisionId: 'dec1', partyId: 'pa', response: 'accept', lineId: null, reason: '', createdAt: '2026-12-29T11:00:00Z' });
    const after = partyViewFrom(r, d, 'pa', 'J', '2026-12-29')!;
    expect(after.decision!.otherResponse).toEqual({ response: 'reconsider', createdAt: '2026-12-28T10:00:00Z' });
    for (const secret of ['B REASON', 'KEPT NOTE']) expect(JSON.stringify(after)).not.toContain(secret);
    expect(partyViewFrom(r, d, 'pb', 'J', '2026-12-29')!.decision!.yourResponse).toMatchObject({ keptNote: 'KEPT NOTE', reason: 'B REASON' });
  });
  it('marks the line a revision changed, and asks for the check-in a month after it closed', () => {
    const r = room();
    r.decisions = [released({ status: 'superseded' }), released({ id: 'dec2', version: 2 })];
    r.lines = [line, { ...line, id: 'l1b', decisionId: 'dec2', body: 'Quiet from eleven' }, { ...line, id: 'l2', sortOrder: 2 }, { ...line, id: 'l2b', decisionId: 'dec2', sortOrder: 2 }];
    expect(partyViewFrom(r, d, 'pa', 'J', '2026-12-29')!.decision!.lines.map(l => [l.id, l.revised])).toEqual([['l1b', true], ['l2b', false]]);
    const closed = { ...d, status: 'resolved' as const, step: 'closed' as const, closedAt: '2026-12-30T10:00:00Z', checkinOn: '2027-01-29' };
    expect(partyViewFrom(r, closed, 'pa', 'J', '2027-01-28')!.checkin).toMatchObject({ due: false });
    expect(partyViewFrom(r, closed, 'pa', 'J', '2027-01-29')!.checkin).toMatchObject({ due: true });
    r.checkins = [{ partyId: 'pb', holding: false, note: 'B CHECKIN NOTE', createdAt: '2027-01-29T10:00:00Z' }];
    const a = partyViewFrom(r, closed, 'pa', 'J', '2027-01-30')!;
    expect(a.checkin).toEqual({ due: true, answeredAt: null, holding: null });
    expect(JSON.stringify(a)).not.toContain('B CHECKIN NOTE');
  });
});
