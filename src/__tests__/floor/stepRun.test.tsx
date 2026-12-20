import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { useMeetingsStore } from '@/store/useMeetingsStore';
import { useMeetingRecordStore } from '@/store/useMeetingRecordStore';
import type { AgendaItem } from '@/ux2/community/meetingRecord';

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
  { id: 'i-order', title: 'Call to order', kind: 'procedure', minutes: '', attachments: [], startedAt: '2026-12-10T19:00:00Z', endedAt: '2026-12-10T19:02:00Z' },
  { id: 'i-roof', title: 'Roof contract', kind: 'decision', minutes: '', attachments: [], startedAt: '2026-12-10T19:02:00Z', vote: { who: 'board', question: 'Approve the roof contract?', threshold: 'majority_board', status: 'open', rollCall: {} } },
  { id: 'i-pets', title: 'Pet policy', kind: 'discussion', minutes: '', attachments: [] },
];
let meetingId = '';
const meeting = () => useMeetingsStore.getState().meetings.find(m => m.id === meetingId)!;
const roofItem = () => meeting().items!.find(i => i.id === 'i-roof')!;
const floor = () => useMeetingRecordStore.getState().privateOf(meetingId).floor?.['i-roof'];
const roof = () => screen.getByRole('article', { name: /Roof contract/ });

function setup(over: Record<string, unknown> = {}) {
  meetingId ||= useMeetingsStore.getState().meetings.find(m => m.status === 'SCHEDULED')!.id;
  useMeetingsStore.getState().updateMeeting(meetingId, { items, noticeSentAt: '2026-11-30T12:00:00Z', startedAt: '2026-12-10T19:00:00Z', endedAt: null, status: 'IN_PROGRESS', minutesApprovedAt: null, minutesApprovals: [], session: { currentItemId: 'i-roof' }, ...over });
  useMeetingRecordStore.setState({ privateByMeeting: {} });
  return render(
    <MemoryRouter initialEntries={[`/community?tab=meetings&meeting=${meetingId}`]}>
      <Routes><Route path="/community" element={<CommunityModule />} /></Routes>
    </MemoryRouter>,
  );
}
const HEATED = 'This is getting heated';

