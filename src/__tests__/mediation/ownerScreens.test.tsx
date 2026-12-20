/**
 * The two owners' screens for a sealed mediation, on a demo building. Dana
 * (4B) is on screen throughout; Sam (3B) and the mediator act through the
 * store. Nothing Sam wrote may ever reach Dana's page.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useAuthStore } from '@/store/useAuthStore';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { useMediationStore } from '@/store/useMediationStore';
import MediationCard from '@/ux2/me/mediation/MediationCard';
import { useMyMediations } from '@/ux2/me/mediation/useMyMediations';
import { homeChip } from '@/ux2/me/mediation/ownerCopy';
import type { CaseTrackerCase } from '@/types/issues';

const flags = vi.hoisted(() => ({ disputes: true, mediation: true }));
vi.mock('@/components/TenantProvider', () => ({
  useTenantContext: () => ({ name: 'Sunny Acres', isDemo: true, status: 'active', tier: 'management_suite', pmSeat: false, features: { ...flags }, id: 't1' }),
}));

const BOARD = [
  { id: 'bm1', name: 'Robert Mitchell', role: 'President', email: 'robert@example.com', phone: '', term: '' },
  { id: 'bm2', name: 'Jennifer Adams', role: 'Vice President', email: 'jennifer@example.com', phone: '', term: '' },
];
const UNITS = [{ number: '4B', owner: 'Dana Reyes', email: 'dana@example.com' }, { number: '3B', owner: 'Sam Ortiz', email: 'sam@example.com' }, { number: '1A', owner: 'Lee Park', email: 'lee@example.com' }];
const ACTION = {
  id: 'a1', catId: 'enforcement', sitId: 'neighbor-conflicts', title: 'Noise after quiet hours', unit: '4B', owner: 'Dana Reyes', assignedTo: 'Robert Mitchell', assignedRole: 'President',
  approach: 'pre', status: 'open', priority: 'medium', created: '2026-12-01', notes: '', steps: [], linkedWOs: [], linkedLetterIds: [], linkedInvoiceIds: [], linkedMeetingIds: [],
  attachments: [], boardVotes: null, additionalApproaches: [], comms: [],
} as unknown as CaseTrackerCase;
const ISSUES = ['Noise after ten', 'A knock before a complaint', 'Rugs in the hallway'];
const SAM = ['SAM-WORDS I work late and nobody knocked.', 'SAM-OUTCOME A text before anything formal.', 'SAM-OWN The dog upstairs', 'SAM-REASON Ten is too early.', 'SAM-CHECKIN The rugs came up again.'];
const BASIS = 'BASIS-NOTE Sam ranked this last';
const BANNED = /\b(dispute|case|violation|complaint|complainant|respondent|the other party)\b/i;

const store = () => useMediationStore.getState();
const id = () => useDisputesStore.getState().disputes[0].id;
const room = () => store().rooms[id()];
const party = (unit: string) => room().parties.find(p => p.unitNumber === unit)!;
const released = () => room().decisions.find(d => d.status === 'released')!;

function Mine({ unit }: { unit: string }) {
  const views = useMyMediations();
  return (
    <div>
      <p data-testid="chip">{homeChip(views) ?? ''}</p>
      {views.map(v => <MediationCard key={v.dispute.id} view={v} firstName={unit === '4B' ? 'Dana' : 'Sam'} />)}
    </div>
  );
}
const signIn = (unit: string) => act(() => { useAuthStore.setState(s => ({ currentRole: 'RESIDENT', currentUser: { ...s.currentUser, id: `auth-${unit}`, name: unit === '4B' ? 'Dana Reyes' : 'Sam Ortiz', role: 'RESIDENT', unitNumber: unit, linkedUnits: [unit] } })); });
/** Sam acts through the store, then the page goes back to being Dana's. */
async function asSam(fn: () => Promise<unknown>) {
  await act(async () => { await store().loadMine(['3B']); await fn(); await store().loadMine(['4B']); });
}
const card = () => screen.getByLabelText('Between you and a neighbor');
/** Nothing Sam wrote, and no working note, is on the page or in Dana's view. */
function sealed() {
  const text = document.body.textContent ?? '';
  const view = JSON.stringify(store().partyViews);
  for (const secret of [...SAM, BASIS]) { expect(text).not.toContain(secret); expect(view).not.toContain(secret); }
  expect(text.replace(/A knock before a complaint/g, '')).not.toMatch(BANNED);
}

