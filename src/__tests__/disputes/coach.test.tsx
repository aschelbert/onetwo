/**
 * The coach: the card on the dispute view, talk mode and the form after a
 * talk on their own, then through Board Room on a demo building.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import libraryCsv from '../../../supabase/seed/coach_plays.csv?raw';
import { parseLibrary } from '@/lib/disputes/parseLibrary';
import { useAuthStore } from '@/store/useAuthStore';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { useCoachStore } from '@/store/useCoachStore';
import { HOLD_REASON } from '@/ux2/boardroom/disputes/defaults';
import CoachCard from '@/ux2/boardroom/disputes/coach/CoachCard';
import TalkMode, { SHOWN_AFTER_MS } from '@/ux2/boardroom/disputes/coach/TalkMode';
import AfterTalkForm from '@/ux2/boardroom/disputes/coach/AfterTalkForm';
import { SAFETY_NOTE } from '@/ux2/boardroom/disputes/coach/talk';
import type { CoachPlay, Dispute, DisputeParty } from '@/types/disputes';
import type { CaseTrackerCase } from '@/types/issues';
import type { Unit } from '@/types/financial';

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

const LIBRARY: CoachPlay[] = parseLibrary(libraryCsv).map(p => ({ ...p, status: 'active' }));
const VALUES = { first_name: 'Dana', unit: '4B' };
const D = { disputeType: 'delinquent_accounts', step: 'hear', origin: 'call', temperature: 'heated' } as Pick<Dispute, 'disputeType' | 'step' | 'origin' | 'temperature'>;
const noop = () => {};
const line = () => screen.getByRole('region', { name: 'A line to try' });

describe('CoachCard', () => {
  const card = (plays: CoachPlay[], over: Partial<Parameters<typeof CoachCard>[0]> = {}) =>
    render(<CoachCard dispute={D} plays={plays} values={VALUES} ownerFirst="Dana" canTalk onStartTalk={noop} onSafetyEnd={noop} onAddPlay={noop} {...over} />);

  it('says the coach is not turned on when the building has no active plays, and shows nothing else', () => {
    card([]);
    const c = screen.getByLabelText('Coach');
    expect(within(c).getByText('The coach is not turned on for this building yet.')).toBeTruthy();
    expect(within(c).queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('region', { name: 'A line to try' })).toBeNull();
  });

  it('shows a filled line for the moment picked, and pages to another way to say it', () => {
    card(LIBRARY);
    expect(screen.getByRole('heading', { name: 'What to say next to Dana' })).toBeTruthy();
    const pill = screen.getByRole('button', { name: 'Raised voice' });
    fireEvent.click(pill);
    expect(pill.getAttribute('aria-pressed')).toBe('true');
    const first = line().querySelector('p')!.textContent!;
    expect(first.length).toBeGreaterThan(10);
    expect(first).not.toMatch(/[{}]/);
    expect(within(line()).getByText(/^1 of \d+$/)).toBeTruthy();
    fireEvent.click(within(line()).getByRole('button', { name: 'Another way to say it' }));
    expect(within(line()).getByText(/^2 of \d+$/)).toBeTruthy();
    expect(line().querySelector('p')!.textContent).not.toBe(first);
    expect(line().getAttribute('aria-live')).toBe('polite');
  });

  it('fills the first name the app knows and leaves spoken blanks as prompts in italics', () => {
    const play = (id: string, say: string): CoachPlay => ({ id, tenantId: null, moment: 'raised_voice', temperature: 'any', disputeType: 'any', step: 'any', channel: 'any', technique: 'mirror', say, thenDo: 'Wait.', avoid: 'The rule.', status: 'active', shownCount: 0, cooledCount: 0 });
    card([play('A', '{first_name}, you said {mirror_last_words}?')]);
    fireEvent.click(screen.getByRole('button', { name: 'Raised voice' }));
    expect(line().querySelector('p')!.textContent).toBe('Dana, you said [their last few words]?');
    expect(line().querySelector('em')!.textContent).toBe('[their last few words]');
    expect(within(line()).getByText('Repeat their last words')).toBeTruthy();
    expect(within(line()).getByText('Then:')).toBeTruthy();
    expect(within(line()).getByText('Leave out:')).toBeTruthy();
  });

  it('offers to add a play when there is none for the moment, and saves it for the building', () => {
    const onAddPlay = vi.fn();
    card(LIBRARY.filter(p => p.moment !== 'raised_voice'), { onAddPlay });
    fireEvent.click(screen.getByRole('button', { name: 'Raised voice' }));
    expect(within(line()).getByText('No play for this yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add what you would say' }));
    const form = screen.getByRole('form', { name: 'Add what you would say' });
    expect(within(form).getByText('Raised voice')).toBeTruthy();
    expect(within(form).getByText("Only your building's board sees this.")).toBeTruthy();
    fireEvent.change(within(form).getByLabelText('What would you say?'), { target: { value: 'What would make this fair to you?' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save for this building' }));
    expect(onAddPlay).toHaveBeenCalledWith({ say: 'What would make this fair to you?', thenDo: '', avoid: '', moment: 'raised_voice', disputeType: 'delinquent_accounts', channel: 'any', technique: 'calibrated_question' });
  });

  it('opens the safety card with no line to say, and ends from it', () => {
    const onSafetyEnd = vi.fn();
    card(LIBRARY, { onSafetyEnd });
    fireEvent.click(screen.getByRole('button', { name: 'Someone is being threatened' }));
    const safety = screen.getByLabelText('Safety');
    expect(within(safety).getByText('End the conversation now.')).toBeTruthy();
    expect(screen.queryByText(/What to say next/)).toBeNull();
    expect(screen.queryByRole('region', { name: 'A line to try' })).toBeNull();
    expect(safety.querySelector('a')).toBeNull();
    fireEvent.click(within(safety).getByRole('button', { name: 'End the talk and note it' }));
    expect(onSafetyEnd).toHaveBeenCalledTimes(1);
  });

  it('asks how the talk is happening before it starts one', () => {
    const onStartTalk = vi.fn();
    card(LIBRARY, { onStartTalk });
    fireEvent.click(screen.getByRole('button', { name: 'Start a talk' }));
    const ask = screen.getByRole('group', { name: 'Start a talk' });
    expect(within(ask).getByRole('button', { name: 'On a call' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(ask).getByRole('button', { name: 'In person' }));
    fireEvent.click(within(ask).getByRole('button', { name: 'Start' }));
    expect(onStartTalk).toHaveBeenCalledWith('in_person');
  });
});

describe('TalkMode', () => {
  const talk = (over: Partial<Parameters<typeof TalkMode>[0]> = {}) =>
    render(<TalkMode dispute={D} plays={LIBRARY} values={VALUES} ownerFirst="Dana" unit="4B" channel="call" onTemperature={noop} onBack={noop} onSave={noop} onSafetyEnd={noop} onAddPlay={noop} {...over} />);

  it('shows the goal for the step and the pause hint only at Hostile', () => {
    const { unmount } = talk();
    expect(screen.getByRole('heading', { name: 'Talk with Dana, Unit 4B' })).toBeTruthy();
    expect(screen.getByText('Goal: they feel heard. No proposals today.')).toBeTruthy();
    expect(screen.queryByText('Offer a pause. Nothing good gets decided at this temperature.')).toBeNull();
    unmount();
    talk({ dispute: { ...D, temperature: 'hostile' } });
    expect(screen.getByText('Offer a pause. Nothing good gets decided at this temperature.')).toBeTruthy();
  });

  it('sends a temperature change up when a level is tapped', () => {
    const onTemperature = vi.fn();
    talk({ onTemperature });
    const group = screen.getByRole('group', { name: 'How hot is it now?' });
    expect(within(group).getByRole('button', { name: 'Heated' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(group).getByRole('button', { name: 'Hostile' }));
    expect(onTemperature).toHaveBeenCalledWith('hostile');
  });

  it('the safety button ends the talk without the after-talk form', () => {
    const onSafetyEnd = vi.fn();
    const onSave = vi.fn();
    talk({ onSafetyEnd, onSave });
    fireEvent.click(screen.getByRole('button', { name: 'Someone is being threatened' }));
    expect(screen.queryByRole('region', { name: 'A line to try' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'End the talk and note it' }));
    expect(onSafetyEnd).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByRole('form', { name: 'Log the talk' })).toBeNull();
  });

  it('"Call a pause" falls back to a pause line when the library has no pause play for the moment', () => {
    talk({ plays: LIBRARY.filter(p => p.technique !== 'pause') });
    fireEvent.click(screen.getByRole('button', { name: 'Call a pause' }));
    expect(line().textContent).toContain('Can we stop here and pick it up tomorrow?');
    fireEvent.click(screen.getByRole('button', { name: 'Back to the plays' }));
    expect(line().textContent).not.toContain('pick it up tomorrow');
  });

  it('logs a play tapped as said and one left on screen for three seconds, each once', () => {
    vi.useFakeTimers();
    try {
      const onSave = vi.fn();
      talk({ onSave });
      fireEvent.click(screen.getByRole('button', { name: 'Raised voice' }));
      fireEvent.click(within(line()).getByRole('button', { name: 'I said this' }));
      expect(within(line()).getByText('Noted.')).toBeTruthy();
      fireEvent.click(within(line()).getByRole('button', { name: 'Another way to say it' }));
      act(() => { vi.advanceTimersByTime(SHOWN_AFTER_MS - 100); });
      expect(within(line()).queryByText('Noted.')).toBeNull();
      act(() => { vi.advanceTimersByTime(200); });
      expect(within(line()).getByText('Noted.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'End and log it' }));
      const form = screen.getByRole('form', { name: 'Log the talk' });
      expect(within(form).getAllByRole('checkbox')).toHaveLength(2);
      fireEvent.click(within(form).getByRole('button', { name: 'Calm' }));
      fireEvent.click(within(form).getByRole('button', { name: 'Save and go back' }));
      const [end, , results] = onSave.mock.calls[0];
      expect(end).toBe('calm');
      expect(results).toHaveLength(2);
      expect(results.every((r: { cooled: boolean; moment: string; tempBefore: string }) => r.cooled && r.moment === 'raised_voice' && r.tempBefore === 'heated')).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it('a talk with no taps and "Back to the dispute" records nothing', () => {
    const onSave = vi.fn();
    const onBack = vi.fn();
    talk({ onSave, onBack });
    fireEvent.click(screen.getByRole('button', { name: 'Back to the dispute' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('AfterTalkForm', () => {
  const SHOWN = [{ playId: 'P010', moment: 'raised_voice', tempBefore: 'heated' as const, say: 'one two three four five six seven eight nine ten' }];
  it('prechecks "This helped" when it ended cooler, and unchecking overrides it', () => {
    const onSave = vi.fn();
    render(<AfterTalkForm current="heated" shown={SHOWN} onSave={onSave} onDiscard={noop} />);
    const box = screen.getByRole('checkbox', { name: 'This helped' }) as HTMLInputElement;
    expect(screen.getByText('one two three four five six seven eight…')).toBeTruthy();
    expect(screen.getByText('For the board only.')).toBeTruthy();
    expect(box.checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Tense' }));
    expect(box.checked).toBe(true);
    fireEvent.click(box);
    fireEvent.change(screen.getByLabelText('Anything to remember?'), { target: { value: 'Call back Tuesday.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and go back' }));
    expect(onSave).toHaveBeenCalledWith('tense', 'Call back Tuesday.', { P010: false });
  });
});

/* ── through Board Room ───────────────────────────────────────────────── */

