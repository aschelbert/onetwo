import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useMeetingsStore } from '@/store/useMeetingsStore';
import { useMeetingRecordStore } from '@/store/useMeetingRecordStore';
import { itemsOf, type AgendaItem } from '@/ux2/community/meetingRecord';
import type { ItemFloor } from '@/ux2/community/floor/types';

const flags = vi.hoisted(() => ({ recess: true }));
vi.mock('@/components/TenantProvider', () => ({
  useTenantContext: () => ({ name: 'Sunny Acres', isDemo: false, status: 'active', tier: 'management_suite', pmSeat: true, features: { recess: flags.recess }, id: 't1' }),
}));
vi.mock('@/features/property-log/PropertyLogPage', () => ({ default: () => <div /> }));
vi.mock('@/features/community/CommunityRoomPage', () => ({ default: () => <div /> }));
vi.mock('@/features/boardroom/BoardRoomPage', () => ({ default: () => <div /> }));
vi.mock('@/features/elections/ElectionsPage', () => ({ default: () => <div /> }));
vi.mock('@/ux2/community/notify', () => ({ emailAnnouncement: async () => ({ sent: 0, note: '' }) }));

import CommunityModule from '@/ux2/community/CommunityModule';

const items: AgendaItem[] = [
  { id: 'i-order', title: 'Call to order', kind: 'procedure', minutes: '', attachments: [], startedAt: '2099-01-10T19:00:00Z', endedAt: '2099-01-10T19:02:00Z' },
  { id: 'i-roof', title: 'Roof contract', kind: 'decision', minutes: 'Two bids were reviewed.', attachments: [], startedAt: '2099-01-10T19:02:00Z', vote: { who: 'board', question: 'Approve the roof contract?', threshold: 'majority_board', status: 'open', movedBy: 'David Chen', rollCall: { 'David Chen': 'recused' } } },
  { id: 'i-pets', title: 'Pet policy', kind: 'discussion', minutes: '', attachments: [] },
];
const slowedFloor = (over: Partial<ItemFloor> = {}): ItemFloor => ({
  slowedAt: '2099-01-10T19:10:00Z', slowedBy: 'Robert Mitchell', concern: 'more_bids', question: 'Should the board get another bid before it decides on roof contract?', speakerSeconds: 120,
  queue: [{ id: 's1', name: 'Karen Liu', unit: '201', kind: 'owner', turns: 1, status: 'done' }, { id: 's2', name: 'Thomas Baker', kind: 'board', turns: 1, status: 'done' }],
  ...over,
});
let meetingId = '';
let nextId = '';
const meeting = (id = meetingId) => useMeetingsStore.getState().meetings.find(m => m.id === id)!;
const roofItem = () => meeting().items!.find(i => i.id === 'i-roof')!;
const floor = () => useMeetingRecordStore.getState().privateOf(meetingId).floor?.['i-roof'];
const roof = () => screen.getByRole('article', { name: /Roof contract/ });

function setup(over: Record<string, unknown> = {}, fl: ItemFloor = slowedFloor()) {
  const board = useMeetingsStore.getState().meetings.filter(m => m.type === 'BOARD' && m.id !== 'mtg4');
  meetingId ||= board[0].id;
  nextId ||= board[1].id;
  useMeetingsStore.getState().updateMeeting(meetingId, { date: '2099-01-10', items, noticeSentAt: '2098-12-30T12:00:00Z', startedAt: '2099-01-10T19:00:00Z', endedAt: null, status: 'IN_PROGRESS', minutesApprovedAt: null, minutesApprovals: [], session: { currentItemId: 'i-roof' }, ...over });
  useMeetingsStore.getState().updateMeeting(nextId, { date: '2099-02-14', status: 'SCHEDULED', items: undefined, agenda: ['Call to order'] });
  useMeetingRecordStore.setState({ privateByMeeting: { [meetingId]: { attachments: [], attendance: [], floor: { 'i-roof': fl } } } });
  return render(
    <MemoryRouter initialEntries={[`/community?tab=meetings&meeting=${meetingId}`]}>
      <Routes><Route path="/community" element={<CommunityModule />} /><Route path="/boardroom" element={<div>Board Room</div>} /></Routes>
    </MemoryRouter>,
  );
}
const parkButton = () => within(roof()).getByRole('button', { name: /^Park it/ });
const primary = () => within(roof()).getByRole('button', { name: /^Table this item and assign/ });

