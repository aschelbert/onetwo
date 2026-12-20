/**
 * The board's and the mediator's screens for a sealed mediation, through
 * Board Room, on a demo building with disputes and mediation on.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { INVITE_TEMPLATE, useMediationStore } from '@/store/useMediationStore';
import { HOLD_REASON } from '@/ux2/boardroom/disputes/defaults';
import type { PartyResponse } from '@/types/mediation';
import type { CaseTrackerCase } from '@/types/issues';

const flags = vi.hoisted(() => ({ disputes: true, mediation: true }));
vi.mock('@/components/TenantProvider', () => ({
  useTenantContext: () => ({ name: 'Sunny Acres', isDemo: true, status: 'active', tier: 'management_suite', pmSeat: false, features: { ...flags }, id: 't1' }),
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
const UNITS = [
  { number: '4B', owner: 'Dana Reyes', email: 'dana@example.com' },
  { number: '3B', owner: 'Sam Ortiz', email: 'sam@example.com' },
  { number: '2A', owner: 'Jennifer Adams', email: 'jennifer@example.com' },
  { number: '1A', owner: 'Lee Park', email: 'lee@example.com' },
];
const ACTION = {
  id: 'a1', catId: 'enforcement', sitId: 'neighbor-conflicts', title: 'Noise after quiet hours', unit: '4B', owner: 'Dana Reyes', assignedTo: 'Robert Mitchell', assignedRole: 'President',
  approach: 'pre', status: 'open', priority: 'medium', created: '2026-12-01', notes: '', steps: [{ id: 's0', s: 'Talk to both', done: false, doneDate: null, userNotes: '' }],
  linkedWOs: [], linkedLetterIds: [], linkedInvoiceIds: [], linkedMeetingIds: [], attachments: [], boardVotes: null, additionalApproaches: [], comms: [],
} as unknown as CaseTrackerCase;

const DANA_WORDS = 'The footsteps start at eleven every night.';
const SAM_WORDS = 'I work late and nobody ever knocked to tell me.';

function signIn(name: string) {
  const email = BOARD.find(b => b.name === name)?.email ?? 'owner@example.com';
  act(() => { useAuthStore.setState(s => ({ currentRole: 'BOARD_MEMBER', currentUser: { ...s.currentUser, id: `auth-${name}`, name, email, role: 'BOARD_MEMBER', unitNumber: '', linkedUnits: [] } })); });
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
const page = () => document.querySelector('[data-page="ux2-boardroom-mediation"]');
const theDispute = () => useDisputesStore.getState().disputes[0];
const room = () => useMediationStore.getState().rooms[theDispute().id];

/** Flags the action as between two owners and opens the mediation. Robert opens it; Jennifer mediates. */
async function openIt(secondUnit = '3B') {
  const view = renderAt('/boardroom?view=case:a1');
  fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
  fireEvent.change(screen.getByLabelText("The second owner's unit"), { target: { value: secondUnit } });
  fireEvent.click(screen.getByRole('button', { name: /^Open the mediation and invite Dana and/ }));
  await waitFor(() => expect(useDisputesStore.getState().disputes.length).toBe(1));
  view.unmount();
}
function enterAnswers(first: string, ranks: number[], words: string) {
  fireEvent.click(screen.getByRole('button', { name: `Enter ${first}'s answers for them` }));
  const form = screen.getByRole('form', { name: `Enter ${first}'s answers for them` });
  within(form).getAllByRole('combobox').forEach((el, i) => fireEvent.change(el, { target: { value: String(ranks[i]) } }));
  fireEvent.change(within(form).getByLabelText('What happened, in their words?'), { target: { value: words } });
  fireEvent.change(within(form).getByLabelText('What would a good outcome look like, to them?'), { target: { value: `${first} wants quiet nights.` } });
  fireEvent.click(within(form).getByRole('button', { name: `Save ${first}'s answers` }));
}
const answer = (partyId: string, response: 'accept' | 'reconsider', lineId: string | null = null): PartyResponse => {
  const decision = room().decisions.find(x => x.status === 'released')!;
  return { id: `resp-${partyId}-${decision.version}`, decisionId: decision.id, partyId, response, lineId, reason: response === 'reconsider' ? 'Ten is too early on weekends.' : '', createdAt: new Date().toISOString() };
};
const setAnswers = (list: PartyResponse[]) => act(() => { useMediationStore.setState(s => ({ rooms: { ...s.rooms, [theDispute().id]: { ...room(), responses: [...room().responses, ...list] } } })); });

