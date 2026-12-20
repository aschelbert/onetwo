/**
 * The list both owners rank, to start from (pure). The board member opening
 * the mediation ticks the ones that fit and can add their own.
 */
import { disputeTypeForSituation } from '@/lib/disputes/typeMap';
import type { CaseTrackerCase } from '@/types/issues';

export const MIN_ISSUES = 3;
export const MAX_ISSUES = 6;

const NEIGHBORS = [
  'Noise after quiet hours',
  'Noise during the day',
  'A knock on the door before any report to the board',
  'Smoke or smells',
  'Shared wall or floor',
  'Who pays for any fix',
];
const GENERAL = [
  'What happened',
  'What should change',
  'Who pays for any fix',
  'How the two of you raise problems next time',
];

export function issueSuggestions(c: Pick<CaseTrackerCase, 'sitId'>): string[] {
  return disputeTypeForSituation(c.sitId) === 'neighbor_conflicts' ? [...NEIGHBORS] : [...GENERAL];
}

/** Why the list cannot be used yet, or nothing when it can. */
export function issueListProblem(labels: string[]): string | null {
  if (labels.length < MIN_ISSUES) return `Pick at least ${MIN_ISSUES} for them to rank.`;
  if (labels.length > MAX_ISSUES) return `Keep it to ${MAX_ISSUES} at most.`;
  return null;
}

/** Adds a label once, trimmed; the same words in another case count as the same issue. */
export function addIssue(labels: string[], label: string): string[] {
  const clean = label.trim().replace(/\s+/g, ' ');
  if (!clean || labels.some(l => l.toLowerCase() === clean.toLowerCase())) return labels;
  return [...labels, clean];
}