describe('Park it', () => {
  beforeEach(() => { localStorage.clear(); flags.recess = true; useAuthStore.setState({ currentRole: 'BOARD_MEMBER' }); });

  it('opens the form inline, with the primary button off until an ask is picked', () => {
    setup();
    fireEvent.click(parkButton());
    const form = within(roof()).getByRole('form', { name: 'Park this item' });
    expect(within(form).getByText(/brings back options, not positions/)).toBeTruthy();
    expect((primary() as HTMLButtonElement).disabled).toBe(true);
    const ask = within(form).getByRole('button', { name: 'Another bid' });
    expect(ask.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(ask);
    expect(ask.getAttribute('aria-pressed')).toBe('true');
    expect((primary() as HTMLButtonElement).disabled).toBe(false);
  });

  it('pairs the first eligible board member with the owner, names both on the button, and says who was not offered', () => {
    setup();
    fireEvent.click(parkButton());
    expect(primary().textContent).toBe('Table this item and assign Jennifer Adams and Karen Liu');
    expect(within(roof()).getByText('Not offered: the Treasurer, recused on this item.')).toBeTruthy();
    const first = within(roof()).getByLabelText('First person') as HTMLSelectElement;
    expect([...first.options].map(o => o.value).join(' ')).not.toMatch(/David Chen/);
  });

  it('says so when no owner spoke', () => {
    setup({}, slowedFloor({ queue: [] }));
    fireEvent.click(parkButton());
    expect(within(roof()).getByText('No owner spoke on this, so the pair is two board members.')).toBeTruthy();
    expect(primary().textContent).toBe('Table this item and assign Jennifer Adams and Maria Rodriguez');
  });

  it('tables the item: minutes, vote back to draft, one action, one return, and the agenda moves on', () => {
    const before = useIssuesStore.getState().cases.length;
    setup();
    fireEvent.click(parkButton());
    fireEvent.click(within(roof()).getByRole('button', { name: 'Another bid' }));
    expect(within(roof()).getByText('Tabled to February 14, 2099')).toBeTruthy();
    expect(within(roof()).getByText('An action for the Vice President, due February 7, 2099')).toBeTruthy();
    expect(within(roof()).getByText('First item on February 14, 2099')).toBeTruthy();
    fireEvent.click(primary());

    expect(roofItem().minutes).toBe('Two bids were reviewed.\nTabled to February 14, 2099. Jennifer Adams and Karen Liu to return with another bid.');
    expect(roofItem().vote).toMatchObject({ status: 'draft', rollCall: { 'David Chen': 'recused' } });
    expect(roofItem().endedAt).toBeTruthy();
    expect(meeting().session?.currentItemId).toBe('i-pets');
    expect(floor()).toMatchObject({ exit: 'parked', parked: { toMeetingId: nextId, dueDate: '2099-02-14' } });

    const cases = useIssuesStore.getState().cases;
    expect(cases).toHaveLength(before + 1);
    const made = cases.find(c => c.id === floor()!.parked!.actionId)!;
    expect(made).toMatchObject({ title: 'Bring back: Roof contract', assignedTo: 'Jennifer Adams', assignedRole: 'Vice President', dueDate: '2099-02-07' });
    expect(itemsOf(meeting(nextId)).map(i => i.title)).toEqual(['Roof contract (returns)', 'Call to order']);

    expect(within(roof()).queryByRole('form', { name: 'Park this item' })).toBeNull();
    expect(within(roof()).getByText('Tabled to February 14, 2099. Jennifer Adams and Karen Liu return with another bid.')).toBeTruthy();
    expect(within(roof()).getByRole('link', { name: 'Open the action' }).getAttribute('href')).toBe(`/boardroom?view=case:${made.id}`);
  });

  it('refuses when the vote is already recorded', () => {
    setup({ items: items.map(i => (i.id === 'i-roof' ? { ...i, vote: { ...i.vote!, status: 'closed', result: { for: 3, against: 1, abstain: 0, notVoted: 1, passed: true, closedAt: '2099-01-10T19:20:00Z', closedBy: 'Maria Rodriguez' } } } : i)) });
    fireEvent.click(parkButton());
    fireEvent.click(within(roof()).getByRole('button', { name: 'Another bid' }));
    expect(within(roof()).getByRole('alert').textContent).toBe("This item's vote is already recorded.");
    expect((primary() as HTMLButtonElement).disabled).toBe(true);
  });

  it('adjourning leaves a tabled vote undecided', () => {
    setup();
    fireEvent.click(parkButton());
    fireEvent.click(within(roof()).getByRole('button', { name: 'Another bid' }));
    fireEvent.click(primary());
    fireEvent.click(screen.getByRole('button', { name: 'Adjourn' }));
    expect(roofItem().vote).toMatchObject({ status: 'draft' });
    expect(roofItem().vote!.result).toBeUndefined();
    expect(meeting().minutes).toContain('Tabled to February 14, 2099.');
    expect(meeting().minutes.split('Tabled to February 14, 2099.')).toHaveLength(2);
    expect(meeting().minutes).toContain('David Chen was recorded as recused.');
  });
});

describe('After a heated item', () => {
  const ended = { endedAt: '2099-01-10T20:00:00Z', status: 'COMPLETED' };
  const done = slowedFloor({ exit: 'resumed', endedAt: '2099-01-10T19:40:00Z' });
  const card = () => screen.getByLabelText('After a heated item: Roof contract');
  /** An ended meeting opens on its summary; the follow-up is on the meeting step. */
  const open = (over: Record<string, unknown>, fl: ItemFloor) => { const r = setup(over, fl); fireEvent.click(screen.getByRole('button', { name: /^3 · The meeting/ })); return r; };
  beforeEach(() => { localStorage.clear(); flags.recess = true; useAuthStore.setState({ currentRole: 'BOARD_MEMBER' }); useLetterStore.setState({ letters: [] }); });

  it('shows one card above the minutes approval once the meeting has ended', () => {
    open(ended, done);
    const approve = screen.getByLabelText('Approve the minutes');
    expect(card().compareDocumentPosition(approve) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(card()).getByText('Neutral')).toBeTruthy();
    expect(within(card()).getByText(/1 owner and 1 board member spoke on the question/)).toBeTruthy();
    expect(within(card()).getByText('The Treasurer was recorded as recused. The minutes say so.')).toBeTruthy();
  });

  it('is not shown while the meeting runs, to an owner, or with the flag off', () => {
    const running = setup({}, done);
    expect(screen.queryByText(/After a heated item/)).toBeNull();
    running.unmount();
    useAuthStore.setState({ currentRole: 'RESIDENT' });
    const owner = setup(ended, done);
    expect(screen.queryByText(/After a heated item/)).toBeNull();
    owner.unmount();
    useAuthStore.setState({ currentRole: 'BOARD_MEMBER' });
    flags.recess = false;
    open(ended, done);
    expect(screen.queryByText(/After a heated item/)).toBeNull();
  });

  it('flags wording in the secretary\'s text', () => {
    open({ ...ended, items: items.map(i => (i.id === 'i-roof' ? { ...i, minutes: 'An owner said the treasurer was hiding a bid.' } : i)) }, done);
    expect(within(card()).getByText('Check the wording')).toBeTruthy();
    expect(within(card()).getByText(/point at a person or a motive: hiding\./)).toBeTruthy();
    expect(within(card()).getByRole('button', { name: 'Edit the minutes' })).toBeTruthy();
  });

  it('saving the note calls addLetter once, as a draft to the owner', () => {
    const addLetter = vi.spyOn(useLetterStore.getState(), 'addLetter');
    useLetterStore.setState({ addLetter });
    open(ended, done);
    expect(within(card()).getByText(/^Karen, thank you for raising roof contract tonight\./)).toBeTruthy();
    fireEvent.click(within(card()).getByRole('button', { name: 'Save as a draft' }));
    expect(addLetter).toHaveBeenCalledTimes(1);
    expect(addLetter.mock.calls[0][0]).toMatchObject({ status: 'draft', recipient: 'Karen Liu', unitNumber: '201', sentDate: '' });
    expect(within(card()).getByText('Draft saved under Board Room, Outbox.')).toBeTruthy();
    expect(within(card()).queryByRole('button', { name: 'Save as a draft' })).toBeNull();
    expect(floor()!.followUp).toMatchObject({ noteTo: 'Karen Liu' });
    expect(floor()!.followUp!.noteDraftId).toBeTruthy();
    addLetter.mockRestore();
  });

  it('records the answer to "did this turn personal", and Done removes the card without touching approval', () => {
    open(ended, done);
    fireEvent.click(within(card()).getByRole('button', { name: 'No, the meeting covered it' }));
    expect(floor()!.followUp).toMatchObject({ tookOutside: 'none' });
    fireEvent.click(within(card()).getByRole('button', { name: 'Done with this item' }));
    expect(screen.queryByText(/After a heated item/)).toBeNull();
    expect(floor()!.followUp!.dismissedAt).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Approve' })).toBeTruthy();
  });

  it('opening an action goes to a new action in the Board Room', () => {
    open(ended, done);
    fireEvent.click(within(card()).getByRole('button', { name: 'Open an action for it' }));
    expect(screen.getByText('Board Room')).toBeTruthy();
    expect(floor()!.followUp).toMatchObject({ tookOutside: 'action' });
  });
});
