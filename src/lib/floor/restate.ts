/**
 * The question, restated. When a remark turns an item hot, the chair puts a
 * neutral question in front of the room in its place: no names, no motives.
 * This is a template the chair edits. Nothing here calls a service.
 */
import type { FloorConcern } from '@/types/floor';

export const CONCERNS: FloorConcern[] = ['more_bids', 'more_time', 'more_information', 'who_decides', 'cost', 'fairness'];

export const CONCERN_LABEL: Record<FloorConcern, string> = {
  more_bids: 'Wants more bids',
  more_time: 'Wants more time',
  more_information: 'Wants more information',
  who_decides: 'Who gets to decide',
  cost: 'The cost',
  fairness: 'Fairness',
};

const PATTERN: Record<FloorConcern, (subject: string) => string> = {
  more_bids: s => `Should the board get another bid before it votes on ${s}?`,
  more_time: s => `Should the board take more time before it votes on ${s}?`,
  more_information: s => `What does the board need to know before it votes on ${s}?`,
  who_decides: s => `Is ${s} a decision for the board, or one for the owners?`,
  cost: s => `Is the cost of ${s} one the building can carry?`,
  fairness: s => `Does ${s} treat every owner the same way?`,
};

const DETERMINER = /^(the|a|an|this|that|these|those|its|our|all|each|every|any|next|new)\b/i;

/** "I move that the board approve the roof contract." becomes "approve the roof contract". */
export function motionInfinitive(motionText: string | null | undefined): string {
  let t = (motionText ?? '').replace(/\s+/g, ' ').trim().replace(/[.?!]+$/, '');
  t = t.replace(/^(i\s+)?(hereby\s+)?(move|motion|moved|resolved|resolve|proposal|proposed)\b[\s,:]*/i, '');
  t = t.replace(/^(that|to)\s+/i, '');
  t = t.replace(/^(the\s+)?(board(\s+of\s+directors)?|association)\s+(should\s+|shall\s+|will\s+)?/i, '');
  t = t.replace(/^to\s+/i, '');
  t = t.replace(/^(should|shall|will)\s+/i, '').replace(/^the\s+board\s+/i, '');
  if (!t) return '';
  // A sentence start is lowered; an acronym or a name is left as written.
  return /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
}

/** What the motion is about: "approve the roof contract" becomes "the roof contract". */
export function motionSubject(motionText: string | null | undefined, title?: string): string {
  const inf = motionInfinitive(motionText);
  if (inf) {
    const rest = inf.replace(/^\S+\s+/, '');
    if (rest !== inf && DETERMINER.test(rest)) return rest;
    return `the motion to ${inf}`;
  }
  const t = (title ?? '').trim().replace(/[.?!]+$/, '');
  return t ? `"${t}"` : 'this item';
}

const HINTS: [FloorConcern, RegExp][] = [
  ['more_bids', /\b(bids?|quotes?|estimates?|proposals?|shop(ped)? around)\b/i],
  ['who_decides', /\b(owners? (should|must|get to) (vote|decide)|put it to (a|the) vote|not (the board'?s|your) (call|decision)|who decides|authority|bylaws)\b/i],
  ['more_time', /\b(rush(ed|ing)?|too fast|slow down|wait|postpone|table (it|this)|more time|first (we|i)('ve| have)? heard)\b/i],
  ['more_information', /\b(numbers|details|documents?|contract|see the|show (us|me)|explain|what exactly|never (told|saw|seen))\b/i],
  ['fairness', /\b(fair|unfair|same rules?|singled out|favou?r(s|ed|itism)?|some (owners|units))\b/i],
  ['cost', /\b(cost|price|expensive|afford|too much|budget|assessment|dollars?|\$\d)/i],
];

/** A guess at the concern from what was said. Only picks a pattern: none of the remark's words are ever reused. */
export function suggestConcern(remark: string | null | undefined): FloorConcern | null {
  const text = remark ?? '';
  if (!text.trim()) return null;
  return HINTS.find(([, re]) => re.test(text))?.[0] ?? null;
}

export interface RestateInput {
  motionText?: string | null;
  /** What was said. Read only to guess the concern when no chip is picked. */
  remark?: string | null;
  concern?: FloorConcern | null;
  /** The item's title, used when there is no motion yet. */
  title?: string;
}

/**
 * A neutral question for the room. With a concern, that concern's pattern
 * around the subject of the motion; otherwise the motion itself as a question.
 * The motion's own words are kept, so run the result through flagWords before
 * it goes on the room display.
 */
export function restateQuestion({ motionText, remark, concern, title }: RestateInput): string {
  const chip = concern ?? suggestConcern(remark);
  if (chip) return PATTERN[chip](motionSubject(motionText, title));
  const inf = motionInfinitive(motionText);
  if (inf) return `Should the board ${inf}?`;
  return `What should the board decide on ${motionSubject('', title)}?`;
}

/** Words that put a motive on someone. Short on purpose: it is a nudge to the chair, not a filter. */
export const MOTIVE_WORDS = [
  'hiding', 'hid', 'hidden', 'buddy', 'buddies', 'crony', 'cronies', 'lying', 'lied', 'liar', 'liars', 'scam', 'scammed',
  'fraud', 'corrupt', 'kickback', 'kickbacks', 'stealing', 'stole', 'cheating', 'cheated', 'rigged', 'crooked', 'shady',
  'bribe', 'bribed', 'coverup', 'cover-up', 'incompetent', 'sneaky',
];

/** Parts of a name too common to flag on their own. */
const NOT_A_NAME = new Set(['the', 'and', 'unit', 'apt', 'mr', 'mrs', 'ms', 'dr', 'jr', 'sr', 'board', 'member', 'owner', 'de', 'la', 'van', 'von']);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The words in a question that point at a person or a motive, as they appear
 * in the text and in the order they appear. Pass the names of the people in
 * the room; each part of a name counts.
 */
export function flagWords(text: string, names: string[] = []): string[] {
  const nameParts = names
    .flatMap(n => n.split(/[\s,]+/))
    .map(p => p.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
    .filter(p => p.length >= 2 && !NOT_A_NAME.has(p.toLowerCase()));
  const wanted = [...new Set([...MOTIVE_WORDS, ...nameParts].map(w => w.toLowerCase()))];
  if (!wanted.length || !text) return [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${wanted.sort((a, b) => b.length - a.length).map(escapeRe).join('|')})(?:'s)?(?![\\p{L}\\p{N}])`, 'giu');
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