async function open() {
  await act(async () => {
    await store().openMediation({
      c: ACTION, a: { unitNumber: '4B', name: 'Dana Reyes', tenantUserId: null }, b: { unitNumber: '3B', name: 'Sam Ortiz', tenantUserId: null }, issues: ISSUES,
      mediator: { ...BOARD[1], title: 'Vice President' } as never, disputeType: 'neighbor', openedBy: null, openerName: 'Robert Mitchell', today: '2026-12-20',
    });
  });
  expect(useDisputesStore.getState().disputes.length).toBe(1);
}
const samAnswers = () => asSam(() => store().submit(id(), {
  rankings: [...room().issues.filter(i => !i.addedByPartyId).map((i, n) => ({ issueId: i.id, rank: 3 - n })), { issueId: 'own', rank: 4 }],
  words: SAM[0], goodOutcome: SAM[1], keepWordsPrivate: true, ownIssue: SAM[2],
}));
async function danaAnswers() {
  fireEvent.click(within(card()).getByRole('button', { name: 'Answer the three questions' }));
  fireEvent.change(screen.getByLabelText('2. What happened, in your words?'), { target: { value: 'The footsteps start at eleven.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send to the mediator only' }));
  await screen.findByText('Your side is in, Dana');
}
async function decide(share: { shareRankings?: boolean; shareWords?: boolean } = {}) {
  await act(async () => {
    const [first, second] = room().issues;
    const decisionId = (await store().saveDraft(id(), {
      commonGround: ['Sleep matters to you both'],
      lines: [
        { body: 'Quiet from ten on weeknights', asksPartyId: party('3B').id, basis: BASIS, issueId: first.id, sortOrder: 1 },
        { body: 'A knock or a text first', asksPartyId: party('4B').id, basis: BASIS, issueId: second.id, sortOrder: 2 },
      ],
    }, null))!;
    await store().updateDecision(decisionId, { reasonNote: 'Each of you gives one thing.', ...share });
    expect(await store().release(decisionId, 'Jennifer Adams')).toBe(true);
    await store().loadMine(['4B']);
  });
}

beforeEach(() => {
  localStorage.clear();
  flags.mediation = true;
  useBuildingStore.setState({ board: BOARD });
  useAuthStore.setState({ buildingMembers: UNITS.map((u, i) => ({ id: `m${i}`, name: u.owner, email: u.email, unit: u.number })) as never });
  useFinancialStore.setState({ units: UNITS as never, unitDocuments: [] });
  useIssuesStore.setState({ cases: [{ ...ACTION }] });
  useLetterStore.setState({ letters: [] });
  useDisputesStore.setState({ disputes: [], parties: [], terms: [], events: [], roster: [], saveError: null });
  store().reset();
  signIn('4B');
});

