import { describe, it, expect } from 'vitest';
import { selectPlays, type PlayContext } from '@/lib/disputes/selectPlay';
import type { CoachPlay } from '@/types/disputes';

const play = (id: string, over: Partial<CoachPlay> = {}): CoachPlay => ({
  id, tenantId: null, moment: 'raised_voice', temperature: 'any', disputeType: 'any', step: 'any', channel: 'any',
  technique: 'label', say: 'It sounds like this has been building for a while.', thenDo: '', avoid: '',
  status: 'active', shownCount: 0, cooledCount: 0, ...over,
});

const ctx: PlayContext = { moment: 'raised_voice', temperature: 'heated', disputeType: 'damage_responsibility', step: 'cool_down', channel: 'call' };

// Stand-ins shaped like the library's raised_voice plays, until the test can read the seeded rows.
const P010 = play('P010', { temperature: 'heated' });
const P011 = play('P011');
const P018 = play('P018', { temperature: 'heated', disputeType: 'damage_responsibility', channel: 'call' });

describe('selectPlays', () => {
  it('ranks the most specific play first: P018, then P010, then P011', () => {
    expect(selectPlays([P011, P010, P018], ctx).map(p => p.id)).toEqual(['P018', 'P010', 'P011']);
  });

  it('leaves out a hostile-only play when things are only tense', () => {
    const hostileOnly = play('P020', { temperature: 'hostile' });
    const ids = selectPlays([hostileOnly, P011], { ...ctx, temperature: 'tense' }).map(p => p.id);
    expect(ids).toEqual(['P011']);
  });

  it('returns nothing for a moment with no plays', () => {
    expect(selectPlays([P010, P011, P018], { ...ctx, moment: 'gone_quiet' })).toEqual([]);
    expect(selectPlays([], ctx)).toEqual([]);
  });

  it('rules a play out on any specific field that does not match', () => {
    const plays = [
      play('A', { disputeType: 'pet_animal' }),
      play('B', { step: 'trade' }),
      play('C', { channel: 'email' }),
      play('D', { moment: 'interrupting' }),
    ];
    expect(selectPlays(plays, ctx)).toEqual([]);
  });

  it('scores dispute type 4, temperature 3, step 2, channel 1', () => {
    const type = play('T', { disputeType: 'damage_responsibility' });
    const temp = play('H', { temperature: 'heated' });
    const step = play('S', { step: 'cool_down' });
    const chan = play('C', { channel: 'call' });
    const stepAndChan = play('SC', { step: 'cool_down', channel: 'call' });
    const tempAndChan = play('HC', { temperature: 'heated', channel: 'call' });
    // 4 (T) ties 4 (HC) and 3 (H) ties 3 (SC): ties fall back to id.
    expect(selectPlays([chan, step, temp, type, stepAndChan, tempAndChan], ctx).map(p => p.id))
      .toEqual(['HC', 'T', 'H', 'SC', 'S', 'C']);
  });

  it('breaks a tie by cooled rate, but only once a play has been shown five times', () => {
    const proven = play('Z', { shownCount: 10, cooledCount: 7 });
    const weaker = play('Y', { shownCount: 10, cooledCount: 2 });
    const lucky = play('X', { shownCount: 4, cooledCount: 4 });   // too few showings to count
    expect(selectPlays([lucky, weaker, proven], ctx).map(p => p.id)).toEqual(['Z', 'Y', 'X']);
  });

  it("then puts the building's own play ahead of the shared library, then orders by id", () => {
    const shared = play('P001');
    const own = play('f3a1c2d4-0000-4000-8000-000000000001', { tenantId: 'tenant-1' });
    const shared2 = play('P002');
    expect(selectPlays([shared2, shared, own], ctx).map(p => p.id)).toEqual([own.id, 'P001', 'P002']);
  });

  it('does not change the list it was given', () => {
    const plays = [P011, P010, P018];
    selectPlays(plays, ctx);
    expect(plays.map(p => p.id)).toEqual(['P011', 'P010', 'P018']);
  });
});
