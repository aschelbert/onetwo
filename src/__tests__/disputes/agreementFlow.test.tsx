/**
 * Confirm what we heard, trade on terms and the agreement: the forms on their
 * own, then the whole way through Board Room on a demo building.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { HOLD_REASON } from '@/ux2/boardroom/disputes/defaults';
import { hashBody } from '@/ux2/boardroom/disputes/agreement';
import { NEEDS_ONE, NEEDS_VOTE, NEEDS_WHO_WHEN } from '@/ux2/boardroom/disputes/trade';
import TradeForm from '@/ux2/boardroom/disputes/TradeForm';
import OwnerConfirm from '@/ux2/me/disputes/OwnerConfirm';
import OwnerConcernCard from '@/ux2/me/disputes/OwnerConcernCard';
import type { OwnerConcern } from '@/ux2/me/disputes/ownerView';
import type { Dispute, DisputeParty, DisputeTerm } from '@/types/disputes';
import type { CaseTrackerCase } from '@/types/issues';
import type { Unit } from '@/types/financial';

const flags = vi.hoisted(() => ({ disputes: true, disputesOwner: true }));
vi.mock('@/components/TenantProvider', () => ({
  useTenantContext: () => ({ name: 'Sunny Acres', isDemo: true, status: 'active', tier: 'management_suite', pmSeat: false, features: { disputes: flags.disputes, disputesOwner: flags.disputesOwner }, id: 't1' }),
}));
vi.mock('@/features/association-team/tabs/TaskTrackingTab', () => ({ default: () => null }));
vi.mock('@/features/association-team/tabs/CommunicationsTab', () => ({ default: () => null }));
vi.mock('@/features/issues/IssuesPage', () => ({ default: () => <div data-testid="legacy-issues" /> }));
vi.mock('@/features/issues/components/workflow/DecisionTrail', () => ({ default: () => null }));
vi.mock('@/features/issues/components/workflow/SpendingDecisionPanel', () => ({ SpendingDecisionPanel: () => null }));
vi.mock('@/features/issues/components/workflow/BidComparisonPanel', () => ({ BidComparisonPanel: () => null }));
vi.mock('@/features/issues/components/workflow/ConflictCheckPanel', () => ({ ConflictCheckPanel: () => null }));
vi.mock('@/features/issues/components/CaseModals', () => ({ AddBidModal: () => null }));
vi.mock('@/features/issues/components/CaseComponents', () => ({ BoardVoteDisplay: () => null }));

import BoardRoomModule from '@/ux2/boardroom/BoardRoomModule';

const BOARD = [
  { id: 'bm1', name: 'Robert Mitchell', role: 'President', email: 'robert@example.com', phone: '', term: '' },
  { id: 'bm2', name: 'Jennifer Adams', role: 'Vice President', email: 'jennifer@example.com', phone: '', term: '' },
  { id: 'bm3', name: 'David Chen', role: 'Treasurer', email: 'david@example.com', phone: '', term: '' },
];
const ACTION = {
  id: 'a1', catId: 'financial', sitId: 'delinquent-accounts', title: 'Late fee on November dues', unit: '4B', owner: 'Dana Reyes', assignedTo: 'Robert Mitchell', assignedRole: 'President',
  approach: 'pre', status: 'on-hold', holdReason: HOLD_REASON('dsp-1'), priority: 'medium', created: '2026-12-01', notes: '', steps: [{ id: 's0', s: 'Send the notice', done: false, doneDate: null, userNotes: '' }],
  linkedWOs: [], linkedLetterIds: [], linkedInvoiceIds: [], linkedMeetingIds: [], attachments: [], boardVotes: null, additionalApproaches: [], comms: [],
} as unknown as CaseTrackerCase;
const UNIT = {
  number: '4B', owner: 'Dana Reyes', email: 'dana@example.com', phone: '', monthlyFee: 450, votingPct: 2, status: 'OCCUPIED', balance: 0, moveIn: null, sqft: 900, bedrooms: 2, parking: null,
  payments: [], lateFees: [{ date: '2026-11-20', amount: 25, reason: 'Late payment', waived: false }], specialAssessments: [], stripeCustomerId: null,
} as unknown as Unit;

function signIn(name: string, role: 'BOARD_MEMBER' | 'RESIDENT' = 'BOARD_MEMBER', linkedUnits: string[] = []) {
  const email = BOARD.find(b => b.name === name)?.email ?? 'dana@example.com';
  useAuthStore.setState(s => ({ currentRole: role, currentUser: { ...s.currentUser, id: `auth-${name}`, name, email, role, unitNumber: linkedUnits[0] ?? '', linkedUnits } }));
}
function renderBoard() {
  return render(
    <MemoryRouter initialEntries={['/boardroom?view=dispute:dsp-1']}>
      <Routes><Route path="/boardroom" element={<BoardRoomModule />} /><Route path="*" element={<div data-testid="elsewhere" />} /></Routes>
    </MemoryRouter>,
  );
}

const dispute = (over: Partial<Dispute> = {}): Dispute => ({
  id: 'dsp-1', caseId: 'a1', title: 'Unit 4B disputes Late fee on November dues', track: 'board_party', origin: 'call', originRef: null, disputeType: 'delinquent_accounts',
  unitNumber: '4B', temperature: 'tense', step: 'confirm', status: 'open', leadUserId: 'bm2', leadRole: 'Vice President', openedBy: 'bm1', feesPaused: true,
  legalRef: null, unknowns: [], groundRules: [], openedAt: '2026-12-10T15:00:00Z', closedAt: null, checkinOn: null, checkin: {}, ...over,
});
const party = (side: 'owner' | 'board', over: Partial<DisputeParty> = {}): DisputeParty => ({
  id: `dsp-p-${side}`, disputeId: 'dsp-1', side, tenantUserId: null, unitNumber: side === 'owner' ? '4B' : null, displayName: side === 'owner' ? 'Dana Reyes' : 'The board',
  positionText: side === 'owner' ? 'I never got the notice.' : 'The fee applies to every unit.', interests: side === 'owner' ? ['Time to pay'] : [], summaryText: null, summarySentAt: null, confirmedAt: null, correctionText: null, ...over,
});
const term = (id: string, kind: 'fixed' | 'flexible', body: string, sortOrder: number): DisputeTerm => ({ id, disputeId: 'dsp-1', kind, body, ownerSide: null, ownerUserId: null, ownerRole: null, dueOn: null, status: 'proposed', sortOrder, termType: 'other', data: {}, doneAt: null, proofRef: null });
const TERMS = [term('dsp-f1', 'fixed', 'The amount charged is the same for all units', 0), term('dsp-x1', 'flexible', 'How the board gives notice next time', 1), term('dsp-x2', 'flexible', 'The late fee already charged', 2)];
const seed = (d: Partial<Dispute> = {}, owner: Partial<DisputeParty> = {}) => useDisputesStore.setState({ disputes: [dispute(d)], parties: [party('owner', owner), party('board')], terms: TERMS.map(t => ({ ...t })), events: [] });
const st = () => useDisputesStore.getState();
const next = () => screen.getByLabelText('Next');

beforeEach(() => {
  localStorage.clear();
  flags.disputes = true;
  flags.disputesOwner = true;
  useBuildingStore.setState({ board: BOARD });
  useAuthStore.setState({ buildingMembers: [{ id: 'm1', name: 'Dana Reyes', email: 'dana@example.com', phone: '', role: 'RESIDENT', unit: '4B', status: 'active', joined: '2024-01-01' }] as never });
  useIssuesStore.setState({ cases: [{ ...ACTION }] });
  useFinancialStore.setState({ units: [{ ...UNIT, lateFees: UNIT.lateFees.map(f => ({ ...f })) }], unitInvoices: [], unitDocuments: [], tenantId: null } as never);
  useLetterStore.setState({ letters: [] });
  useDisputesStore.setState({ disputes: [], parties: [], terms: [], events: [], roster: [], agreements: [], signatures: [], plans: [], saveError: null });
  signIn('Jennifer Adams');
});

describe('OwnerConfirm', () => {
  const concern = { id: 'd1', what: 'the late fee', firstName: 'Dana', summary: { lines: ['You said: “I never got the notice.”'], leadFirst: 'Jennifer', leadTitle: 'Vice President' } } as OwnerConcern;
  it('"Not quite" needs words before it can be sent', async () => {
    const onAnswer = vi.fn(async () => true);
    render(<OwnerConfirm concern={concern} onAnswer={onAnswer} onClose={() => {}} />);
    expect(screen.getByRole('heading', { name: 'Dana, did we get this right?' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send my correction' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Not quite' }));
    const send = screen.getByRole('button', { name: 'Send my correction' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('What did we miss or get wrong?'), { target: { value: '   ' } });
    expect(send.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('What did we miss or get wrong?'), { target: { value: 'It was mailed to the wrong address.' } });
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Thank you. Jennifer will read this and send a corrected version.'));
    expect(onAnswer).toHaveBeenCalledWith(false, 'It was mailed to the wrong address.');
  });
});

describe('TradeForm', () => {
  const roster = [{ id: 'bm2', name: 'Jennifer Adams', title: 'Vice President' }];
  it('holds the review back with each of the three reasons, then lets it through', () => {
    const onSave = vi.fn();
    render(<TradeForm owner={party('owner', { summaryText: 'You said: “I never got the notice.”' })} terms={TERMS} roster={roster} unit="4B" fees={[{ index: 0, amount: 25, date: '2026-11-20' }]} invoices={[]} onSave={onSave} onClose={() => {}} />);
    expect(screen.getByText('Held')).toBeTruthy();
    const review = screen.getByRole('button', { name: 'Review the agreement' });
    fireEvent.click(review);
    expect(screen.getByRole('status').textContent).toBe(NEEDS_ONE);

    const row = document.querySelector('[data-trade="dsp-x1"]') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Use this' }));
    fireEvent.click(review);
    expect(screen.getByRole('status').textContent).toBe(NEEDS_WHO_WHEN);

    fireEvent.change(within(row).getByLabelText('Who'), { target: { value: 'bm2' } });
    fireEvent.change(within(row).getByLabelText('By when'), { target: { value: '2027-01-05' } });
    fireEvent.change(within(row).getByLabelText('The promise, in one sentence'), { target: { value: 'Knock off half of it' } });
    fireEvent.click(review);
    expect(screen.getByRole('status').textContent).toBe(NEEDS_VOTE);
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(within(row).getByLabelText('The promise, in one sentence'), { target: { value: 'Late notices go by email and by mail' } });
    fireEvent.click(review);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject([{ body: 'Late notices go by email and by mail', ownerSide: 'board', ownerUserId: 'bm2', ownerRole: 'Vice President', dueOn: '2027-01-05' }]);
    expect(onSave.mock.calls[0][1]).toBe(true);
  });
});

describe('Confirm what we heard, on the dispute view', () => {
  it('the lead sends the summary, the owner says not quite, the lead resends and the owner confirms', async () => {
    seed();
    const board = renderBoard();
    fireEvent.click(within(next()).getByRole('button', { name: 'Write the summary' }));
    const form = screen.getByRole('form', { name: 'Write the summary' });
    expect((within(form).getByLabelText('Summary line 1') as HTMLInputElement).value).toBe('You said: “I never got the notice.”');
    fireEvent.change(within(form).getByLabelText('Summary line 2'), { target: { value: 'You must pay the fee.' } });
    expect(within(form).getByText("Keep the board's position out of this. It is only what you heard.")).toBeTruthy();
    expect((within(form).getByRole('button', { name: 'Send to Dana to confirm' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(form).getByLabelText('Summary line 2'), { target: { value: 'It matters to you that there is time to pay.' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Send to Dana to confirm' }));
    await waitFor(() => expect(st().parties[0].summarySentAt).toBeTruthy());
    expect(st().events.map(e => e.kind)).toEqual(['summary_sent']);
    // The notice links into the app and carries none of the lines.
    const notice = useLetterStore.getState().letters[0];
    expect(notice).toMatchObject({ status: 'sent', unitNumber: '4B', templateName: 'Dispute notice' });
    expect(notice.body).toContain('A few short lines are waiting for you under My Unit.');
    expect(notice.body).not.toContain('never got the notice');
    expect(next().textContent).toContain('Waiting for Dana to say if the summary is right.');
    board.unmount();

    // The owner, on My Unit.
    signIn('Dana Reyes', 'RESIDENT', ['4B']);
    const mine = render(<OwnerConcernCard units={['4B']} today="2026-12-19" />);
    const card = screen.getByLabelText('Your concern about Late fee on November dues');
    expect(within(card).getByText('Late fees paused')).toBeTruthy();
    expect(card.textContent).not.toMatch(/tense|dispute|step/i);
    fireEvent.click(within(card).getByRole('button', { name: 'Review what we heard' }));
    fireEvent.click(within(card).getByRole('button', { name: 'Not quite' }));
    fireEvent.change(within(card).getByLabelText('What did we miss or get wrong?'), { target: { value: 'It went to my old address.' } });
    fireEvent.click(within(card).getByRole('button', { name: 'Send my correction' }));
    await waitFor(() => expect(st().parties[0].correctionText).toBe('It went to my old address.'));
    expect(st().parties[0].summarySentAt).toBeNull();
    mine.unmount();

    // The lead sees it and resends.
    signIn('Jennifer Adams');
    const again = renderBoard();
    expect(next().textContent).toContain('Fix the summary and resend.');
    expect(screen.getAllByText('In their words: “It went to my old address.”').length).toBeGreaterThan(0);
    fireEvent.click(within(next()).getByRole('button', { name: 'Write the summary' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send to Dana to confirm' }));
    await waitFor(() => expect(st().parties[0].summarySentAt).toBeTruthy());
    again.unmount();

    signIn('Dana Reyes', 'RESIDENT', ['4B']);
    render(<OwnerConcernCard units={['4B']} today="2026-12-19" />);
    fireEvent.click(screen.getByRole('button', { name: 'Review what we heard' }));
    fireEvent.click(screen.getByRole('button', { name: "That's right" }));
    await waitFor(() => expect(st().parties[0].confirmedAt).toBeTruthy());
    expect(screen.getByRole('status').textContent).toBe('Thank you. Jennifer will be in touch.');
    expect(st().events.map(e => e.kind)).toEqual(['summary_sent', 'not_quite', 'summary_sent', 'confirmed']);
  });

  it('with the owner screens off, the lead records the answer by hand', async () => {
    flags.disputesOwner = false;
    seed();
    renderBoard();
    fireEvent.click(within(next()).getByRole('button', { name: 'Write the summary' }));
    expect(screen.queryByRole('button', { name: 'Send to Dana to confirm' })).toBeNull();
    expect(screen.getByText('Read the lines to them out loud, then record their answer.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: "They said that's right" }));
    await waitFor(() => expect(st().disputes[0].step).toBe('trade'));
    expect(st().events.find(e => e.kind === 'confirmed')?.body).toBe('Recorded by the lead.');
    expect(useLetterStore.getState().letters).toHaveLength(0);
  });

  it('keeps trading locked while it is heated, and says why', async () => {
    seed({ temperature: 'heated' }, { summaryText: 'x', summarySentAt: '2026-12-18T00:00:00Z', confirmedAt: '2026-12-19T00:00:00Z' });
    renderBoard();
    expect(next().textContent).toContain('Things are still too heated to trade. Cool down first, then come back to terms.');
    expect(within(next()).queryByRole('button', { name: 'Build the agreement' })).toBeNull();
    await st().setTemperature('dsp-1', 'tense');
    await waitFor(() => expect(within(next()).getByRole('button', { name: 'Build the agreement' })).toBeTruthy());
  });

  it('offers an outside mediator after two "not quite" answers', async () => {
    seed({}, { correctionText: 'No.' });
    useDisputesStore.setState({ events: [1, 2].map(i => ({ id: `dsp-e${i}`, disputeId: 'dsp-1', kind: 'not_quite' as const, body: '', tempBefore: null, tempAfter: null, playId: null, moment: null, createdBy: null, createdAt: `2026-12-1${i}T00:00:00Z` })) });
    renderBoard();
    const stall = screen.getByLabelText('If talks stall');
    expect(within(stall).getByText('Offer this')).toBeTruthy();
    fireEvent.click(within(stall).getByRole('button', { name: 'Draft the offer' }));
    await waitFor(() => expect(useLetterStore.getState().letters[0]).toMatchObject({ status: 'draft', templateName: 'Mediation offer' }));
    expect(useLetterStore.getState().letters[0].body).toContain('Would you be open to a neutral mediator from outside the building?');
  });
});

describe('The agreement', () => {
  const confirmed = { summaryText: 'You said: “I never got the notice.”', summarySentAt: '2026-12-18T00:00:00Z', confirmedAt: '2026-12-19T00:00:00Z' };

  async function buildAndSend() {
    seed({ step: 'trade' }, confirmed);
    renderBoard();
    fireEvent.click(within(next()).getByRole('button', { name: 'Build the agreement' }));
    const form = screen.getByRole('group', { name: 'Build the agreement' });
    const notice = form.querySelector('[data-trade="dsp-x1"]') as HTMLElement;
    fireEvent.click(within(notice).getByRole('button', { name: 'Use this' }));
    fireEvent.change(within(notice).getByLabelText('The promise, in one sentence'), { target: { value: 'Late notices go by email and by mail' } });
    fireEvent.change(within(notice).getByLabelText('Who'), { target: { value: 'bm2' } });
    fireEvent.change(within(notice).getByLabelText('Kind'), { target: { value: 'notice_practice' } });
    const fee = form.querySelector('[data-trade="dsp-x2"]') as HTMLElement;
    fireEvent.click(within(fee).getByRole('button', { name: 'Use this' }));
    fireEvent.change(within(fee).getByLabelText('Kind'), { target: { value: 'fee_waiver' } });
    fireEvent.change(within(fee).getByLabelText('Which late fee'), { target: { value: '0' } });
    fireEvent.change(within(fee).getByLabelText('Who'), { target: { value: 'bm3' } });
    fireEvent.click(within(fee).getByLabelText('On signing'));
    fireEvent.click(within(form).getByRole('button', { name: 'Review the agreement' }));
    await waitFor(() => expect(st().disputes[0].step).toBe('agreement'));

    const card = screen.getByLabelText('The agreement');
    const rows = within(card).getAllByRole('row').slice(1).map(r => r.textContent);
    expect(rows).toEqual([
      'The amount charged is the same for all unitsHeld, not traded',
      'The $25 late fee is removed.TreasurerOn signing',
      'Late notices go by email and by mailVice PresidentNext board meeting',
    ]);
    expect(within(card).getByText('Remove the $25 late fee')).toBeTruthy();
    // The members who own a line sign for the board.
    expect((within(card).getByLabelText('Board signer 1') as HTMLSelectElement).value).toBe('bm2');
    expect((within(card).getByLabelText('Board signer 2') as HTMLSelectElement).value).toBe('bm3');
    fireEvent.click(within(card).getByRole('button', { name: 'Send to Dana and 2 board members to sign' }));
    await waitFor(() => expect(st().agreements).toHaveLength(1));
    return st().agreements[0];
  }

  it('changing the terms after sending cancels it, and a new version must be sent', async () => {
    const a = await buildAndSend();
    expect(a).toMatchObject({ status: 'sent', version: 1, boardSigners: ['bm2', 'bm3'] });
    expect(a.bodyHash).toBe(await hashBody(a.body));
    expect(useLetterStore.getState().letters[0].body).toBe('What we agreed about Late fee on November dues is ready for you to read and sign under My Unit.');
    const card = screen.getByLabelText('The agreement');
    fireEvent.click(within(card).getByRole('button', { name: 'Change the terms' }));
    expect(within(card).getByText('Changing the terms cancels the signatures so far.')).toBeTruthy();
    fireEvent.click(within(within(card).getByRole('group', { name: 'Change the terms' })).getByRole('button', { name: 'Change the terms' }));
    await waitFor(() => expect(st().agreements[0].status).toBe('void'));
    expect(st().disputes[0].step).toBe('trade');
  });

  it('refuses a signature made against lines that have since changed', async () => {
    const a = await buildAndSend();
    const actor = { id: 'bm2', userId: 'auth', name: 'Jennifer Adams' };
    expect(await st().signAsBoard(a.id, { id: 'bm2', name: 'Jennifer Adams', title: 'Vice President' }, 'Jennifer Adams', 'an-older-hash', actor)).toEqual({ ok: false, error: 'changed' });
    expect(await st().signAsOwner(a.id, 'Dana Reyes', 'an-older-hash')).toEqual({ ok: false, error: 'changed' });
    expect(st().signatures).toHaveLength(0);
    await st().voidAgreement(a.id);
    expect(await st().signAsOwner(a.id, 'Dana Reyes', a.bodyHash)).toEqual({ ok: false, error: 'changed' });
  });

  it('once the owner and two board members sign, the follow-through runs once', async () => {
    const a = await buildAndSend();
    // The lead is one of the two signers, and signs from the view.
    expect(next().textContent).toContain('Sign the agreement with Unit 4B.');
    fireEvent.click(within(next()).getByRole('button', { name: 'Read and sign' }));
    const sign = screen.getByRole('form', { name: 'Read and sign' });
    fireEvent.change(within(sign).getByLabelText('Type your full name to sign'), { target: { value: 'Jennifer Adams' } });
    fireEvent.click(within(sign).getByRole('button', { name: 'Sign as Vice President' }));
    await waitFor(() => expect(st().signatures).toHaveLength(1));
    expect(st().disputes[0].status).toBe('open');

    await st().signAsBoard(a.id, { id: 'bm3', name: 'David Chen', title: 'Treasurer' }, 'David Chen', a.bodyHash, { id: 'bm3', userId: 'auth-d', name: 'David Chen' });
    expect(st().disputes[0].status).toBe('open');
    // The owner signs last, from My Unit. The board's open view picks it up.
    expect(await st().signAsOwner(a.id, 'Dana Reyes', a.bodyHash)).toEqual({ ok: true });
    await waitFor(() => expect(st().disputes[0].status).toBe('resolved'));

    expect(st().agreements[0]).toMatchObject({ status: 'signed' });
    expect(st().agreements[0].filedRef).toBeTruthy();
    expect(st().disputes[0]).toMatchObject({ step: 'closed', feesPaused: false });
    expect(st().disputes[0].checkinOn).toBeTruthy();
    expect(useFinancialStore.getState().units[0].lateFees[0].waived).toBe(true);
    expect(useFinancialStore.getState().unitDocuments[0]).toMatchObject({ unitNumber: '4B', docType: 'Agreement', visibleToOwner: true });
    expect(st().terms.filter(t => t.kind === 'agreed' && t.termType !== 'held').every(t => t.status === 'accepted')).toBe(true);
    const c = useIssuesStore.getState().cases[0];
    expect(c.status).toBe('open');
    expect(c.comms.slice(-1)[0].subject).toBe('Dispute resolved by agreement.');
    expect(st().events.filter(e => e.kind === 'closed')).toHaveLength(1);
    // Asking again does nothing.
    expect(await st().completeAgreement(a.id, { id: 'bm2', userId: 'auth', name: 'Jennifer Adams' })).toBe(false);
    expect(st().events.filter(e => e.kind === 'closed')).toHaveLength(1);

    await waitFor(() => expect(screen.getByLabelText('Promises')).toBeTruthy());
    expect(next().textContent).toContain('Resolved by agreement. The promises are below.');
    expect(within(screen.getByLabelText('The agreement')).getAllByText(/^Signed /)).toHaveLength(3);
  });

  it('with the owner screens off, a signed paper copy is recorded and the flow completes', async () => {
    flags.disputesOwner = false;
    const a = await buildAndSend();
    const card = screen.getByLabelText('The agreement');
    fireEvent.click(within(card).getByRole('button', { name: 'Record a signed paper copy' }));
    const paper = within(card).getByRole('form', { name: 'Record a signed paper copy' });
    fireEvent.change(within(paper).getByLabelText('Name as signed'), { target: { value: 'Dana Reyes' } });
    fireEvent.click(within(paper).getByRole('button', { name: 'Record it' }));
    await waitFor(() => expect(st().signatures.find(s => s.signerKind === 'owner')).toMatchObject({ onPaper: true, typedName: 'Dana Reyes' }));
    for (const m of [BOARD[1], BOARD[2]]) await st().signAsBoard(a.id, { id: m.id, name: m.name, title: m.role }, m.name, a.bodyHash, { id: m.id, userId: 'auth', name: m.name });
    await waitFor(() => expect(st().disputes[0].status).toBe('resolved'));
  });

  it('a "not really" at the check-in offers reopening at trading terms', async () => {
    const a = await buildAndSend();
    for (const m of [BOARD[1], BOARD[2]]) await st().signAsBoard(a.id, { id: m.id, name: m.name, title: m.role }, m.name, a.bodyHash, { id: m.id, userId: 'auth', name: m.name });
    await st().signAsOwner(a.id, 'Dana Reyes', a.bodyHash);
    await waitFor(() => expect(st().disputes[0].status).toBe('resolved'));
    useDisputesStore.setState(s => ({ disputes: s.disputes.map(d => ({ ...d, checkinOn: '2026-01-01' })) }));
    const checkin = await screen.findByLabelText('Check-in');
    expect(within(checkin).getByText('No answer yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reopen at trading terms' })).toBeNull();
    await st().recordCheckin('dsp-1', 'owner', false, 'Still getting paper only');
    fireEvent.click(await screen.findByRole('button', { name: 'Reopen at trading terms' }));
    await waitFor(() => expect(st().disputes[0]).toMatchObject({ status: 'open', step: 'trade', feesPaused: true }));
    expect(st().agreements[0].status).toBe('signed');
    expect(useIssuesStore.getState().cases[0].status).toBe('on-hold');
    expect(st().events.slice(-1)[0]).toMatchObject({ kind: 'reopened' });
  });
});
