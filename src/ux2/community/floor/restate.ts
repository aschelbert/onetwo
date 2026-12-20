/**
 * The question, restated. When an item turns hot the chair puts a neutral
 * question in front of the room: the question, not the person. A template the
 * chair edits. Nothing here calls a service.
 */
import type { Concern } from './types';

/** The concerns offered as chips. 'other' has no pattern of its own. */
export const CONCERN_CHIPS: { id: Exclude<Concern, 'other'>; label: string }[] = [
  { id: 'more_bids', label: 'More bids' },
  { id: 'more_time', label: 'More time' },
  { id: 'more_information', label: 'More information' },
  { id: 'who_decides', label: 'Who decides' },
  { id: 'cost', label: 'Cost' },
  { id: 'fairness', label: 'Fairness' },
];

const PATTERN: Record<Exclude<Concern, 'other'>, (subject: string) => string> = {
  more_bids: s => `Should the board get another bid before it decides on ${s}?`,
  more_time: s => `Should the board wait until the next meeting to decide on ${s}?`,
  more_information: s => `What does the board need to see before it decides on ${s}?`,
  who_decides: s => `Is ${s} for the board to decide, or for the owners?`,
  cost: s => `Is ${s} worth what it costs?`,
  fairness: s => `Is ${s} being applied the same way to everyone?`,
};

/** The item title as it reads mid-sentence: first letter lowered, unless it starts an acronym. */
export function subjectOf(title: string): string {
  const t = title.trim().replace(/[.?!:]+$/, '');
  if (!t) return 'this item';
  return /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
}

export interface RestateInput { title: string; voteQuestion?: string; concern?: Concern }

/** A neutral question for the room: the concern's pattern, else the item's own vote question, else a plain one. */
export function restate({ title, voteQuestion, concern }: RestateInput): string {
  const subject = subjectOf(title);
  if (concern && concern !== 'other') return PATTERN[concern](subject);
  if (voteQuestion?.trim()) return voteQuestion.trim();
  return `What should the board do about ${subject}?`;
}

/** Words that put a motive or an insult on someone. */
export const MOTIVE_WORDS = ['hiding', 'hid', 'buddy', 'friend', 'lying', 'lied', 'liar', 'scam', 'corrupt', 'crooked', 'incompetent', 'stupid'];

/** Parts of a name too common to flag on their own. */
const NOT_A_NAME = new Set(['the', 'and', 'unit', 'apt', 'mr', 'mrs', 'ms', 'dr', 'jr', 'sr', 'board', 'member', 'owner', 'owners', 'de', 'la', 'van', 'von', 'trust', 'llc', 'family', 'estate']);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The words in a question that point at a person or a motive, as written and
 * in the order they appear. `names` are the people in the room and on the
 * board; each part of a name counts.
 */
export function flagWords(text: string, names: string[] = []): string[] {
  if (!text) return [];
  const nameParts = names
    .flatMap(n => n.split(/[\s,&/]+/))
    .map(p => p.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
    .filter(p => p.length >= 3 && !NOT_A_NAME.has(p.toLowerCase()));
  const wanted = [...new Set([...MOTIVE_WORDS, ...nameParts].map(w => w.toLowerCase()))].sort((a, b) => b.length - a.length);
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${wanted.map(escapeRe).join('|')})(?:'s)?(?![\\p{L}\\p{N}])`, 'giu');
  const found: string[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(re)) {
    const key = m[1].toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(m[1]);
  }
  return found;
}