describe('Recess in the running meeting', () => {
  beforeEach(() => { localStorage.clear(); flags.recess = true; useAuthStore.setState({ currentRole: 'BOARD_MEMBER' }); });

  it('shows the button only on the current item of a running meeting', () => {
    setup();
    expect(screen.getAllByRole('button', { name: HEATED })).toHaveLength(1);
    expect(within(roof()).getByRole('button', { name: HEATED })).toBeTruthy();
    expect(within(roof()).getByText(/Nothing is announced to the room/)).toBeTruthy();
  });

  it('has no button before the meeting starts or after it ends', () => {
    const first = setup({ startedAt: null, status: 'SCHEDULED', session: {} });
    expect(screen.queryByRole('button', { name: HEATED })).toBeNull();
    first.unmount();
    setup({ endedAt: '2026-12-10T20:00:00Z', status: 'COMPLETED' });
    expect(screen.queryByRole('button', { name: HEATED })).toBeNull();
  });

  it('is not there with the flag off, and not there for an owner', () => {
    flags.recess = false;
    const off = setup();
    expect(screen.queryByRole('button', { name: HEATED })).toBeNull();
    off.unmount();
    flags.recess = true;
    useAuthStore.setState({ currentRole: 'RESIDENT' });
    setup();
    expect(screen.queryByRole('button', { name: HEATED })).toBeNull();
    expect(screen.queryByText(/Slow the room down/i)).toBeNull();
    expect(screen.queryByText('Slowed')).toBeNull();
  });

  it('tapping it shows the panel in the item and the chip on the agenda, and stores only the neutral record', () => {
    setup();
    fireEvent.click(within(roof()).getByRole('button', { name: HEATED }));
    expect(within(roof()).getByLabelText('Slow the room down')).toBeTruthy();
    expect(within(screen.getByRole('navigation', { name: 'Agenda' })).getByText('Slowed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: HEATED })).toBeNull();
    expect(floor()).toMatchObject({ question: 'Approve the roof contract?', speakerSeconds: 120, queue: [] });
    expect(Object.entries(floor()!).filter(([, v]) => v !== undefined).map(([k]) => k).sort()).toEqual(['question', 'queue', 'slowedAt', 'slowedBy', 'speakerSeconds']);
    expect(within(roof()).getByText('Record what was decided and disclosed. Leave the argument out.')).toBeTruthy();
    // Always a line to say, even with no play library.
    expect(within(within(roof()).getByLabelText('A line you can use')).getByText(/I can hear this matters to a lot of people/)).toBeTruthy();
  });

  it('a concern chip rewrites the question, and a name in it blocks the room screen', () => {
    setup();
    fireEvent.click(within(roof()).getByRole('button', { name: HEATED }));
    fireEvent.click(within(roof()).getByRole('button', { name: 'More bids' }));
    const q = within(roof()).getByRole('textbox', { name: 'The question, restated' }) as HTMLTextAreaElement;
    expect(q.value).toBe('Should the board get another bid before it decides on roof contract?');
    expect(floor()).toMatchObject({ concern: 'more_bids', question: q.value });
    const show = within(roof()).getByRole('button', { name: 'Show the room the question and the timer' }) as HTMLButtonElement;
    expect(show.disabled).toBe(false);
    const boardName = useMeetingsStore.getState().meetings.length ? within(roof()).getByLabelText('Moved by').querySelectorAll('option')[1].textContent! : '';
    fireEvent.change(q, { target: { value: `Is ${boardName} hiding the other bids?` } });
    expect(within(roof()).getByRole('alert').textContent).toMatch(/This still names a person or a motive: .*hiding/);
    expect(show.disabled).toBe(true);
  });

  it('runs the queue: everyone once before anyone twice', () => {
    setup();
    fireEvent.click(within(roof()).getByRole('button', { name: HEATED }));
    const add = (name: string) => {
      const form = within(roof()).getByRole('form', { name: 'Add a speaker' });
      fireEvent.change(within(form).getByLabelText('Who wants to speak'), { target: { value: '__other__' } });
      fireEvent.change(within(form).getByLabelText('Their name'), { target: { value: name } });
      fireEvent.click(within(form).getByRole('button', { name: 'Add' }));
    };
    add('Dana Ruiz'); add('Sam Lee'); add('Priya Shah');
    fireEvent.click(within(roof()).getByRole('button', { name: 'Start Dana Ruiz' }));
    expect(within(roof()).getByText('Now')).toBeTruthy();
    fireEvent.click(within(roof()).getByRole('button', { name: 'Done' }));
    add('Dana Ruiz');
    expect(within(roof()).getByText('After the others')).toBeTruthy();
    expect(within(roof()).getByText('Asked to speak again. Held until everyone has had a first turn.')).toBeTruthy();
    expect(within(roof()).getByRole('button', { name: 'Start Sam Lee' })).toBeTruthy();
    expect(floor()!.queue.map(s => `${s.name}:${s.status}:${s.turns}${s.held ? ':held' : ''}`)).toEqual(['Dana Ruiz:done:1', 'Sam Lee:waiting:0', 'Priya Shah:waiting:0', 'Dana Ruiz:waiting:1:held']);
    expect(within(roof()).getByText(/Three people are still waiting to speak/)).toBeTruthy();
    expect((within(roof()).getByRole('button', { name: /Go to the vote/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('recording a straw poll does not change the item’s vote', () => {
    setup();
    fireEvent.click(within(roof()).getByRole('button', { name: HEATED }));
    const before = JSON.stringify(roofItem().vote);
    fireEvent.click(within(roof()).getByRole('button', { name: /Straw poll/ }));
    const form = within(roof()).getByRole('form', { name: 'Straw poll' });
    expect((within(form).getByLabelText('Ask the room') as HTMLInputElement).value).toBe('Approve the roof contract?');
    fireEvent.change(within(form).getByLabelText('For'), { target: { value: '14' } });
    fireEvent.change(within(form).getByLabelText('Against'), { target: { value: '6' } });
    fireEvent.change(within(form).getByLabelText('Not sure'), { target: { value: '3' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Record the straw poll' }));
    expect(floor()!.strawPoll).toMatchObject({ for: 14, against: 6, unsure: 3 });
    expect(within(roof()).getByText('Straw poll, not binding: 14 for, 6 against, 3 not sure.')).toBeTruthy();
    expect(JSON.stringify(roofItem().vote)).toBe(before);
  });

  it('a recess shows its timer, takes five more minutes, and resumes', () => {
    setup();
    fireEvent.click(within(roof()).getByRole('button', { name: HEATED }));
    fireEvent.click(within(roof()).getByRole('button', { name: /Call a recess/ }));
    fireEvent.click(within(roof()).getByRole('button', { name: 'Start the recess' }));
    expect(floor()).toMatchObject({ recessMinutes: 5 });
    expect(within(roof()).getByRole('timer', { name: /left in the recess/ })).toBeTruthy();
    expect(within(roof()).getByText(/only on your screen/)).toBeTruthy();
    expect((within(roof()).getByRole('button', { name: 'Park it' }) as HTMLButtonElement).disabled).toBe(false);
    const until = new Date(floor()!.recessUntil!).getTime();
    fireEvent.click(within(roof()).getByRole('button', { name: 'Add 5 minutes' }));
    expect(new Date(floor()!.recessUntil!).getTime() - until).toBe(5 * 60_000);
    expect(floor()!.recessMinutes).toBe(10);
    fireEvent.click(within(roof()).getByRole('button', { name: 'Resume now' }));
    expect(floor()!.recessUntil).toBeUndefined();
    expect(within(roof()).getByRole('form', { name: 'Add a speaker' })).toBeTruthy();
  });

  it('resuming a recess with Park it opens the park form', () => {
    setup();
    fireEvent.click(within(roof()).getByRole('button', { name: HEATED }));
    fireEvent.click(within(roof()).getByRole('button', { name: /Call a recess/ }));
    fireEvent.click(within(roof()).getByRole('button', { name: 'Start the recess' }));
    fireEvent.click(within(roof()).getByRole('button', { name: 'Park it' }));
    fireEvent.click(within(roof()).getByRole('button', { name: 'Resume now' }));
    expect(floor()!.recessUntil).toBeUndefined();
    expect(within(roof()).getByRole('form', { name: 'Park this item' })).toBeTruthy();
    fireEvent.click(within(roof()).getByRole('button', { name: 'Back' }));
    expect(within(roof()).getByRole('form', { name: 'Add a speaker' })).toBeTruthy();
  });

  it('goes to the vote once the motion has a mover and a second, and the minutes carry the neutral line with no names', () => {
    setup();
    fireEvent.click(within(roof()).getByRole('button', { name: HEATED }));
    const form = within(roof()).getByRole('form', { name: 'Add a speaker' });
    fireEvent.change(within(form).getByLabelText('Who wants to speak'), { target: { value: '__other__' } });
    fireEvent.change(within(form).getByLabelText('Their name'), { target: { value: 'Dana Ruiz' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Add' }));
    fireEvent.click(within(roof()).getByRole('button', { name: 'Start Dana Ruiz' }));
    fireEvent.click(within(roof()).getByRole('button', { name: 'Done' }));
    const go = () => within(roof()).getByRole('button', { name: /Go to the vote/ }) as HTMLButtonElement;
    expect(go().disabled).toBe(true);
    expect(within(roof()).getByText(/The motion needs a mover and a second/)).toBeTruthy();
    const options = [...within(roof()).getByLabelText('Moved by').querySelectorAll('option')].map(o => o.textContent!);
    fireEvent.change(within(roof()).getByLabelText('Moved by'), { target: { value: options[1] } });
    fireEvent.change(within(roof()).getByLabelText('Seconded by'), { target: { value: options[2] } });
    expect(go().disabled).toBe(false);
    fireEvent.click(go());
    expect(floor()).toMatchObject({ exit: 'vote' });
    expect(floor()!.endedAt).toBeTruthy();
    expect(within(roof()).queryByLabelText('Slow the room down')).toBeNull();
    expect(screen.queryByText('Slowed')).toBeNull();
    // The roll call is where it was, and works as before.
    expect(roofItem().vote).toMatchObject({ status: 'open', movedBy: options[1], secondedBy: options[2] });
    fireEvent.click(within(roof()).getByRole('button', { name: 'Record the result' }));
    expect(roofItem().vote!.status).toBe('closed');
    fireEvent.click(screen.getByRole('button', { name: 'Adjourn' }));
    expect(meeting().minutes).toContain('1 owner spoke on the question: Approve the roof contract?');
    expect(meeting().minutes).not.toMatch(/Dana|Ruiz/);
  });

  it('stop slowing asks first, then clears the queue and the panel', () => {
    setup();
    fireEvent.click(within(roof()).getByRole('button', { name: HEATED }));
    fireEvent.click(within(roof()).getByRole('button', { name: 'Stop slowing' }));
    expect(within(roof()).getByText('Go back to the normal item? The queue is cleared.')).toBeTruthy();
    fireEvent.click(within(roof()).getAllByRole('button', { name: 'Stop slowing' })[1]);
    expect(floor()).toMatchObject({ exit: 'resumed', queue: [] });
    expect(within(roof()).queryByLabelText('Slow the room down')).toBeNull();
    expect(within(roof()).getByRole('button', { name: HEATED })).toBeTruthy();
  });

  it('someone is being threatened: recess now, with guidance and no line to try', () => {
    setup();
    fireEvent.click(within(roof()).getByRole('button', { name: HEATED }));
    fireEvent.click(within(roof()).getByRole('button', { name: 'Someone is being threatened' }));
    const card = within(roof()).getByLabelText('Someone is being threatened');
    expect(within(card).getByText('Recess the meeting now.')).toBeTruthy();
    expect(within(card).getByText(/call 911/i)).toBeTruthy();
    expect(within(roof()).queryByLabelText('A line you can use')).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: 'Recess the meeting' }));
    expect(floor()).toMatchObject({ recessMinutes: 15 });
    expect(within(roof()).getByRole('timer', { name: /left in the recess/ })).toBeTruthy();
  });
});
