import { describe, it, expect } from 'vitest';
import { toPartyView, useMediationStore } from '@/store/useMediationStore';

// What mediation_party_view sends back for an owner after release, with the
// mediator sharing rankings but not words.
const reply = {
  dispute: { id: 'd1', title: 'Noise between 4B and 3B', step: 'agreement', status: 'open', submit_by: '2027-01-02', decide_by: null, checkin_on: null },
  mediator_name: 'Mel',
  party_id: 'pa',
  other_unit: '3B',
  issues: [{ id: 'foot', label: 'Footsteps', sort_order: 1, own: false }, { id: 'mine', label: 'Parking', sort_order: 1000, own: true }],
  submission: { rankings: [{ issue_id: 'foot', rank: 1 }, { issue_id: 'mine', rank: 2 }], words: 'w', good_outcome: 'g', keep_words_private: true, submitted_at: '2026-12-29T10:00:00Z' },
  can_submit: false,
  other_submitted: true,
  other_submitted_at: '2026-12-30T10:00:00Z',
  decision: {
    id: 'dec', version: 2, status: 'released', released_at: '2027-01-03T10:00:00Z', reason_note: 'Thank you both.',
    lines: [{ id: 'l1', body: 'Footsteps: 4B puts runners down', asks: 'you', due_on: '2027-01-15' }],
    common_ground: null,
    other_rankings: [{ issue_id: 'foot', label: 'Footsteps', rank: 1 }],
    other_words: null,
    your_response: null,
    other_response: null,
  },
};

describe('useMediationStore', () => {
  it('reads the party view into the app\'s casing without adding anything', () => {
    const v = toPartyView(reply);
    expect(v.dispute).toMatchObject({ title: 'Noise between 4B and 3B', submitBy: '2027-01-02', checkinOn: null });
    expect(v.issues[1]).toEqual({ id: 'mine', label: 'Parking', sortOrder: 1000, own: true });
    expect(v.submission?.rankings).toEqual([{ issueId: 'foot', rank: 1 }, { issueId: 'mine', rank: 2 }]);
    expect(v.otherSubmitted).toBe(true);
    expect(v.decision).toMatchObject({
      version: 2, lines: [{ id: 'l1', body: 'Footsteps: 4B puts runners down', asks: 'you', dueOn: '2027-01-15' }],
      commonGround: null, otherWords: null, otherRankings: [{ issueId: 'foot', label: 'Footsteps', rank: 1 }], yourResponse: null, otherResponse: null,
    });
    expect(JSON.stringify(v)).not.toContain('basis');
  });

  it('reads a view with no submission and no decision', () => {
    const v = toPartyView({ ...reply, submission: null, decision: null, can_submit: true, other_submitted: false, other_submitted_at: null });
    expect(v).toMatchObject({ submission: null, decision: null, canSubmit: true, otherSubmitted: false });
  });

  it('keeps nothing in the browser between visits', () => {
    useMediationStore.setState({ partyViews: { d1: toPartyView(reply) } });
    const saved = Object.keys(window.localStorage).map(k => window.localStorage.getItem(k) ?? '').join('');
    expect(saved).not.toContain('Noise between 4B and 3B');
    expect((useMediationStore as unknown as { persist?: unknown }).persist).toBeUndefined();
    useMediationStore.getState().reset();
    expect(useMediationStore.getState().partyViews).toEqual({});
  });

  it('says so, and writes nothing, when the building is offline', async () => {
    expect(await useMediationStore.getState().submit('d1', { rankings: [], words: '', goodOutcome: '', keepWordsPrivate: true })).toBe(false);
    expect(useMediationStore.getState().error).toBeTruthy();
  });
});
