import { TEMPERATURES, type DisputeStep, type Technique, type Temperature } from '@/types/disputes';
import type { TalkChannel } from './context';

/** A play the person had in front of them during a talk. */
export interface ShownPlay { playId: string; moment: string; tempBefore: Temperature; say: string }

/** Remembers a shown play once; the first time it was shown is the one that counts. */
export function noteShown(list: ShownPlay[], entry: ShownPlay): ShownPlay[] {
  return list.some(x => x.playId === entry.playId) ? list : [...list, entry];
}

const heat = (t: Temperature) => TEMPERATURES.indexOf(t);
/** Whether the talk ended cooler than it was when this play came up. */
export const cooledFrom = (before: Temperature, end: Temperature) => heat(end) < heat(before);

export interface PlayResult { playId: string; moment: string; tempBefore: Temperature; tempAfter: Temperature; cooled: boolean }

/**
 * One result per play shown. A play counts as having helped when the talk
 * ended cooler than it was when the play came up, unless the person says
 * otherwise with the checkbox.
 */
export function resultsFor(list: ShownPlay[], endTemp: Temperature, checks: Record<string, boolean> = {}): PlayResult[] {
  return list.map(x => ({
    playId: x.playId, moment: x.moment, tempBefore: x.tempBefore, tempAfter: endTemp,
    cooled: Object.prototype.hasOwnProperty.call(checks, x.playId) ? checks[x.playId] : cooledFrom(x.tempBefore, endTemp),
  }));
}

/** A line cut to its first few words, for a list. */
export function firstWords(text: string, n = 8): string {
  const words = text.trim().split(/\s+/);
  return words.length <= n ? words.join(' ') : `${words.slice(0, n).join(' ')}…`;
}

/** What a talk is for at each step. */
export const TALK_GOAL: Partial<Record<DisputeStep, string>> = {
  cool_down: 'Goal: they agree to talk again. No proposals today.',
  hear: 'Goal: they feel heard. No proposals today.',
  confirm: 'Goal: they say "that\'s right".',
  trade: 'Goal: one trade they suggest, not you.',
};

/** Technique names in plain words. */
export const TECHNIQUE_LABEL: Record<Technique, string> = {
  label: 'Name the feeling', mirror: 'Repeat their last words', calibrated_question: 'Ask how or what', accusation_audit: 'Say their worst first',
  no_oriented_question: 'Ask a question they can say no to', summary: 'Say it back', reframe: 'Restate it', pause: 'Pause', boundary: 'Hold a line',
};

/** A play someone writes in their own words: a question asks, anything else names the feeling. */
export const techniqueFor = (say: string): Technique => (say.trim().endsWith('?') ? 'calibrated_question' : 'label');

export const PAUSE_FALLBACK = 'I want to get this right, and I cannot do that while we are both this wound up. Can we stop here and pick it up tomorrow?';
export const SAFETY_FALLBACK = 'Leave or hang up. If anyone is in danger, call 911. Tell another board member right away and write down exactly what was said.';
export const SAFETY_NOTE = 'The talk was ended for safety.';
export const HOSTILE_HINT = 'Offer a pause. Nothing good gets decided at this temperature.';

const CHANNEL_PHRASE: Record<TalkChannel, string> = { call: 'on a call', in_person: 'in person', email: 'by email' };
/** The timeline line for a talk. */
export function talkSentence(channel: TalkChannel, ownerFirst: string, note: string): string {
  return `Talked with ${ownerFirst} ${CHANNEL_PHRASE[channel]}.${note.trim() ? ` ${note.trim()}` : ''}`;
}