const BOARD = [
  { id: 'bm1', name: 'Robert Mitchell', role: 'President', email: 'robert@example.com', phone: '', term: '' },
  { id: 'bm2', name: 'Jennifer Adams', role: 'Vice President', email: 'jennifer@example.com', phone: '', term: '' },
];
const ACTION = {
  id: 'a1', catId: 'financial', sitId: 'delinquent-accounts', title: 'Late fee on November dues', unit: '4B', owner: 'Dana Reyes', assignedTo: 'Robert Mitchell', assignedRole: 'President',
  approach: 'pre', status: 'on-hold', holdReason: HOLD_REASON('dsp-1'), priority: 'medium', created: '2026-12-01', notes: '', steps: [{ id: 's0', s: 'Send the notice', done: false, doneDate: null, userNotes: '' }],
  linkedWOs: [], linkedLetterIds: [], linkedInvoiceIds: [], linkedMeetingIds: [], attachments: [], boardVotes: null, additionalApproaches: [], comms: [],
} as unknown as CaseTrackerCase;
const UNIT = { number: '4B', owner: 'Dana Reyes', email: 'dana@example.com', phone: '', monthlyFee: 450, votingPct: 2, status: 'OCCUPIED', balance: 0, moveIn: null, sqft: 900, bedrooms: 2, parking: null, payments: [], lateFees: [], specialAssessments: [], stripeCustomerId: null } as unknown as Unit;
const dispute = (over: Partial<Dispute> = {}): Dispute => ({
  id: 'dsp-1', caseId: 'a1', title: 'Unit 4B disputes Late fee on November dues', track: 'board_party', origin: 'call', originRef: null, disputeType: 'delinquent_accounts',
  unitNumber: '4B', temperature: 'heated', step: 'hear', status: 'open', leadUserId: 'bm2', leadRole: 'Vice President', openedBy: 'bm1', feesPaused: true,
  legalRef: null, unknowns: [], groundRules: [], openedAt: '2026-12-10T15:00:00Z', closedAt: null, checkinOn: null, checkin: {}, ...over,
});
const party = (side: 'owner' | 'board'): DisputeParty => ({
  id: `dsp-p-${side}`, disputeId: 'dsp-1', side, tenantUserId: null, unitNumber: side === 'owner' ? '4B' : null, displayName: side === 'owner' ? 'Dana Reyes' : 'The board',
  positionText: '', interests: [], summaryText: null, summarySentAt: null, confirmedAt: null, correctionText: null,
});
function signIn(name: string, role: 'BOARD_MEMBER' | 'RESIDENT' = 'BOARD_MEMBER') {
  const email = BOARD.find(b => b.name === name)?.email ?? 'dana@example.com';
  useAuthStore.setState(s => ({ currentRole: role, currentUser: { ...s.currentUser, id: `auth-${name}`, name, email, role, unitNumber: '', linkedUnits: [] } }));
}
const renderBoard = (query = '') => render(
  <MemoryRouter initialEntries={[`/boardroom?view=dispute:dsp-1${query}`]}>
    <Routes><Route path="/boardroom" element={<BoardRoomModule />} /><Route path="*" element={<div data-testid="elsewhere" />} /></Routes>
  </MemoryRouter>,
);
const st = () => useDisputesStore.getState();