describe('An owner with a matter between them and a neighbor', () => {
  it('shows nothing where mediation is off, and nothing to an owner who is not in it', async () => {
    await open();
    flags.mediation = false;
    const off = render(<Mine unit="4B" />);
    expect(screen.queryByLabelText('Between you and a neighbor')).toBeNull();
    expect(screen.getByTestId('chip').textContent).toBe('');
    off.unmount();
    flags.mediation = true;
    signIn('1A');
    render(<Mine unit="1A" />);
    await act(async () => {});
    expect(screen.queryByLabelText('Between you and a neighbor')).toBeNull();
  });

  it('asks the three questions, and will not send without the owner\'s words', async () => {
    await open();
    render(<Mine unit="4B" />);
    await waitFor(() => expect(card()).toBeTruthy());
    expect(within(card()).getByRole('heading', { name: 'Noise after quiet hours' })).toBeTruthy();
    expect(card().textContent).not.toMatch(/4B|3B|Sam|Ortiz/);
    expect(card().querySelector('[data-status]')!.textContent).toMatch(/^Jennifer is acting as mediator and has three questions for you\. Please answer by /);
    expect(screen.getByTestId('chip').textContent).toBe('A question from the mediator');

    fireEvent.click(within(card()).getByRole('button', { name: 'Answer the three questions' }));
    const form = screen.getByRole('form', { name: 'Tell the mediator your side' });
    const send = within(form).getByRole('button', { name: 'Send to the mediator only' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    expect((within(form).getByLabelText('Keep my words private, even after the decision.') as HTMLInputElement).checked).toBe(true);
    const order = () => Array.from(form.querySelectorAll('[data-issue]')).map(li => li.querySelector('span.min-w-0')!.textContent);
    expect(order()).toEqual(ISSUES);
    expect((within(form).getByRole('button', { name: `Move ${ISSUES[0]} up` }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(form).getByRole('button', { name: `Move ${ISSUES[2]} up` }));
    expect(order()).toEqual([ISSUES[0], ISSUES[2], ISSUES[1]]);
    fireEvent.click(within(form).getByRole('button', { name: 'Add one of your own' }));
    fireEvent.change(within(form).getByLabelText('One of your own'), { target: { value: 'The stairwell light' } });
    expect(form.querySelectorAll('[data-issue]').length).toBe(4);

    fireEvent.change(within(form).getByLabelText('2. What happened, in your words?'), { target: { value: 'The footsteps start at eleven.' } });
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await screen.findByText('Your side is in, Dana');

    const mine = room().submissions.find(s => s.partyId === party('4B').id)!;
    expect(mine).toMatchObject({ words: 'The footsteps start at eleven.', keepWordsPrivate: true });
    expect(mine.rankings.map(r => r.rank).sort()).toEqual([1, 2, 3, 4]);
    expect(room().issues.find(i => i.addedByPartyId === party('4B').id)?.label).toBe('The stairwell light');
    expect(document.querySelector('[data-neighbor]')!.textContent).toBe('Not yet');
    expect(screen.getByText('Only the mediator can read what you wrote. Your neighbor cannot see it, and you cannot see theirs.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Change my answers' })).toBeTruthy();
    sealed();
  });

  it('before the decision, tells an owner only whether the neighbor has answered', async () => {
    await open();
    await samAnswers();
    render(<Mine unit="4B" />);
    await waitFor(() => expect(card()).toBeTruthy());
    expect(room().submissions.length).toBe(1);
    sealed();
    await danaAnswers();
    expect(document.querySelector('[data-neighbor]')!.textContent).toMatch(/^Answered /);
    expect(screen.getByTestId('chip').textContent).toBe('');
    sealed();
    // Sam's own issue is in the room, and not in anything Dana is given.
    expect(room().issues.some(i => i.label === SAM[2])).toBe(true);
    expect(store().partyViews[id()].issues.map(i => i.label)).toEqual(ISSUES);
  });

  it('shows the decision without the neighbor\'s rankings or words when sharing is off', async () => {
    await open();
    await samAnswers();
    render(<Mine unit="4B" />);
    await waitFor(() => expect(card()).toBeTruthy());
    await danaAnswers();
    await decide();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(card().querySelector('[data-status]')!.textContent).toBe("The mediator's decision is ready.");
    expect(screen.getByTestId('chip').textContent).toBe("The mediator's decision is ready");
    fireEvent.click(within(card()).getByRole('button', { name: 'Read the decision' }));

    expect(screen.getByText('Quiet from ten on weeknights')).toBeTruthy();
    expect(screen.getByText('Asks of your neighbor')).toBeTruthy();
    expect(screen.getByText('Asks of you')).toBeTruthy();
    expect(screen.getByLabelText('You both already agree on').textContent).toContain('Sleep matters to you both');
    expect(screen.getByText("The mediator's reason: Each of you gives one thing.")).toBeTruthy();
    expect(screen.queryByText('How you each ranked things')).toBeNull();
    expect(screen.queryByText('What your neighbor wrote')).toBeNull();
    expect(screen.getByText("You will see your neighbor's answer only after you give yours.")).toBeTruthy();
    sealed();
  });

  it('never passes on words their writer kept private, even when the mediator shares', async () => {
    await open();
    await samAnswers();
    render(<Mine unit="4B" />);
    await waitFor(() => expect(card()).toBeTruthy());
    await danaAnswers();
    await decide({ shareRankings: true, shareWords: true });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Read the decision' }));
    expect(screen.getByText('How you each ranked things')).toBeTruthy();
    expect(screen.queryByText('What your neighbor wrote')).toBeNull();
    expect(document.body.textContent).not.toContain(SAM[0]);
    expect(document.body.textContent).not.toContain(SAM[1]);
    expect(JSON.stringify(store().partyViews)).not.toContain(BASIS);
  });

  it('holds back the neighbor\'s answer until the owner gives their own, and never shows the neighbor\'s reason', async () => {
    await open();
    await samAnswers();
    render(<Mine unit="4B" />);
    await waitFor(() => expect(card()).toBeTruthy());
    await danaAnswers();
    await decide();
    const samLine = () => room().lines.find(l => l.decisionId === released().id && l.sortOrder === 1)!;
    await asSam(() => store().respond(id(), released().id, 'reconsider', samLine().id, SAM[3]));
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Read the decision' }));
    expect(document.querySelector('[data-neighbor-answer]')).toBeNull();
    expect(document.body.textContent).not.toMatch(/Your neighbor (accepted|asked)/);
    sealed();

    fireEvent.click(screen.getByRole('button', { name: 'Accept the decision' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Accept the decision' })).getByRole('button', { name: 'Yes, accept' }));
    await waitFor(() => expect(document.querySelector('[data-neighbor-answer]')).toBeTruthy());
    expect(document.querySelector('[data-neighbor-answer]')!.textContent).toBe('Your neighbor asked for one line to be looked at again.');
    expect(document.querySelector('[data-answers]')!.textContent).toMatch(/^AnswersYou accepted /);
    expect(screen.queryByRole('button', { name: 'Accept the decision' })).toBeNull();
    sealed();

    // The mediator changes the line Sam asked about. Both answer again.
    await act(async () => { expect(await store().revise(released().id, { id: samLine().id, body: 'Quiet from eleven on weeknights' }, 'Jennifer Adams')).toBe(true); await store().loadMine(['4B']); });
    expect(screen.getByText('The mediator changed one line. Please answer again.')).toBeTruthy();
    expect(screen.getByText('Quiet from eleven on weeknights')).toBeTruthy();
    expect(screen.getByText('Revised')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accept the decision' })).toBeTruthy();
    expect(document.querySelector('[data-answers]')).toBeNull();
    sealed();
  });

  it('needs a line and a reason to ask the mediator to look again', async () => {
    await open();
    await samAnswers();
    render(<Mine unit="4B" />);
    await waitFor(() => expect(card()).toBeTruthy());
    await danaAnswers();
    await decide();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    fireEvent.click(within(card()).getByRole('button', { name: 'Read the decision' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ask the mediator to look at one line again' }));
    const form = screen.getByRole('form', { name: 'Ask the mediator to look at one line again' });
    const send = within(form).getByRole('button', { name: 'Send to the mediator' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.change(within(form).getByRole('textbox'), { target: { value: 'I am away on weekdays.' } });
    expect(send.disabled).toBe(true);
    fireEvent.click(within(form).getAllByRole('radio')[1]);
    expect(send.disabled).toBe(false);
    fireEvent.click(send);
    await waitFor(() => expect(document.querySelector('[data-answers]')).toBeTruthy());
    expect(document.querySelector('[data-answers]')!.textContent).toContain('You asked for one line to be looked at again: “A knock or a text first”.');
    const mine = room().responses.find(r => r.partyId === party('4B').id)!;
    expect(mine).toMatchObject({ response: 'reconsider', reason: 'I am away on weekdays.' });

    // The mediator keeps it as written. Dana reads that; Sam's page would not.
    await act(async () => { expect(await store().keepAsWritten(id(), mine.id, 'The knock stays.')).toBe(true); await store().loadMine(['4B']); });
    expect(document.querySelector('[data-answers]')!.textContent).toContain('The mediator looked again and kept it as written. The knock stays.');
    await act(async () => { await store().loadMine(['3B']); });
    expect(JSON.stringify(store().partyViews)).not.toMatch(/I am away on weekdays|The knock stays/);
  });

  it('asks each owner, a month on, whether it is holding, and tells only the mediator', async () => {
    await open();
    await samAnswers();
    render(<Mine unit="4B" />);
    await waitFor(() => expect(card()).toBeTruthy());
    await danaAnswers();
    await decide();
    await asSam(() => store().respond(id(), released().id, 'accept'));
    await act(async () => { await store().respond(id(), released().id, 'accept'); });
    await act(async () => { expect(await store().finish(id(), 'resolved', 'Jennifer Adams')).toBe(true); await store().loadMine(['4B']); });
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(card().querySelector('[data-status]')!.textContent).toMatch(/^Resolved on .*\. The agreement is under Documents for this unit\.$/);
    expect(within(card()).queryByRole('button', { name: 'Tell the mediator' })).toBeNull();

    // A month later.
    act(() => { useDisputesStore.setState(s => ({ disputes: s.disputes.map(d => ({ ...d, checkinOn: '2026-01-01' })) })); });
    await asSam(() => store().checkin(id(), false, SAM[4]));
    expect(card().querySelector('[data-status]')!.textContent).toBe('It has been a month. Is it holding?');
    fireEvent.click(within(card()).getByRole('button', { name: 'Tell the mediator' }));
    fireEvent.click(screen.getByRole('button', { name: 'Not really' }));
    const form = screen.getByRole('form', { name: 'What has not held' });
    expect((within(form).getByRole('button', { name: 'Send to the mediator' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(form).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, it is working' }));
    await waitFor(() => expect(room().checkins?.length).toBe(2));
    expect(room().checkins!.find(k => k.partyId === party('4B').id)).toMatchObject({ holding: true });
    expect(store().partyViews[id()].checkin).toMatchObject({ due: false, holding: true });
    sealed();
  });
});
