// Where two owners' rankings line up and where they do not. No AI: four
// rules, applied in order, over the issues both of them ranked.

import type { GapKind, GapRow, MediationIssue, Ranking } from '@/types/mediation';

export type { GapKind, GapRow };

const ORDER: Record<GapKind, number> = { easy_trade: 0, needs_call: 1, close: 2, low_for_both: 3 };

/**
 * One row per issue both parties ranked (an issue only one party added has no
 * second rank, so it has no gap). 1 matters most.
 *
 *   both at 2 or better      needs_call    it matters a lot to both
 *   2 or more apart          easy_trade    the giver is the one it matters less to
 *   both at 3 or worse       low_for_both
 *   anything else            close
 *
 * Easy trades come first, then the calls, then close, then low for both.
 */
export function analyzeGaps(issues: MediationIssue[], a: Ranking[], b: Ranking[]): GapRow[] {
  const rankA = new Map(a.map(r => [r.issueId, r.rank]));
  const rankB = new Map(b.map(r => [r.issueId, r.rank]));
  const rows: (GapRow & { at: number })[] = [];
  issues.forEach((issue, at) => {
    const ra = rankA.get(issue.id);
    const rb = rankB.get(issue.id);
    if (ra === undefined || rb === undefined) return;
    const row: GapRow & { at: number } = { issueId: issue.id, label: issue.label, rankA: ra, rankB: rb, kind: 'close', at };
    if (ra <= 2 && rb <= 2) row.kind = 'needs_call';
    else if (Math.abs(ra - rb) >= 2) { row.kind = 'easy_trade'; row.giver = ra > rb ? 'a' : 'b'; }
    else if (ra >= 3 && rb >= 3) row.kind = 'low_for_both';
    rows.push(row);
  });
  return rows
    .sort((x, y) => ORDER[x.kind] - ORDER[y.kind] || x.at - y.at)
    .map(({ at: _at, ...row }) => row);
}
