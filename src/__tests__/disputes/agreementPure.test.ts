import { describe, expect, it } from 'vitest';
import { buildSummary, checkSummary, interestLine, KEEP_OUT } from '@/ux2/boardroom/disputes/summary';
import { addMonths, buildBody, canonical, hashBody, planAmounts, planSentence, signatureState, signRefusal } from '@/ux2/boardroom/disputes/agreement';
import { followThrough, followThroughPlan } from '@/ux2/boardroom/disputes/followThrough';
import { checkinDue, checkinState, notHolding } from '@/ux2/boardroom/disputes/checkin';
import { isFeePaused, planCurrent, planProgress } from '@/ux2/boardroom/disputes/feePause';
import { promiseRows, disputeAsks } from '@/ux2/boardroom/disputes/rows';
import { NEEDS_ONE, NEEDS_VOTE, NEEDS_WHO_WHEN, newDraft, reviewBlock, toAgreed } from '@/ux2/boardroom/disputes/trade';
import { ownerConcernOf, ownerConcerns } from '@/ux2/me/disputes/ownerView';
import type { Dispute, DisputeAgreement, DisputeParty, DisputeSignature, DisputeTerm, PaymentPlan } from '@/types/disputes';

const term = (over: Partial<DisputeTerm>): DisputeTerm => ({
  id: 't', disputeId: 'd1', kind: 'agreed', body: '', ownerSide: null, ownerUserId: null, ownerRole: null, dueOn: null, status: 'proposed', sortOrder: 0,
  termType: 'other', data: {}, doneAt: null, proofRef: null, ...over,
});
const MIXED: DisputeTerm[] = [
  term({ id: 'h1', termType: 'held', body: 'The amount charged is the same for all 24 units', sortOrder: 0 }),
  term({ id: 'p1', termType: 'payment_plan', body: 'Unit 4B pays $370 a month for 5 months, January through May.', ownerSide: 'owner', data: { total: 1850, months: 5, first_due: '2027-01-15', invoice_id: 'inv1', when: 'date' }, sortOrder: 3 }),
  term({ id: 'f1', termType: 'fee_waiver', body: 'The $25 late fee is removed.', ownerSide: 'board', ownerUserId: 'bm3', ownerRole: 'Treasurer', data: { unit: '4B', fee_index: 0, amount: 25, when: 'signing' }, sortOrder: 1 }),
  term({ id: 's1', termType: 'document_share', body: 'Send the ledger for 2026', ownerSide: 'board', ownerUserId: 'bm3', ownerRole: 'Treasurer', dueOn: '2027-01-05', data: { when: 'date' }, sortOrder: 2 }),
  term({ id: 'n1', termType: 'notice_practice', body: 'Late notices go by email and by mail', ownerSide: 'board', ownerUserId: 'bm2', ownerRole: 'Vice President', data: { bring: true, when: 'meeting' }, sortOrder: 4 }),
];
const OWNER = { displayName: 'Dana Reyes' };

describe('summary', () => {
  it('says back what was heard, one sentence a line, at most five', () => {
    const lines = buildSummary({ positionText: 'I never got the notice. And the fee is unfair.', interests: ['Feels singled out', 'Worried it will happen again', 'Hard to pay it all at once', 'Time to pay', 'Respect'] });
    expect(lines).toEqual([
      'You said: “I never got the notice.”', 'That felt like singled out.', 'You worry it will happen again.', 'It is hard to pay it all at once.', 'It matters to you that time to pay.',
    ]);
    expect(interestLine('')).toBe('');
  });
  it("flags a line that carries the board's position, by whole word", () => {
    expect(checkSummary(['You said the bylaws are unclear.', 'You must pay.', 'It matters to you that you are heard.', 'You were overruled.'])).toEqual([KEEP_OUT, KEEP_OUT, null, null]);
    expect(checkSummary(['The policy says so', 'You owe it', 'That is the rule'])).toEqual([KEEP_OUT, KEEP_OUT, KEEP_OUT]);
  });
});

