/**
 * The summary the lead sends an owner to confirm (pure). It is only what the
 * board heard. It never carries a proposal, a rule or the board's view.
 */
import type { DisputeParty } from '@/types/disputes';

const MAX_LINES = 5;
const sentence = (s: string) => { const t = s.trim().replace(/[.\s]+$/, ''); return t ? `${t}.` : ''; };
const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

/** One interest, said back to the owner. */
export function interestLine(interest: string): string {
  const t = interest.trim().replace(/[.\s]+$/, '');
  if (!t) return '';
  const rest = (n: number) => t.slice(n).trim();
  if (/^feels\s/i.test(t)) return `That felt like ${rest(5)}.`;
  if (/^worried\s/i.test(t)) return `You worry ${rest(7)}.`;
  if (/^hard to\s/i.test(t)) return `It is hard to ${rest(7)}.`;
  return `It matters to you that ${lowerFirst(t)}.`;
}

/** Up to five lines, one sentence each: what they said, then what matters underneath. */
export function buildSummary(owner: Pick<DisputeParty, 'positionText' | 'interests'>): string[] {
  const said = (owner.positionText.trim().match(/^[^.!?]+[.!?]?/)?.[0] ?? '').trim();
  const first = said ? `You said: “${sentence(said)}”` : '';
  return [first, ...owner.interests.map(interestLine)].filter(Boolean).slice(0, MAX_LINES);
}

const BOARD_WORDS = /\b(bylaws?|rules?|must|owes?|owed|policy|policies)\b/i;
export const KEEP_OUT = "Keep the board's position out of this. It is only what you heard.";

/** A message for each line that carries the board's position, null for the rest. */
export function checkSummary(lines: string[]): (string | null)[] {
  return lines.map(l => (BOARD_WORDS.test(l) ? KEEP_OUT : null));
}
