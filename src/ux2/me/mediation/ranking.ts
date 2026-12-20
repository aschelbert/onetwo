/**
 * An owner's order of the issues (pure). The order is a list of issue ids,
 * top matters most; 'own' stands for the one issue the owner is adding.
 */
import type { Ranking, SubmitRanking } from '@/types/mediation';

export const OWN = 'own';

function swap(order: string[], i: number, j: number): string[] {
  if (i < 0 || j < 0 || i >= order.length || j >= order.length) return order;
  const next = order.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** One place up. The top one stays where it is. */
export const moveUp = (order: string[], id: string) => swap(order, order.indexOf(id), order.indexOf(id) - 1);
/** One place down. The last one stays where it is. */
export const moveDown = (order: string[], id: string) => (order.includes(id) ? swap(order, order.indexOf(id), order.indexOf(id) + 1) : order);

/** Ranks 1 to n in order, each issue once. */
export function toRankings(order: string[]): SubmitRanking[] {
  return [...new Set(order)].map((issueId, i) => ({ issueId, rank: i + 1 }));
}

/** The order an owner already sent, with any issue they have not ranked yet after it, in the list's own order. */
export function fromRankings(issueIds: string[], rankings: Ranking[]): string[] {
  const ranked = rankings.filter(r => issueIds.includes(r.issueId)).sort((a, b) => a.rank - b.rank).map(r => r.issueId);
  return [...new Set([...ranked, ...issueIds])];
}