describe('the coach in Board Room', () => {
  beforeEach(() => {
    localStorage.clear();
    flags.disputes = true;
    useBuildingStore.setState({ board: BOARD });
    useAuthStore.setState({ buildingMembers: [] as never });
    useIssuesStore.setState({ cases: [{ ...ACTION }] });
    useFinancialStore.setState({ units: [{ ...UNIT }], unitInvoices: [], unitDocuments: [], tenantId: null } as never);
    useLetterStore.setState({ letters: [] });
    useDisputesStore.setState({ disputes: [dispute()], parties: [party('owner'), party('board')], terms: [], events: [], roster: [], agreements: [], signatures: [], plans: [], saveError: null });
    useCoachStore.setState({ plays: [], loadedFor: null, ready: false });
    signIn('Jennifer Adams');
  });

  it('shows the full coach on the demo building, with the owner\'s first name filled in', async () => {
    renderBoard();
    const coach = await screen.findByLabelText('Coach');
    expect(useCoachStore.getState().plays).toHaveLength(181);
    expect(within(coach).getByText('Coach · only you see this')).toBeTruthy();
    expect(within(coach).getByRole('heading', { name: 'What to say next to Dana' })).toBeTruthy();
    fireEvent.click(within(coach).getByRole('button', { name: 'Raised voice' }));
    expect(within(coach).getByRole('region', { name: 'A line to try' }).textContent).not.toMatch(/[{}]/);
  });

  it('a talk from the Next card logs one talk and one play per play shown, and moves the temperature', async () => {
    renderBoard();
    await screen.findByLabelText('Coach');
    fireEvent.click(within(screen.getByLabelText('Next')).getByRole('button', { name: 'Start a talk' }));
    fireEvent.click(within(screen.getByLabelText('Next')).getByRole('button', { name: 'Start' }));
    const talk = await screen.findByRole('region', { name: 'Talk with Dana' });
    expect(screen.queryByLabelText('Next')).toBeNull();
    expect(screen.queryByLabelText('What has happened')).toBeNull();
    fireEvent.click(within(talk).getByRole('button', { name: 'Raised voice' }));
    fireEvent.click(within(talk).getByRole('button', { name: 'I said this' }));
    fireEvent.click(within(talk).getByRole('button', { name: 'End and log it' }));
    const form = within(talk).getByRole('form', { name: 'Log the talk' });
    fireEvent.click(within(form).getByRole('button', { name: 'Tense' }));
    expect((within(form).getByRole('checkbox', { name: 'This helped' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.change(within(form).getByLabelText('Anything to remember?'), { target: { value: 'They want it in writing.' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save and go back' }));
    await waitFor(() => expect(st().events.filter(e => e.kind === 'play_used')).toHaveLength(1));
    expect(st().disputes[0].temperature).toBe('tense');
    const talks = st().events.filter(e => e.kind === 'talk');
    expect(talks).toHaveLength(1);
    expect(talks[0].body).toBe('Talked with Dana on a call. They want it in writing.');
    const used = st().events.find(e => e.kind === 'play_used')!;
    expect(used).toMatchObject({ moment: 'raised_voice', tempBefore: 'heated', tempAfter: 'tense' });
    expect(used.playId).toMatch(/^P\d+$/);
    // At the hearing step, saving offers the write-down.
    fireEvent.click(await screen.findByRole('button', { name: 'Write down what they said' }));
    await screen.findByLabelText('Next');
    expect(screen.getByLabelText('What has happened').textContent).toContain('Talked with Dana on a call.');
    expect(screen.queryByRole('region', { name: 'Talk with Dana' })).toBeNull();
  });

  it('ending for safety leaves talk mode, reads Hostile and notes it, with no talk logged', async () => {
    renderBoard('&talk=1');
    const talk = await screen.findByRole('region', { name: 'Talk with Dana' });
    fireEvent.click(within(talk).getByRole('button', { name: 'Someone is being threatened' }));
    fireEvent.click(within(talk).getByRole('button', { name: 'End the talk and note it' }));
    await waitFor(() => expect(st().events.some(e => e.kind === 'note' && e.body === SAFETY_NOTE)).toBe(true));
    expect(st().disputes[0].temperature).toBe('hostile');
    expect(st().events.some(e => e.kind === 'talk' || e.kind === 'play_used')).toBe(false);
    await screen.findByLabelText('Next');
  });

  it('gives the Next card a "Start a talk" button at hear, confirm and trade only', async () => {
    for (const [step, shown] of [['cool_down', false], ['hear', true], ['agreement', false]] as const) {
      useDisputesStore.setState({ disputes: [dispute({ step, temperature: 'tense' })] });
      const { unmount } = renderBoard();
      const next = await screen.findByLabelText('Next');
      expect(!!within(next).queryByRole('button', { name: 'Start a talk' }), step).toBe(shown);
      unmount();
    }
  });

  it('someone who is not the lead gets the coach to read, and no way to start a talk', async () => {
    signIn('Robert Mitchell');
    renderBoard('&talk=1');
    const coach = await screen.findByLabelText('Coach');
    expect(screen.queryByRole('region', { name: 'Talk with Dana' })).toBeNull();
    expect(within(coach).queryByRole('button', { name: 'Start a talk' })).toBeNull();
  });

  it('shows no coach on a closed dispute or with the flag off', async () => {
    useDisputesStore.setState({ disputes: [dispute({ status: 'resolved', closedAt: '2026-12-12T10:00:00Z' })] });
    const { unmount } = renderBoard();
    await screen.findByLabelText('Next');
    expect(screen.queryByLabelText('Coach')).toBeNull();
    unmount();
    flags.disputes = false;
    useDisputesStore.setState({ disputes: [dispute()] });
    renderBoard();
    expect(screen.queryByLabelText('Coach')).toBeNull();
    expect(screen.queryByText(/only you see this/)).toBeNull();
  });
});
