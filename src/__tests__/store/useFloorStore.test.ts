import { describe, it, expect, beforeEach } from 'vitest';
import { floorKey, patchToRow, rowToFloor, useFloorStore } from '@/store/useFloorStore';
import { addSpeaker, startTurn } from '@/lib/floor/queue';
import { recordStrawPoll } from '@/lib/floor/exits';

// No backend in tests: the store runs from memory, as it does in the demo.
describe('useFloorStore', () => {
  beforeEach(() => useFloorStore.getState().reset());

  it('an item that was never slowed has no record', () => {
    expect(useFloorStore.getState().floorOf('m1', 'it_1')).toBeNull();
  });

  it('slowing makes one record per item, and slowing again returns the same one', () => {
    const s = useFloorStore.getState();
    const f = s.slow('m1', 'it_1', { originalRemark: 'remark', restatedQuestion: 'Q?' });
    expect(f).toMatchObject({ meetingId: 'm1', itemId: 'it_1', speakerSeconds: 120, queue: [], exit: null, originalRemark: 'remark' });
    expect(s.slow('m1', 'it_1', { originalRemark: 'other' })).toBe(useFloorStore.getState().floorOf('m1', 'it_1'));
    expect(useFloorStore.getState().floorOf('m1', 'it_1')!.originalRemark).toBe('remark');
    expect(Object.keys(useFloorStore.getState().floors)).toEqual([floorKey('m1', 'it_1')]);
  });

  it('updates build on the record as it is now', () => {
    const s = useFloorStore.getState();
    s.slow('m1', 'it_1');
    s.update('m1', 'it_1', f => ({ queue: addSpeaker(f.queue, { name: 'Dana Ruiz', kind: 'owner', id: 'a' }) }));
    s.update('m1', 'it_1', f => ({ queue: addSpeaker(f.queue, { name: 'Sam Lee', kind: 'owner', id: 'b' }) }));
    s.update('m1', 'it_1', f => ({ strawPoll: recordStrawPoll(f, { for: 3, against: 2, unsure: 1 }).strawPoll }));
    const f = useFloorStore.getState().floorOf('m1', 'it_1')!;
    expect(f.queue.map(x => x.name)).toEqual(['Dana Ruiz', 'Sam Lee']);
    expect(f.strawPoll).toMatchObject({ for: 3, against: 2, unsure: 1 });
  });

  it('ignores an update to an item that was not slowed', () => {
    useFloorStore.getState().update('m1', 'nope', { exit: 'resolved' });
    expect(useFloorStore.getState().floors).toEqual({});
  });

  it('the room display carries four things and never the remark or the queue', async () => {
    const s = useFloorStore.getState();
    s.slow('m1', 'it_1', { originalRemark: 'You are hiding it', restatedQuestion: 'Should the board get another bid?' });
    s.update('m1', 'it_1', f => ({ queue: startTurn(addSpeaker(addSpeaker(f.queue, { name: 'Dana Ruiz', kind: 'owner', id: 'a' }), { name: 'Sam Lee', kind: 'owner' }), 'a', new Date().toISOString()) }));
    const d = (await s.roomDisplay('m1'))!;
    expect(Object.keys(d).sort()).toEqual(['recessUntil', 'restatedQuestion', 'speaker', 'title']);
    expect(d.speaker!.name).toBe('Dana Ruiz');
    expect(d.speaker!.secondsLeft).toBeGreaterThan(115);
    expect(JSON.stringify(d)).not.toMatch(/hiding|Sam Lee/);
    s.update('m1', 'it_1', { exit: 'resolved' });
    expect(await s.roomDisplay('m1')).toBeNull();
  });

  it('maps a row to a record and a patch back to only the columns it names', () => {
    const f = rowToFloor({
      meeting_id: 'm1', item_id: 'it_1', tenant_id: 't1', slowed_at: 'a', slowed_by: null, original_remark: 'r', restated_question: 'q',
      speaker_seconds: 90, queue: [{ id: 's1', name: 'Dana', kind: 'owner', turns: 0, status: 'waiting' }], recess_minutes: null, recess_until: null,
      resume_plan: 'park', straw_poll: { question: 'q', for: 1, against: 2, unsure: 3, taken_at: 't' }, exit: null, parked_asks: ['a bid'],
      parked_people: [{ name: 'Dana', tenant_user_id: 'tu1', kind: 'owner', unit: '4B' }], parked_to_meeting_id: null, parked_due: '2027-01-14',
      followups: [{ kind: 'note', to: 'Dana', body: 'Thanks', done_at: null, ref: null }], created_at: 'c', updated_at: 'u',
    });
    expect(f).toMatchObject({
      speakerSeconds: 90, resumePlan: 'park', strawPoll: { takenAt: 't', unsure: 3 }, parkedDue: '2027-01-14',
      parkedPeople: [{ name: 'Dana', tenantUserId: 'tu1', kind: 'owner', unit: '4B' }], followups: [{ kind: 'note', to: 'Dana', body: 'Thanks' }],
    });
    expect(patchToRow({ exit: 'parked', parkedPeople: f.parkedPeople, strawPoll: f.strawPoll })).toEqual({
      exit: 'parked',
      parked_people: [{ name: 'Dana', tenant_user_id: 'tu1', kind: 'owner', unit: '4B' }],
      straw_poll: { question: 'q', for: 1, against: 2, unsure: 3, taken_at: 't' },
    });
    expect(patchToRow({})).toEqual({});
  });
});
