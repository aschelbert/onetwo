import { describe, it, expect } from 'vitest';
import { analyzeGaps } from '@/lib/mediation/gaps';
import { draftDecision, hasOpenPrompt, ordinal, partyLabel, releaseBlockers } from '@/lib/mediation/draftDecision';
import type { MediationParty } from '@/types/mediation';
import { ISSUES, A, B } from './sample';

const a: MediationParty = { id: 'pa', tenantUserId: 'ta', unitNumber: '4B', displayName: 'Ana' };
const b: MediationParty = { id: 'pb', tenantUserId: 'tb', unitNumber: '3B', displayName: 'Ben' };

describe('draftDecision', () => {
  const draft = draftDecision(analyzeGaps(ISSUES, A, B), { a, b });

  it('writes one line per easy trade, asking the giver', () => {
    expect(draft.lines[0]).toEqual({
      body: 'Footsteps: 4B agrees to [write the specific change]',
      asksPartyId: 'pa',
      basis: "From 3B's first, 4B's fourth",
      issueId: 'foot',
      sortOrder: 1,
    });
    expect(draft.lines[1]).toMatchObject({ body: 'Knock before a report: 3B agrees to [write the specific change]', asksPartyId: 'pb', basis: "From 4B's first, 3B's fifth" });
    expect(draft.lines[2]).toMatchObject({ asksPartyId: 'pa', basis: "From 3B's third, 4B's fifth", issueId: 'work' });
  });

  it('asks both on a call, and puts low-for-both last', () => {
    expect(draft.lines[3]).toMatchObject({ body: 'Weekend music: [your call]', asksPartyId: null, issueId: 'music' });
    expect(draft.lines[4]).toMatchObject({ asksPartyId: null, issueId: 'rugs', sortOrder: 5 });
    expect(draft.lines).toHaveLength(5);
  });

  it('gives no line to issues ranked close together', () => {
    const d = draftDecision([{ issueId: 'x', label: 'X', rankA: 2, rankB: 3, kind: 'close' }], { a, b });
    expect(d.lines).toEqual([]);
  });

  it('stubs common ground as three prompts, and every stub blocks release', () => {
    expect(draft.commonGround).toHaveLength(3);
    expect(draft.commonGround.every(hasOpenPrompt)).toBe(true);
    expect(draft.lines.every(l => hasOpenPrompt(l.body))).toBe(true);
  });

  it('names a party by unit, or by name when there is none', () => {
    expect(partyLabel(a)).toBe('4B');
    expect(partyLabel({ ...a, unitNumber: null })).toBe('Ana');
    expect(ordinal(1)).toBe('first');
    expect(ordinal(12)).toBe('12th');
  });
});

describe('releaseBlockers', () => {
  const ready = { reasonNote: 'Thank you both.', commonGround: ['Both want quiet evenings'], shareCommonGround: true };

  it('is empty when everything is finished', () => {
    expect(releaseBlockers(ready, [{ body: 'Footsteps: 4B puts runners down by Jan 15' }])).toEqual([]);
  });

  it('blocks on no lines, a bracketed line, a bracketed note and bracketed common ground', () => {
    expect(releaseBlockers(ready, [])).toEqual(['Add at least one line.']);
    expect(releaseBlockers(ready, [{ body: 'Weekend music: [your call]' }, { body: 'ok' }])).toEqual(['One line still has a [bracketed] prompt.']);
    expect(releaseBlockers({ ...ready, reasonNote: '[why]' }, [{ body: 'ok' }])).toHaveLength(1);
    expect(releaseBlockers({ ...ready, commonGround: ['[Something both of them want]'] }, [{ body: 'ok' }])).toHaveLength(1);
  });

  it('lets unshared common ground stay unfinished', () => {
    expect(releaseBlockers({ ...ready, commonGround: ['[x]'], shareCommonGround: false }, [{ body: 'ok' }])).toEqual([]);
  });
});