describe('agreement', () => {
  it('splits a total to the cent, the last payment taking the remainder', () => {
    expect(planAmounts(1850, 5)).toEqual([370, 370, 370, 370, 370]);
    expect(planAmounts(1850, 6)).toEqual([308.33, 308.33, 308.33, 308.33, 308.33, 308.35]);
    expect(planSentence('4B', 1850, 5, '2027-01-15')).toBe('Unit 4B pays $370 a month for 5 months, January through May.');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
  });
  it('puts held lines first, then the traded ones by date', () => {
    const body = buildBody(MIXED, OWNER);
    expect(body.map(l => l.held)).toEqual([true, false, false, false, false]);
    expect(body.map(l => l.when)).toEqual(['', 'On signing', 'By Jan 5', 'From Jan 15', 'Next board meeting']);
    expect(body.map(l => l.who)).toEqual(['', 'Treasurer', 'Treasurer', 'Dana', 'Vice President']);
  });
  it('hashes the same lines the same way whatever the key order', async () => {
    const a = [{ text: 'A', who: 'Dana', when: 'On signing', held: false }];
    const b = [{ held: false, when: 'On signing', who: 'Dana', text: 'A' }];
    expect(canonical(a)).toBe('[{"held":false,"text":"A","when":"On signing","who":"Dana"}]');
    expect(await hashBody(a)).toBe(await hashBody(b));
    expect(await hashBody(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashBody(a)).not.toBe(await hashBody([{ ...a[0], text: 'B' }]));
  });
  it('refuses a signature against lines that have changed', () => {
    const a = { status: 'sent' as const, bodyHash: 'abc' };
    expect(signRefusal(a, 'abc', 'Dana Reyes')).toBeNull();
    expect(signRefusal(a, 'old', 'Dana Reyes')).toBe('changed');
    expect(signRefusal({ ...a, status: 'void' }, 'abc', 'Dana Reyes')).toBe('changed');
    expect(signRefusal(a, 'abc', '  ')).toBe('name');
  });
  it('counts only signatures on the current lines', () => {
    const a = { id: 'a1', bodyHash: 'h2', boardSignaturesRequired: 2 };
    const sig = (over: Partial<DisputeSignature>): DisputeSignature => ({ id: 'x', agreementId: 'a1', disputeId: 'd1', signerKind: 'board', partyId: null, tenantUserId: 'bm1', typedName: 'N', bodyHash: 'h2', onPaper: false, signedAt: '2027-01-01T00:00:00Z', ...over });
    expect(signatureState(a, [sig({ signerKind: 'owner', tenantUserId: null }), sig({}), sig({ tenantUserId: 'bm2', bodyHash: 'h1' })]).complete).toBe(false);
    expect(signatureState(a, [sig({ signerKind: 'owner', tenantUserId: null }), sig({}), sig({ tenantUserId: 'bm2' })]).complete).toBe(true);
  });
});

describe('followThrough', () => {
  it('lists what signing sets in motion for a mixed set of terms', () => {
    expect(followThroughPlan(MIXED)).toEqual([
      'Set up the 5 month payment plan', 'Remove the $25 late fee', 'Give each promise an owner and a date', 'Add the notice practice to the next board meeting',
      "File the signed agreement under the unit's documents", 'Take the action off hold', 'Ask both sides in 30 days if it is holding',
    ]);
    expect(followThroughPlan([MIXED[0]])).toEqual(["File the signed agreement under the unit's documents", 'Take the action off hold', 'Ask both sides in 30 days if it is holding']);
  });
  it('works out the plan, the waiver, the promises and the closing', () => {
    const f = followThrough({ unitNumber: '4B' }, MIXED, '2026-12-20T10:00:00Z');
    expect(f.plans).toEqual([{ termId: 'p1', invoiceId: 'inv1', total: 1850, months: 5, amount: 370, startsOn: '2027-01-15', endsOn: '2027-05-15' }]);
    expect(f.waivers).toEqual([{ termId: 'f1', unit: '4B', feeIndex: 0 }]);
    expect(f.accept).toEqual(['p1', 'f1', 's1', 'n1']);
    expect(f.agenda).toEqual([{ termId: 'n1', title: 'Policy: Late notices go by email and by mail' }]);
    expect(f.dispute).toEqual({ step: 'closed', status: 'resolved', closedAt: '2026-12-20T10:00:00Z', feesPaused: true, checkinOn: '2027-01-19' });
    expect(followThrough({ unitNumber: '4B' }, [MIXED[2]], '2026-12-20T10:00:00Z').dispute.feesPaused).toBe(false);
  });
});

describe('checkin', () => {
  it('asks on the day, and reads each side', () => {
    expect(checkinDue({ status: 'resolved', checkinOn: '2027-01-19' }, '2027-01-18')).toBe(false);
    expect(checkinDue({ status: 'resolved', checkinOn: '2027-01-19' }, '2027-01-19')).toBe(true);
    expect(checkinDue({ status: 'open', checkinOn: '2027-01-19' }, '2027-02-01')).toBe(false);
    const d = { checkin: { owner: { holding: false, note: 'Still no ledger', at: 'x' } } };
    expect(checkinState(d, 'owner')).toBe('not_holding');
    expect(checkinState(d, 'board')).toBe('waiting');
    expect(checkinState({ checkin: { board: { holding: true, note: '', at: 'x' } } }, 'board')).toBe('holding');
    expect(notHolding(d)).toBe(true);
  });
});

describe('fee pause with a payment plan', () => {
  const plan: PaymentPlan = { id: 'pp1', unitNumber: '4B', disputeId: 'd1', invoiceId: 'inv1', total: 1850, months: 5, amount: 370, startsOn: '2027-01-15', endsOn: '2027-05-15', status: 'active', createdAt: '2026-12-20' };
  const inv = (paidAmount: number) => [{ id: 'inv1', status: 'sent' as const, paidAmount }];
  it('pauses the invoice the plan is on while no installment is more than 10 days late', () => {
    expect(isFeePaused('4B', 'inv1', [], [], [plan], inv(0), '2027-01-25')).toBe(true);     // 10 days after the first, not more
    expect(isFeePaused('4B', 'inv1', [], [], [plan], inv(0), '2027-01-26')).toBe(false);    // 11 days late
    expect(isFeePaused('4B', 'inv1', [], [], [plan], inv(370), '2027-01-26')).toBe(true);
    expect(isFeePaused('4B', 'inv1', [], [], [plan], inv(370), '2027-02-26')).toBe(false);
    expect(isFeePaused('4B', 'inv2', [], [], [plan], inv(370), '2027-01-26')).toBe(false);  // another invoice
    expect(isFeePaused('1A', 'inv1', [], [], [plan], inv(370), '2027-01-26')).toBe(false);  // another unit
    expect(isFeePaused('4B', 'inv1', [], [], [{ ...plan, status: 'cancelled' }], inv(370), '2027-01-20')).toBe(false);
  });
  it('a plan with no invoice pauses the unit until 10 days after its last installment', () => {
    const loose = { ...plan, invoiceId: null };
    expect(planCurrent(loose, [], '2027-05-25')).toBe(true);
    expect(planCurrent(loose, [], '2027-05-26')).toBe(false);
    expect(isFeePaused('4B', 'anything', [], [], [loose], [], '2027-03-01')).toBe(true);
  });
  it('reads progress from what has been paid on the invoice', () => {
    expect(planProgress(plan, inv(740))).toEqual({ paid: 2, months: 5 });
    expect(planProgress(plan, [{ id: 'inv1', status: 'paid', paidAmount: null }])).toEqual({ paid: 5, months: 5 });
    expect(planProgress({ ...plan, invoiceId: null }, [])).toBeNull();
  });
  it('marks a promise missed 7 days past due, and a plan when an installment is over 10 days late', () => {
    const accepted = MIXED.map(t => ({ ...t, status: 'accepted' as const }));
    const rows = promiseRows('d1', accepted, [plan], inv(0), '2027-01-13');
    expect(rows.find(r => r.term.id === 's1')?.missed).toBe(true);    // due Jan 5, 8 days ago
    expect(promiseRows('d1', accepted, [plan], inv(0), '2027-01-12').find(r => r.term.id === 's1')?.missed).toBe(false);
    expect(rows.find(r => r.term.id === 'p1')).toMatchObject({ missed: false, progress: { paid: 0, months: 5 } });
    expect(promiseRows('d1', accepted, [plan], inv(0), '2027-01-26').find(r => r.term.id === 'p1')?.missed).toBe(true);
    expect(rows.some(r => r.term.id === 'h1')).toBe(false);
  });
});

describe('trade', () => {
  const flex = { id: 'x1', body: 'How the board gives notice next time' };
  it('holds the review back for each of the three reasons', () => {
    expect(reviewBlock([], '4B')).toBe(NEEDS_ONE);
    expect(reviewBlock([newDraft(flex)], '4B')).toBe(NEEDS_WHO_WHEN);
    expect(reviewBlock([{ ...newDraft(flex), who: 'owner', when: 'signing', body: 'Split the fee in half' }], '4B')).toBe(NEEDS_VOTE);
    expect(reviewBlock([{ ...newDraft(flex), who: 'bm2', when: '2027-01-05' }], '4B')).toBeNull();
  });
  it('turns a draft into an agreed term', () => {
    const roster = [{ id: 'bm2', name: 'Jennifer Adams', title: 'Vice President' }];
    expect(toAgreed({ ...newDraft(flex), who: 'bm2', type: 'notice_practice' }, '4B', roster)).toMatchObject({ ownerSide: 'board', ownerUserId: 'bm2', ownerRole: 'Vice President', dueOn: null, data: { bring: true, when: 'meeting', from: 'x1' } });
    expect(toAgreed({ ...newDraft(flex), who: 'owner', type: 'payment_plan', total: '1850', months: 5, firstDue: '2027-01-15', invoiceId: 'inv1' }, '4B', roster))
      .toMatchObject({ body: 'Unit 4B pays $370 a month for 5 months, January through May.', ownerSide: 'owner', ownerUserId: null, data: { total: 1850, months: 5, first_due: '2027-01-15', invoice_id: 'inv1' } });
  });
});

describe('what an owner may see', () => {
  const d: Dispute = {
    id: 'd1', caseId: 'a1', title: 'Unit 4B disputes the late fee on November dues', track: 'board_party', origin: 'call', originRef: null, disputeType: 'delinquent_accounts', unitNumber: '4B',
    temperature: 'heated', step: 'confirm', status: 'open', leadUserId: 'bm2', leadRole: 'Vice President', openedBy: 'bm1', feesPaused: true, legalRef: null,
    unknowns: [{ question: 'Did the notice reach them?', askWhom: 'Owner', answeredAt: null, answer: '' }], groundRules: [], openedAt: '2026-12-10T00:00:00Z', closedAt: null,
  };
  const p: DisputeParty = { id: 'p1', disputeId: 'd1', side: 'owner', tenantUserId: null, unitNumber: '4B', displayName: 'Dana Reyes', positionText: 'I never got the notice.', interests: ['Time to pay'], summaryText: 'You said: “I never got the notice.”\nIt matters to you that time to pay.', summarySentAt: '2026-12-18T10:00:00Z', confirmedAt: null, correctionText: null };
  const boardParty: DisputeParty = { ...p, id: 'p2', side: 'board', unitNumber: null, displayName: 'The board', positionText: 'The fee applies to every unit.', interests: ['Not setting a precedent'] };
  const src = { disputes: [d], parties: [p, boardParty], terms: [], agreements: [] as DisputeAgreement[], signatures: [], plans: [], invoices: [], leadOf: () => ({ name: 'Jennifer Adams', title: 'Vice President' }), today: '2026-12-19' };

  it('asks them to confirm, with the lines and nothing about the board', () => {
    const c = ownerConcernOf(d, p, src);
    expect(c).toMatchObject({ what: 'the late fee on November dues', waitingOnYou: 'confirm', nextDate: '2026-12-20', feesPaused: true, nextPlain: 'Jennifer wrote down what they heard from you. Please check it.' });
    expect(c.summary).toEqual({ lines: ['You said: “I never got the notice.”', 'It matters to you that time to pay.'], leadFirst: 'Jennifer', leadTitle: 'Vice President' });
    const text = JSON.stringify(c);
    for (const hidden of ['heated', 'temperature', 'step', 'unknowns', 'Did the notice reach', 'precedent', 'applies to every unit', 'interests']) expect(text).not.toContain(hidden);
    for (const word of ['dispute', 'case', 'violation', 'delinquent']) expect(c.nextPlain.toLowerCase()).not.toContain(word);
  });
  it('lists only their own units, and never one opened by mistake', () => {
    expect(ownerConcerns(['4b'], src)).toHaveLength(1);
    expect(ownerConcerns(['1A'], src)).toHaveLength(0);
    expect(ownerConcerns(['4B'], { ...src, disputes: [{ ...d, status: 'withdrawn', closedAt: '2026-12-18T00:00:00Z' }] })).toHaveLength(0);
    expect(ownerConcerns(['4B'], { ...src, disputes: [{ ...d, status: 'resolved', closedAt: '2026-08-01T00:00:00Z' }] })).toHaveLength(0);
  });
  it('asks them to sign once the agreement is out, then to say if it is holding', () => {
    const a: DisputeAgreement = { id: 'a1', disputeId: 'd1', version: 1, status: 'sent', body: [{ text: 'A', who: 'Dana', when: 'On signing', held: false }], bodyHash: 'h', boardSignaturesRequired: 2, boardSigners: ['bm1', 'bm2'], sentAt: 'x', signedAt: null, filedRef: null, createdBy: null };
    const confirmed = { ...p, confirmedAt: '2026-12-19T00:00:00Z' };
    expect(ownerConcernOf({ ...d, step: 'agreement' }, confirmed, { ...src, agreements: [a] })).toMatchObject({ waitingOnYou: 'sign', agreement: { id: 'a1', bodyHash: 'h', mySignature: null, boardSigned: 0, boardRequired: 2 } });
    const closed = { ...d, step: 'closed' as const, status: 'resolved' as const, closedAt: '2026-12-20T00:00:00Z', checkinOn: '2027-01-19', checkin: {} };
    const signed = { ...src, agreements: [{ ...a, status: 'signed' as const, signedAt: '2026-12-20T00:00:00Z' }] };
    expect(ownerConcernOf(closed, confirmed, { ...signed, today: '2027-01-10' })).toMatchObject({ waitingOnYou: null, checkin: null });
    expect(ownerConcernOf(closed, confirmed, { ...signed, today: '2027-01-19' })).toMatchObject({ waitingOnYou: 'checkin', checkin: { question: 'It has been a month since we agreed on the late fee on November dues. Is it holding?', mine: null } });
  });
});

describe('what the disputes ask of a board member', () => {
  it('asks a signer to sign, a term owner to keep a promise, and the lead about a missed one', () => {
    const d = { id: 'd1', title: 'Unit 4B disputes the late fee', unitNumber: '4B', leadUserId: 'bm2', status: 'open', step: 'agreement', openedAt: '2026-12-10T00:00:00Z' } as Dispute;
    const base = { parties: [], events: [], terms: MIXED.map(t => ({ ...t, status: 'accepted' as const })), plans: [], signatures: [], invoices: [] };
    const out = disputeAsks({ id: 'bm1' }, { ...base, disputes: [d], agreements: [{ id: 'a1', disputeId: 'd1', status: 'sent', boardSigners: ['bm1', 'bm2'] }] }, '2026-12-20');
    expect(out).toEqual([{ id: 'd1', key: 'sign', title: d.title, next: 'Sign the agreement with Unit 4B', due: '2026-12-20' }]);
    const closed = { ...d, status: 'resolved', step: 'closed', checkinOn: '2027-01-19', checkin: {} } as Dispute;
    expect(disputeAsks({ id: 'bm3' }, { ...base, disputes: [closed], agreements: [] }, '2027-01-02').map(a => a.next)).toEqual(['Promise due: Send the ledger for 2026']);
    expect(disputeAsks({ id: 'bm2' }, { ...base, disputes: [closed], agreements: [] }, '2027-01-14').map(a => a.key)).toEqual(['missed', 'checkin']);
    expect(disputeAsks({ id: 'bm9', roleKey: 'secretary' }, { ...base, disputes: [closed], agreements: [] }, '2027-01-02').map(a => a.next)).toEqual(['Add to the next board meeting: Policy: Late notices go by email and by mail']);
  });
});
