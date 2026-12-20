import { describe, it, expect } from 'vitest';
import { analyzeGaps } from '@/lib/mediation/gaps';
import { A, B, ISSUES, issue, ranks } from './sample';

describe('analyzeGaps', () => {
  it('reads the canvas sample', () => {
    const rows = analyzeGaps(ISSUES, A, B);
    const by = Object.fromEntries(rows.map(r => [r.issueId, r]));
    expect(by.foot).toMatchObject({ rankA: 4, rankB: 1, kind: 'easy_trade', giver: 'a' });
    expect(by.knock).toMatchObject({ rankA: 1, rankB: 5, kind: 'easy_trade', giver: 'b' });
    expect(by.music).toMatchObject({ kind: 'needs_call' });
    expect(by.music.giver).toBeUndefined();
    expect(by.rugs).toMatchObject({ kind: 'low_for_both' });
    expect(by.work).toMatchObject({ rankA: 5, rankB: 3, kind: 'easy_trade', giver: 'a' });
  });

  it('puts easy trades first, then calls, then close, then low for both', () => {
    expect(analyzeGaps(ISSUES, A, B).map(r => r.issueId)).toEqual(['foot', 'knock', 'work', 'music', 'rugs']);
    const rows = analyzeGaps(
      [issue('low', 'Low'), issue('close', 'Close'), issue('call', 'Call'), issue('easy', 'Easy')],
      ranks({ low: 4, close: 2, call: 1, easy: 3 }),
      ranks({ low: 3, close: 3, call: 2, easy: 1 }),
    );
    expect(rows.map(r => r.kind)).toEqual(['easy_trade', 'needs_call', 'close', 'low_for_both']);
  });

  it('applies the rules in order', () => {
    const one = (ra: number, rb: number) => analyzeGaps([issue('x', 'X')], ranks({ x: ra }), ranks({ x: rb }))[0];
    expect(one(1, 2).kind).toBe('needs_call');   // both at 2 or better wins over everything
    expect(one(1, 3)).toMatchObject({ kind: 'easy_trade', giver: 'b' });
    expect(one(5, 3)).toMatchObject({ kind: 'easy_trade', giver: 'a' }); // two apart beats "both 3 or worse"
    expect(one(3, 4).kind).toBe('low_for_both');
    expect(one(3, 3).kind).toBe('low_for_both');
    expect(one(2, 3).kind).toBe('close');
  });

  it('leaves out an issue only one of them ranked', () => {
    const rows = analyzeGaps([...ISSUES, issue('own', 'Parking', 'pa')], [...A, { issueId: 'own', rank: 6 }], B);
    expect(rows).toHaveLength(5);
    expect(rows.some(r => r.issueId === 'own')).toBe(false);
  });
});