beforeEach(() => {
  localStorage.clear();
  flags.disputes = true;
  flags.mediation = true;
  useBuildingStore.setState({ board: BOARD });
  useAuthStore.setState({ buildingMembers: UNITS.map((u, i) => ({ id: `m${i}`, name: u.owner, email: u.email, unit: u.number })) as never });
  useFinancialStore.setState({ units: UNITS as never, unitDocuments: [] });
  useIssuesStore.setState({ cases: [{ ...ACTION }] });
  useLetterStore.setState({ letters: [] });
  useDisputesStore.setState({ disputes: [], parties: [], terms: [], events: [], roster: [], saveError: null });
  useMediationStore.getState().reset();
  signIn('Robert Mitchell');
});

describe('Opening a mediation from an action', () => {
  it('asks who it is between only where mediation is on', () => {
    flags.mediation = false;
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    expect(screen.queryByRole('navigation', { name: 'Who is this between?' })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Where did it start?' })).toBeTruthy();
  });

  it('starts on "Two owners" for a neighbor conflict, and swaps back to the board form', () => {
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    const between = screen.getByRole('navigation', { name: 'Who is this between?' });
    expect(within(between).getByRole('button', { name: 'Two owners' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('The board is not a party here, so this runs as a sealed mediation.')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Where did it start?' })).toBeNull();
    fireEvent.click(within(between).getByRole('button', { name: 'An owner and the board' }));
    expect(screen.getByRole('navigation', { name: 'Where did it start?' })).toBeTruthy();
  });

  it('will not open with fewer than three issues', () => {
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    fireEvent.change(screen.getByLabelText("The second owner's unit"), { target: { value: '3B' } });
    const open = () => screen.getByRole('button', { name: 'Open the mediation and invite Dana and Sam' }) as HTMLButtonElement;
    expect(open().disabled).toBe(false);
    for (const label of ['Noise during the day', 'Smoke or smells', 'Shared wall or floor', 'Who pays for any fix']) fireEvent.click(screen.getByRole('button', { name: label }));
    expect(screen.getByRole('button', { name: 'Smoke or smells' }).getAttribute('aria-pressed')).toBe('false');
    expect(open().disabled).toBe(true);
    expect(document.querySelector('[data-issue-problem]')!.textContent).toBe('Pick at least 3 for them to rank.');
    fireEvent.change(screen.getByLabelText('Add an issue'), { target: { value: 'Bins on the landing' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(open().disabled).toBe(false);
  });

  it('never offers a board member who lives in either unit, or who holds the action', () => {
    renderAt('/boardroom?view=case:a1');
    fireEvent.click(screen.getByRole('button', { name: 'Flag a dispute' }));
    fireEvent.change(screen.getByLabelText("The second owner's unit"), { target: { value: '2A' } });
    const select = screen.getByLabelText('Mediator') as HTMLSelectElement;
    const offered = [...select.options].map(o => o.textContent);
    expect(offered).toEqual(['David Chen, Treasurer', 'Someone from outside the building']);
    expect(screen.getByText(/Jennifer Adams, Vice President: Lives in unit 2A/)).toBeTruthy();
    expect(screen.getByText(/Robert Mitchell, President: Is in an open case involving unit 4B/)).toBeTruthy();
    // An outside mediator cannot be set up here yet, so the button gives way to saying so.
    fireEvent.change(select, { target: { value: 'outside' } });
    expect(screen.queryByRole('button', { name: /^Open the mediation/ })).toBeNull();
    expect(screen.getByText(/Outside mediators are not set up in the app yet/)).toBeTruthy();
  });

  it('opens it: the action goes on hold, two invitations wait as drafts, and the opener sees only a status', async () => {
    await openIt();
    const d = theDispute();
    expect(d).toMatchObject({ track: 'mediation', title: 'Between Unit 4B and Unit 3B: Noise after quiet hours', leadUserId: 'bm2', step: 'hear', status: 'open', caseId: 'a1' });
    expect(d.submitBy && d.decideBy && d.decideBy > d.submitBy).toBeTruthy();
    expect(useIssuesStore.getState().cases[0]).toMatchObject({ status: 'on-hold', holdReason: HOLD_REASON(d.id) });
    const drafts = useLetterStore.getState().letters;
    expect(drafts.map(l => [l.templateName, l.status, l.unitNumber]).sort()).toEqual([[INVITE_TEMPLATE, 'draft', '3B'], [INVITE_TEMPLATE, 'draft', '4B']]);
    const toDana = drafts.find(l => l.unitNumber === '4B')!.body;
    expect(toDana).toMatch(/^Dana, the board would like to help you and a neighbor sort out Noise after quiet hours/);
    expect(toDana).toContain('Only Jennifer, who is acting as mediator, will read what you write.');
    expect(toDana).not.toMatch(/Sam|3B|other party|—/);
    expect(room().issues.length).toBe(6);

    // Robert opened it but does not mediate it.
    renderAt(`/boardroom?view=dispute:${d.id}`);
    expect(page()).toBeNull();
    expect(document.querySelector('[data-page="ux2-boardroom-mediation-status"]')).toBeTruthy();
    expect(screen.getByText('This is a sealed mediation. Only the mediator can open it.')).toBeTruthy();
    expect(screen.getByText('Unit 4B and Unit 3B')).toBeTruthy();
    expect(screen.getByText('Jennifer Adams, Vice President')).toBeTruthy();
    expect(screen.getByText('Inviting')).toBeTruthy();
  });

  it('shows the rest of the board one row with a stage, and a strip on the action', async () => {
    await openIt();
    const list = renderAt('/boardroom?tab=open');
    fireEvent.click(screen.getByRole('button', { name: /Disputes · 1/ }));
    const row = document.querySelector(`[data-dispute="${theDispute().id}"]`)!;
    expect(row.textContent).toContain('Between Unit 4B and Unit 3B: Noise after quiet hours');
    expect(row.textContent).toContain('Inviting');
    expect(row.textContent).toContain('Jennifer Adams');
    list.unmount();
    renderAt('/boardroom?view=case:a1');
    expect(document.querySelector('[data-mediation-strip]')!.textContent).toContain('A sealed mediation is open on this action. Mediator: Jennifer Adams. Stage: Inviting.');
    expect(document.querySelector('[data-dispute-strip]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Flag a dispute' })).toBeNull();
  });
});

describe('The mediation view, as the mediator', () => {
  it('runs from invitations to a filed agreement, and shows nothing until both have answered', async () => {
    await openIt();
    const id = theDispute().id;
    signIn('Jennifer Adams');
    renderAt(`/boardroom?view=dispute:${id}`);
    expect(page()).toBeTruthy();
    expect(screen.getByText('Mediator view. Only you see both sides. Nothing is shared until you release it.')).toBeTruthy();
    expect(screen.getByText('Dana Reyes, Unit 4B · Sam Ortiz, Unit 3B · mediated by you')).toBeTruthy();
    expect(screen.getByText('Send both invitations.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'They are sent' }));
    await waitFor(() => expect(screen.getByText(/^Waiting for both\. Due /)).toBeTruthy());

    // One answer in: who has answered, never what.
    enterAnswers('Dana', [1, 5, 4, 6, 2, 3], DANA_WORDS);
    await waitFor(() => expect(screen.getByText(/^Dana has answered\. Waiting for Sam/)).toBeTruthy());
    expect(room().submissions[0]).toMatchObject({ words: DANA_WORDS, enteredBy: 'bm2' });
    expect(document.body.textContent).not.toContain(DANA_WORDS);
    expect(document.querySelector('[data-words]')).toBeNull();
    expect(document.querySelector('[data-gap]')).toBeNull();
    expect(screen.getByText('Hidden until both have answered, so the first to answer does not shape how you read the second.')).toBeTruthy();
    expect(screen.getByText('You can write the decision once both have answered.')).toBeTruthy();

    enterAnswers('Sam', [4, 1, 2, 6, 5, 3], SAM_WORDS);
    await waitFor(() => expect(screen.getByText('Both have answered. Write the decision.')).toBeTruthy());
    expect(theDispute().step).toBe('trade');
    expect(document.querySelectorAll('[data-gap="easy_trade"]').length).toBeGreaterThan(0);
    expect(document.body.textContent).toContain(DANA_WORDS);
    expect(document.body.textContent).toContain(SAM_WORDS);

    // A draft from the gaps: every line has a prompt, so it cannot be released.
    fireEvent.click(screen.getByRole('button', { name: 'Start from the gaps' }));
    await waitFor(() => expect(room().decisions.length).toBe(1));
    const release = () => screen.getByRole('button', { name: 'Release the decision to Dana and Sam' }) as HTMLButtonElement;
    expect(release().disabled).toBe(true);
    expect(document.querySelector('[data-release-blocked]')!.textContent).toMatch(/lines? still ha(s|ve) a \[bracketed\] prompt/);
    expect(screen.getAllByText('Finish this line').length).toBe(room().lines.length);

    screen.getAllByLabelText('Decision line').forEach((el, i) => { fireEvent.change(el, { target: { value: `Agreed step ${i + 1}, starting at 10pm.` } }); fireEvent.blur(el); });
    [1, 2, 3].forEach(n => { const el = screen.getByLabelText(`Common ground ${n}`); fireEvent.change(el, { target: { value: `Both want this ${n}` } }); fireEvent.blur(el); });
    await waitFor(() => expect(document.querySelector('[data-release-blocked]')!.textContent).toBe('Write your reason first.'));
    const reason = screen.getByLabelText(/^Your reason/);
    fireEvent.change(reason, { target: { value: 'Each of you gives a little where it costs you least.' } });
    fireEvent.blur(reason);
    await waitFor(() => expect(release().disabled).toBe(false));

    // What is shared: the decision always, common ground by default, nothing else.
    const share = screen.getByLabelText('What gets shared when you release');
    const boxes = within(share).getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes.map(b => [b.checked, b.disabled])).toEqual([[true, true], [true, false], [false, false], [false, false]]);

    fireEvent.click(release());
    expect(screen.getByText('Both will see it at the same moment. You can still revise a line if one of them asks.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, release it to Dana and Sam' }));
    await waitFor(() => expect(theDispute().step).toBe('agreement'));
    expect(room().decisions[0]).toMatchObject({ status: 'released', version: 1 });
    const notices = useLetterStore.getState().letters.filter(l => l.status === 'sent');
    expect(notices.map(l => l.unitNumber).sort()).toEqual(['3B', '4B']);
    for (const n of notices) expect(n.body).toMatch(/^(Dana|Sam), the mediator's decision on Noise after quiet hours is ready for you under My Unit\.$/);
    expect(screen.getByText('Waiting for both.')).toBeTruthy();

    // One accepts, one asks for a line to be looked at again.
    const [dana, sam] = room().parties;
    const line = room().lines.find(l => l.decisionId === room().decisions[0].id)!;
    setAnswers([answer(dana.id, 'accept'), answer(sam.id, 'reconsider', line.id)]);
    expect(screen.getByText('Sam asked you to reconsider a line.')).toBeTruthy();
    expect(screen.getByText('Their reason: Ten is too early on weekends.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Revise that line' }));
    expect(screen.getByText('Releasing a revision asks both to answer again.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Revised line'), { target: { value: 'Agreed step, starting at 11pm on weekends.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Release the revision to Dana and Sam' }));
    await waitFor(() => expect(room().decisions.length).toBe(2));
    expect(room().decisions.map(x => [x.version, x.status])).toEqual([[1, 'superseded'], [2, 'released']]);
    // Revising clears both answers: each is asked again.
    expect(document.querySelectorAll('[data-answer]').length).toBe(2);
    document.querySelectorAll('[data-answer]').forEach(el => expect(el.textContent).toContain('No answer yet'));
    expect(screen.getByText('Waiting for both.')).toBeTruthy();

    // Both accept: close and file.
    setAnswers([answer(dana.id, 'accept'), answer(sam.id, 'accept')]);
    expect(screen.getByText('Both accepted. Close and file.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close the mediation and file the agreement' }));
    await waitFor(() => expect(theDispute().status).toBe('resolved'));
    await waitFor(() => expect(useFinancialStore.getState().unitDocuments.length).toBe(2));
    expect(theDispute()).toMatchObject({ step: 'closed' });
    expect(theDispute().checkinOn).toBeTruthy();
    expect(room().decisions[1].status).toBe('final');
    expect(useFinancialStore.getState().unitDocuments.map(x => [x.unitNumber, x.visibleToOwner, x.docType]).sort()).toEqual([['3B', true, 'mediation_agreement'], ['4B', true, 'mediation_agreement']]);
    const action = useIssuesStore.getState().cases[0];
    expect(action.status).toBe('open');
    expect(action.comms.map(m => m.subject)).toContain('Resolved by mediation.');

    // Nothing either owner wrote went anywhere the board can read.
    const outside = JSON.stringify([useLetterStore.getState().letters, action.comms, useDisputesStore.getState().events, theDispute()]);
    for (const words of [DANA_WORDS, SAM_WORDS, 'wants quiet nights', 'Ten is too early']) expect(outside).not.toContain(words);
  });

  it('keeps a line as written: the note stays sealed and the Outbox only says an answer is waiting', async () => {
    await openIt();
    const id = theDispute().id;
    signIn('Jennifer Adams');
    renderAt(`/boardroom?view=dispute:${id}`);
    fireEvent.click(screen.getByRole('button', { name: 'They are sent' }));
    enterAnswers('Dana', [1, 5, 4, 6, 2, 3], DANA_WORDS);
    await waitFor(() => expect(room().submissions.length).toBe(1));
    enterAnswers('Sam', [4, 1, 2, 6, 5, 3], SAM_WORDS);
    await waitFor(() => expect(theDispute().step).toBe('trade'));
    const [dana, sam] = room().parties;
    await act(async () => {
      const s = useMediationStore.getState();
      const decisionId = await s.saveDraft(id, { lines: [{ body: 'Quiet from 10pm.', asksPartyId: sam.id, basis: 'mine', issueId: null, sortOrder: 1 }], commonGround: ['Both want sleep'] }, 'bm2');
      await s.updateDecision(decisionId!, { reasonNote: 'A fair start.' });
      await s.release(decisionId!, 'Jennifer Adams');
    });
    setAnswers([answer(dana.id, 'accept'), answer(sam.id, 'reconsider', room().lines[0].id)]);
    fireEvent.click(screen.getByRole('button', { name: 'Keep it as written' }));
    const form = screen.getByRole('form', { name: 'Keep it as written, for Sam' });
    fireEvent.change(within(form).getByRole('textbox'), { target: { value: 'Ten matches the house rules for everyone.' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Keep it as written and tell Sam' }));
    await waitFor(() => expect(room().responses.find(r => r.partyId === sam.id)?.keptAt).toBeTruthy());
    expect(screen.getByText('Both accepted. Close and file.')).toBeTruthy();
    const draft = useLetterStore.getState().letters.find(l => l.subject === 'The mediator has answered your request')!;
    expect(draft).toMatchObject({ status: 'draft', unitNumber: '3B' });
    expect(JSON.stringify(useLetterStore.getState().letters)).not.toContain('Ten matches the house rules');
  });

  it('past the date with a side missing: more time, or close without a decision', async () => {
    await openIt();
    const id = theDispute().id;
    act(() => { useDisputesStore.setState(s => ({ disputes: s.disputes.map(d => ({ ...d, invitedAt: '2026-01-01T00:00:00Z', submitBy: '2026-01-05' })) })); });
    signIn('Jennifer Adams');
    renderAt(`/boardroom?view=dispute:${id}`);
    expect(screen.getByText(/^Neither has answered, and the date passed/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close without a decision' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close it and draft the note to Dana and Sam' }));
    await waitFor(() => expect(theDispute().status).toBe('withdrawn'));
    expect(useIssuesStore.getState().cases[0].status).toBe('open');
    const notes = useLetterStore.getState().letters.filter(l => l.subject === 'The mediation has been closed');
    expect(notes.map(l => [l.status, l.unitNumber]).sort()).toEqual([['draft', '3B'], ['draft', '4B']]);
    expect(new Set(notes.map(l => l.body)).size).toBe(1);
  });
});
