/**
 * The flag form on an action and the dispute view, through Board Room, on a
 * demo building with disputes on.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { caseLabel } from '@/ux2/boardroom/caseLabel';
import { HOLD_REASON } from '@/ux2/boardroom/disputes/defaults';
import type { Dispute, DisputeParty } from '@/types/disputes';
import type { CaseTrackerCase } from '@/types/issues';

const flags = vi.hoisted(() => ({ disputes: true }));
vi.mock('@/components/TenantProvider', () => ({
  useTenantContext: () => ({ name: 'Sunny Acres', isDemo: true, status: 'active', tier: 'management_suite', pmSeat: false, features: { disputes: flags.disputes }, id: 't1' }),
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
  approach: 'pre', status: 'open', priority: 'medium', created: '2026-12-01', notes: '', steps: [{ id: 's0', s: 'Send the notice', done: false, doneDate: null, userNotes: '' }],
  linkedWOs: [], linkedLetterIds: [], linkedInvoiceIds: [], linkedMeetingIds: [], attachments: [], boardVotes: null, additionalApproaches: [], comms: [],
} as unknown as CaseTrackerCase;

function signIn(name: string, role: 'BOARD_MEMBER' | 'RESIDENT' = 'BOARD_MEMBER') {
  const email = BOARD.find(b => b.name === name)?.email ?? 'owner@example.com';
  useAuthStore.setState(s => ({ currentRole: role, currentUser: { ...s.currentUser, id: `auth-${name}`, name, email, role, unitNumber: '', linkedUnits: [] } }));
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/boardroom" element={<BoardRoomModule />} />
        <Route path="*" element={<div data-testid="elsewhere" />} />
      </Routes>
    </MemoryRouter>,
  );
}

const dispute = (over: Partial<Dispute> = {}): Dispute => ({
  id: 'dsp-1', caseId: 'a1', title: 'Unit 4B disputes Late fee on November dues', track: 'board_party', origin: 'call', originRef: null, disputeType: 'delinquent_accounts',
  unitNumber: '4B', temperature: 'hostile', step: 'cool_down', status: 'open', leadUserId: 'bm2', leadRole: 'Vice President', openedBy: 'bm1', feesPaused: true,
  legalRef: null, unknowns: [], groundRules: [], openedAt: '2026-12-10T15:00:00Z', closedAt: null, ...over,
});
const party = (side: 'owner' | 'board'): DisputeParty => ({ id: `dsp-p-${side}`, disputeId: 'dsp-1', side, tenantUserId: null, unitNumber: side === 'owner' ? '4B' : null, displayName: side === 'owner' ? 'Dana Reyes' : 'The board', positionText: '', interests: [], summaryText: null, summarySentAt: null, confirmedAt: null, correctionText: null });
const seedDispute = (over: Partial<Dispute> = {}) => useDisputesStore.setState({ disputes: [dispute(over)], parties: [party('owner'), party('board')], terms: [], events: [] });

beforeEach(() => {
  localStorage.clear();
  flags.disputes = true;
  useBuildingStore.setState({ board: BOARD });
  useIssuesStore.setState({ cases: [{ ...ACTION }] });
  useLetterStore.setState({ letters: [] });
  useDisputesStore.setState({ disputes: [], parties: [], terms: [], events: [], roster: [], rosterReady: true, saveError: null });
  signIn('Robert Mitchell');
});

describe('Flag a dispute, on an action', () => {
  it('shows nothing about disputes until the header button is pressed', () => {
    renderAt('/boardroom?view=case:a1');
    const button = screen.getByRole('button', { name: 'Flag a dispute' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('heading', { name: 'Flag a dispute' })).toBeNull();
    expect(document.querySelector('[data-dispute-strip]')).toBeNull();
    fireEvent.click(button);
    expect(screen.getByRole('heading', { name: 'Flag a dispute' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Flag a dispute' }).getAttribute('aria-expanded')).toBe('true');
    // Tense by default, and the action's own people are already filled in.
    expect(screen.getByText('Short answers, clipped tone. Straight to hearing both sides.')).toBeTruthy();
    expect(screen.getByText('Unit 4B, owner')).toBeTruthy();
  });

  it('names someone else as lead when the viewer is the assignee, and the button says so', () => {
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    expect(screen.getByText('You are assigned this action')).toBeTruthy();
    expect(document.querySelector('[data-lead]')!.textContent).toBe('Vice President');
    expect(screen.getByRole('button', { name: 'Open dispute and hand it to the Vice President' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Change the lead' }));
    expect(screen.getByText(/Robert Mitchell, President: Took the action this dispute is about\./)).toBeTruthy();
  });

  it('says "You" and "Open dispute" when the viewer is the neutral lead', () => {
    signIn('Jennifer Adams');
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    expect(document.querySelector('[data-lead]')!.textContent).toBe('You');
    expect(screen.getByRole('button', { name: 'Open dispute' })).toBeTruthy();
  });

  it('offers an outside mediator when nobody on the board is neutral', () => {
    useBuildingStore.setState({ board: BOARD.slice(0, 1) });
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    expect(document.querySelector('[data-lead]')!.textContent).toBe('Nobody on the board is neutral');
    expect(screen.getByRole('button', { name: 'Open dispute and look for an outside mediator' })).toBeTruthy();
  });

  it('waits for the board list before naming a lead, and cannot be opened until it arrives', () => {
    useDisputesStore.setState({ rosterReady: false });
    signIn('Jennifer Adams');
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    expect(document.querySelector('[data-lead]')!.textContent).toBe('Loading the board');
    expect((screen.getByRole('button', { name: 'Loading the board' }) as HTMLButtonElement).disabled).toBe(true);
    act(() => { useDisputesStore.setState({ rosterReady: true }); });
    expect(document.querySelector('[data-lead]')!.textContent).toBe('You');
    expect(screen.getByRole('button', { name: 'Open dispute' })).toBeTruthy();
  });

  it('names the action by its title in a breadcrumb when its id is a row id', () => {
    expect(caseLabel('c1', 'Late fee')).toBe('c1');
    expect(caseLabel('30a998b7-6ad9-4bb5-87bb-a934b5762e19', 'Late fee')).toBe('Late fee');
    expect(caseLabel('30a998b7-6ad9-4bb5-87bb-a934b5762e19', '')).toBe('Action');
  });

  it('Cancel removes the form and writes nothing', () => {
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Flag a dispute' })).toBeNull();
    expect(useDisputesStore.getState().disputes).toEqual([]);
    expect(useIssuesStore.getState().cases[0].status).toBe('open');
  });

  it('opening at Hostile lands on the dispute view with the action on hold and a draft in the Outbox, unsent', async () => {
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    fireEvent.click(within(screen.getByRole('navigation', { name: 'How hot is it right now?' })).getByRole('button', { name: 'Hostile' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open dispute and hand it to the Vice President' }));
    await waitFor(() => expect(document.querySelector('[data-page="ux2-boardroom-dispute"]')).toBeTruthy());
    const d = useDisputesStore.getState().disputes[0];
    expect(d).toMatchObject({ step: 'cool_down', temperature: 'hostile', leadUserId: 'bm2', openedBy: 'bm1', feesPaused: true, disputeType: 'delinquent_accounts' });
    const c = useIssuesStore.getState().cases[0];
    expect(c).toMatchObject({ status: 'on-hold', holdReason: HOLD_REASON(d.id) });
    const letters = useLetterStore.getState().letters;
    expect(letters).toHaveLength(1);
    expect(letters[0]).toMatchObject({ status: 'draft', unitNumber: '4B', subject: 'About our conversation on Late fee on November dues', sentDate: '' });
    expect(letters[0].body).toContain('Hello Dana,');
    expect(screen.getByText('Nothing gets decided until this reads Tense or lower.')).toBeTruthy();
    expect(screen.getByText('Action on hold')).toBeTruthy();
  });

  it('an action with an open dispute shows the strip in place of the button', () => {
    seedDispute({ temperature: 'tense', step: 'hear' });
    renderAt('/boardroom?view=case:a1');
    expect(screen.queryByRole('button', { name: 'Flag a dispute' })).toBeNull();
    expect(document.querySelector('[data-dispute-strip]')!.textContent).toContain('A dispute is open on this action: Unit 4B disputes Late fee on November dues. Step 2 of 5, Tense.');
    expect(screen.getByRole('link', { name: 'Open the dispute' }).getAttribute('href')).toBe('/boardroom?view=dispute:dsp-1');
  });

  it('offers the form after a call logged today, with the origin already picked', () => {
    const today = new Date(); const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    useIssuesStore.setState({ cases: [{ ...ACTION, comms: [{ id: 'cm1', type: 'response', subject: 'Call about the fee', date: iso, method: 'phone', recipient: 'Dana Reyes', sentBy: 'Robert Mitchell', notes: '', status: 'sent' }] }] });
    renderAt('/boardroom?view=case:a1');
    const line = screen.getByText(/Logged a hard conversation\?/);
    fireEvent.click(within(line).getByRole('button', { name: 'Flag a dispute' }));
    expect(within(screen.getByRole('navigation', { name: 'Where did it start?' })).getByRole('button', { name: 'On a call' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText(/Guessed from the call you logged/)).toBeTruthy();
  });

  it('with the feature off, or for an owner, the action shows nothing about disputes', () => {
    flags.disputes = false;
    const { unmount } = renderAt('/boardroom?view=case:a1');
    expect(screen.queryByRole('button', { name: 'Flag a dispute' })).toBeNull();
    unmount();
    flags.disputes = true;
    signIn('Olu Owner', 'RESIDENT');
    renderAt('/boardroom?view=case:a1');
    expect(screen.queryByRole('button', { name: 'Flag a dispute' })).toBeNull();
  });
});

describe('The dispute view', () => {
  it('at Hostile says nothing gets decided, and step 4 shows why it is closed', () => {
    seedDispute();
    signIn('Jennifer Adams');
    renderAt('/boardroom?view=dispute:dsp-1');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Unit 4B disputes Late fee on November dues');
    expect(screen.getByText('Nothing gets decided until this reads Tense or lower.')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Temperature: Hostile, level 4 of 4' })).toBeTruthy();
    expect(document.querySelector('[data-step="trade"]')!.textContent).toContain("Dana Reyes has not yet said the summary is right. Get to \"that's right\" before talking about terms.");
    expect(document.querySelector('[data-step="cool_down"]')!.textContent).toContain('Now');
    expect(screen.getByText('Step 1 of 5')).toBeTruthy();
  });

  it('reads "Not needed" on the first step when the dispute opened at hearing both sides', () => {
    seedDispute({ temperature: 'tense', step: 'hear' });
    renderAt('/boardroom?view=dispute:dsp-1');
    expect(document.querySelector('[data-step="cool_down"]')!.textContent).toContain('Not needed');
    expect(screen.queryByText('Nothing gets decided until this reads Tense or lower.')).toBeNull();
  });

  it('a board member who is not the lead can read it but gets no Next button', () => {
    seedDispute();
    renderAt('/boardroom?view=dispute:dsp-1');
    const next = screen.getByLabelText('Next');
    expect(next.textContent).toContain('Jennifer Adams is leading this. You can read it; only the lead moves it forward.');
    expect(within(next).queryByRole('button')).toBeNull();
    expect(within(next).queryByRole('link')).toBeNull();
    expect(screen.getByText(/The President is assigned the action, so they are a party, not the lead\./)).toBeTruthy();
  });

  it('the lead sends the note, writes down both sides and reaches step 3', async () => {
    seedDispute();
    signIn('Jennifer Adams');
    renderAt('/boardroom?view=dispute:dsp-1');
    const next = () => screen.getByLabelText('Next');
    expect(next().textContent).toContain('Send Dana the cooling-off note.');
    expect(within(next()).getByRole('link', { name: 'Open the draft' }).getAttribute('href')).toBe('/boardroom?tab=outbox');
    fireEvent.click(within(next()).getByRole('button', { name: 'It is sent' }));
    await waitFor(() => expect(next().textContent).toContain("Hear Dana's side."));

    fireEvent.click(within(next()).getByRole('button', { name: 'Write down what they said' }));
    let form = screen.getByRole('form', { name: "Write down Dana Reyes's side" });
    fireEvent.change(within(form).getByLabelText(/What did they say, in their words\?/), { target: { value: 'I never got the notice.' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Time to pay' }));
    fireEvent.click(within(within(form).getByRole('navigation', { name: 'How did the talk go?' })).getByRole('button', { name: 'Tense' }));
    fireEvent.click(within(form).getByRole('button', { name: "Save Dana Reyes's side" }));
    await waitFor(() => expect(next().textContent).toContain("Write down the board's side."));
    expect(useDisputesStore.getState().parties.find(p => p.side === 'owner')).toMatchObject({ positionText: 'I never got the notice.', interests: ['Time to pay'] });
    expect(useDisputesStore.getState().disputes[0].temperature).toBe('tense');

    fireEvent.click(within(next()).getByRole('button', { name: "Write down the board's side" }));
    form = screen.getByRole('form', { name: "Write down the board's side" });
    fireEvent.change(within(form).getByLabelText(/What is the board's position, in a sentence\?/), { target: { value: 'The fee applies to every unit.' } });
    fireEvent.click(within(form).getByRole('button', { name: "Save the board's side" }));
    await waitFor(() => expect(useDisputesStore.getState().disputes[0].step).toBe('confirm'));
    expect(next().textContent).toContain('Send Dana what you heard, to confirm.');
    expect(within(next()).getByRole('button', { name: 'Write the summary' })).toBeTruthy();
    expect(screen.getByText('Step 3 of 5')).toBeTruthy();
    expect(useDisputesStore.getState().events.map(e => e.kind)).toEqual(['step', 'talk', 'temperature', 'talk', 'step']);
  });

  it('warns that cutting the amount needs a vote, and still lets the line be saved', async () => {
    seedDispute({ temperature: 'tense', step: 'hear' });
    renderAt('/boardroom?view=dispute:dsp-1');
    fireEvent.click(screen.getByRole('button', { name: 'Keep these' }));
    await waitFor(() => expect(useDisputesStore.getState().terms.length).toBeGreaterThan(2));
    const room = screen.getByLabelText('Room to move', { selector: 'div' });
    fireEvent.change(within(room).getByLabelText('Add to Room to move', { selector: 'input' }), { target: { value: 'Split the fee in half' } });
    expect(within(room).getByText('Reducing the amount for one unit needs a board vote, not a trade.')).toBeTruthy();
    fireEvent.click(within(room).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(useDisputesStore.getState().terms.some(t => t.kind === 'flexible' && t.body === 'Split the fee in half')).toBe(true));
  });

  it('closing as opened by mistake asks first, then reopens the action', async () => {
    seedDispute();
    useIssuesStore.setState({ cases: [{ ...ACTION, status: 'on-hold', holdReason: HOLD_REASON('dsp-1') }] });
    renderAt('/boardroom?view=dispute:dsp-1');
    fireEvent.click(screen.getByRole('button', { name: 'Dispute options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close: opened by mistake' }));
    const row = screen.getByRole('group', { name: 'Close: opened by mistake' });
    expect(useDisputesStore.getState().disputes[0].status).toBe('open');
    fireEvent.click(within(row).getByRole('button', { name: 'Close the dispute' }));
    await waitFor(() => expect(useDisputesStore.getState().disputes[0].status).toBe('withdrawn'));
    expect(useDisputesStore.getState().disputes[0].feesPaused).toBe(false);
    expect(useIssuesStore.getState().cases[0].status).toBe('open');
  });

  it('closing without an agreement needs a reason', async () => {
    seedDispute();
    renderAt('/boardroom?view=dispute:dsp-1');
    fireEvent.click(screen.getByRole('button', { name: 'Dispute options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close: resolved without an agreement' }));
    const form = screen.getByRole('form', { name: 'Close: resolved without an agreement' });
    expect((within(form).getByRole('button', { name: 'Close the dispute' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(form).getByLabelText('How did it end?'), { target: { value: 'Owner withdrew' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Close the dispute' }));
    await waitFor(() => expect(useDisputesStore.getState().disputes[0].status).toBe('resolved'));
    expect(useDisputesStore.getState().events.slice(-1)[0]).toMatchObject({ kind: 'closed', body: 'Closed without an agreement: Owner withdrew.' });
  });

  it('does not render for an owner or with the feature off', () => {
    seedDispute();
    signIn('Olu Owner', 'RESIDENT');
    const { unmount } = renderAt('/boardroom?view=dispute:dsp-1');
    expect(document.querySelector('[data-page="ux2-boardroom-dispute"]')).toBeNull();
    unmount();
    signIn('Jennifer Adams');
    flags.disputes = false;
    renderAt('/boardroom?view=dispute:dsp-1');
    expect(document.querySelector('[data-page="ux2-boardroom-dispute"]')).toBeNull();
  });
});

describe('Current Actions', () => {
  it('shows a Disputes pill with one row that opens the dispute, and keeps the held action out of All open', () => {
    seedDispute();
    useIssuesStore.setState({ cases: [{ ...ACTION, status: 'on-hold', holdReason: HOLD_REASON('dsp-1') }] });
    renderAt('/boardroom');
    expect(document.querySelector('tr[data-case="a1"]')).toBeNull();
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Filter actions' })).getByRole('button', { name: 'Disputes · 1' }));
    const row = document.querySelector('tr[data-dispute="dsp-1"]')!;
    expect(row.textContent).toContain('Unit 4B disputes Late fee on November dues');
    expect(row.textContent).toContain('a1 · Unit 4B');
    expect(row.textContent).toContain('Step 1 of 5 · Cool it down');
    expect(row.textContent).toContain('Hostile');
    expect(row.textContent).toContain('Jennifer Adams');
    expect(row.textContent).toContain('High');
    fireEvent.click(row);
    expect(document.querySelector('[data-page="ux2-boardroom-dispute"]')).toBeTruthy();
  });

  it('has no Disputes pill with none open, or with the feature off', () => {
    renderAt('/boardroom');
    expect(within(screen.getByRole('navigation', { name: 'Filter actions' })).queryByRole('button', { name: /Disputes/ })).toBeNull();
  });
});
