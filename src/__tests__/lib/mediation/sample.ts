import type { MediationIssue, Ranking } from '@/types/mediation';

export const issue = (id: string, label: string, addedByPartyId: string | null = null): MediationIssue =>
  ({ id, disputeId: 'd1', label, addedByPartyId, sortOrder: 0 });
export const ranks = (r: Record<string, number>): Ranking[] => Object.entries(r).map(([issueId, rank]) => ({ issueId, rank }));

// The canvas sample: a is 4B, b is 3B.
export const ISSUES = [
  issue('foot', 'Footsteps'), issue('knock', 'Knock before a report'), issue('music', 'Weekend music'),
  issue('rugs', 'Rugs'), issue('work', 'Workouts'),
];
export const A = ranks({ foot: 4, knock: 1, music: 2, rugs: 3, work: 5 });
export const B = ranks({ foot: 1, knock: 5, music: 2, rugs: 4, work: 3 });
