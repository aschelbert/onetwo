import { describe, it, expect, beforeEach } from 'vitest';
import { useDisputesStore } from '@/store/useDisputesStore';

// No database in tests: the store keeps everything in memory.
const reset = () => useDisputesStore.setState({ disputes: [], parties: [], terms: [], events: [], saveError: null });

describe('useDisputesStore', () => {
  beforeEach(reset);

  it('opens a heated dispute at cool down and records that it was flagged', async () => {
    const d = await useDisputesStore.getState().createDispute({
      title: 'Ceiling damage charge', temperature: 'heated', disputeType: 'damage_responsibility', unitNumber: '4B',
      parties: [{ side: 'owner', displayName: 'Dana Ruiz', unitNumber: '4B' }, { side: 'board', displayName: 'The board' }],
    });
    expect(d?.step).toBe('cool_down');
    expect(d?.status).toBe('open');
    const s = useDisputesStore.getState();
    expect(s.disputes).toHaveLength(1);
    expect(s.parties.map(p => p.side)).toEqual(['owner', 'board']);
    expect(s.events.map(e => e.kind)).toEqual(['flagged']);
    expect(s.events[0].tempAfter).toBe('heated');
  });

  it('opens a tense dispute at hear', async () => {
    const d = await useDisputesStore.getState().createDispute({ title: 'Noise', temperature: 'tense' });
    expect(d?.step).toBe('hear');
  });

  it('records a temperature change with before and after, and ignores a non-change', async () => {
    const d = await useDisputesStore.getState().createDispute({ title: 'Noise', temperature: 'heated' });
    await useDisputesStore.getState().setTemperature(d!.id, 'tense', 'tu-1');
    await useDisputesStore.getState().setTemperature(d!.id, 'tense', 'tu-1');
    const s = useDisputesStore.getState();
    expect(s.disputes[0].temperature).toBe('tense');
    const changes = s.events.filter(e => e.kind === 'temperature');
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ tempBefore: 'heated', tempAfter: 'tense', createdBy: 'tu-1' });
  });

  it('refuses a step the gate does not allow, and changes nothing', async () => {
    const d = await useDisputesStore.getState().createDispute({
      title: 'Late fees', temperature: 'tense', parties: [{ side: 'owner', displayName: 'Dana Ruiz' }],
    });
    const r = await useDisputesStore.getState().setStep(d!.id, 'trade');
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('Dana Ruiz');
    const s = useDisputesStore.getState();
    expect(s.disputes[0].step).toBe('hear');
    expect(s.events.some(e => e.kind === 'step')).toBe(false);
  });

  it('moves to an allowed step and records it', async () => {
    const d = await useDisputesStore.getState().createDispute({ title: 'Late fees', temperature: 'tense' });
    const r = await useDisputesStore.getState().setStep(d!.id, 'confirm');
    expect(r.ok).toBe(true);
    const s = useDisputesStore.getState();
    expect(s.disputes[0].step).toBe('confirm');
    expect(s.events.filter(e => e.kind === 'step')).toHaveLength(1);
  });

  it('adds a timeline event', async () => {
    const d = await useDisputesStore.getState().createDispute({ title: 'Late fees', temperature: 'calm' });
    const e = await useDisputesStore.getState().addEvent(d!.id, { kind: 'play_used', playId: 'P018', moment: 'raised_voice' });
    expect(e).toMatchObject({ kind: 'play_used', playId: 'P018', moment: 'raised_voice', disputeId: d!.id });
  });
});
