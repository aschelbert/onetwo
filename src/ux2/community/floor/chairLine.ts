/**
 * What the chair can say. Lines come from the coach's play library when the
 * building has one, and always end with a built-in line, so the card is never
 * empty. A lookup: nothing here calls a service.
 */
import { selectPlays } from '@/lib/disputes/selectPlay';
import { fillSlots } from '@/lib/disputes/fillSlots';
import { SAFETY_MOMENT, type CoachPlay, type Temperature } from '@/types/disputes';
import { DEFAULT_SPEAKER_SECONDS } from './types';

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five'];

/** "two minutes", "90 seconds". */
export function turnLength(seconds: number): string {
  if (seconds % 60 !== 0) return `${seconds} seconds`;
  const m = seconds / 60;
  return `${NUMBER_WORDS[m] ?? m} minute${m === 1 ? '' : 's'}`;
}

/** The line used when the library has nothing for the moment. */
export function fallbackChairLine(firstName?: string, speakerSeconds = DEFAULT_SPEAKER_SECONDS): string {
  const base = `I can hear this matters to a lot of people. Everyone who wants to speak gets ${turnLength(speakerSeconds)}, once, before anyone speaks twice.`;
  const name = (firstName ?? '').trim();
  return name ? `${base} ${name}, you are first.` : base;
}

export interface ChairLineContext {
  /** Not tracked in a meeting; the panel passes 'heated'. */
  temperature: Temperature;
  /** The restated question. */
  question?: string;
  /** First name of whoever speaks next. */
  firstName?: string;
  speakerSeconds?: number;
}

/** The question as it reads inside a sentence: "the question on the floor is whether..." has no question mark of its own. */
const asIssue = (q?: string) => {
  const t = (q ?? '').trim().replace(/[?.!]+$/, '');
  return t && /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
};

/**
 * Lines for a room that is piling on, best first, slots filled. The built-in
 * line is always last, so there is always at least one.
 */
export function chairLines(plays: CoachPlay[], ctx: ChairLineContext): string[] {
  const values = { issue: asIssue(ctx.question), first_name: ctx.firstName };
  const fromLibrary = selectPlays(plays, { moment: 'crowd_piles_on', temperature: ctx.temperature, disputeType: 'any', step: 'cool_down', channel: 'meeting' })
    .filter(p => p.status !== 'retired' && p.say.trim())
    .map(p => fillSlots(p.say, values));
  return [...new Set([...fromLibrary, fallbackChairLine(ctx.firstName, ctx.speakerSeconds)])];
}

export const QUIET_WORD_FALLBACK = 'It sounds like you are worried this was already decided. What would you need to see to trust the choice?';

/** One line for a quiet word during a recess, face to face. */
export function quietWordLine(plays: CoachPlay[]): string {
  for (const moment of ['get_to_thats_right', 'same_point_again']) {
    // A line that needs words only the speaker has (their point, in their words) is no use as a prompt here.
    const play = selectPlays(plays, { moment, temperature: 'heated', disputeType: 'any', step: 'cool_down', channel: 'in_person' })
      .find(p => p.status !== 'retired' && p.say.trim() && !/\{/.test(p.say));
    if (play) return play.say;
  }
  return QUIET_WORD_FALLBACK;
}

export const SAFETY_FALLBACK = 'Clear the room calmly. If anyone is in danger, call 911. Write down what was said in a private note for the board, not in the minutes.';

/** What to do when someone is being threatened. Safety, not negotiation: this is guidance, never a line to try. */
export function safetyGuidance(plays: CoachPlay[]): string {
  const play = selectPlays(plays, { moment: SAFETY_MOMENT, temperature: 'hostile', disputeType: 'any', step: 'cool_down', channel: 'meeting' })
    .find(p => p.status !== 'retired' && p.channel === 'meeting' && p.thenDo.trim());
  return play?.thenDo.trim() || SAFETY_FALLBACK;
}

/** Splits CSV text into rows of fields; handles quoted fields with commas and doubled quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(f => f !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

/** The seeded library file as plays. */
export function playsFromCsv(csv: string): CoachPlay[] {
  const [header, ...lines] = parseCsv(csv);
  if (!header) return [];
  const col = (name: string) => header.indexOf(name);
  return lines.map(l => ({
    id: l[col('id')], tenantId: null, moment: l[col('moment')],
    temperature: l[col('temperature')] as CoachPlay['temperature'], disputeType: l[col('dispute_type')],
    step: l[col('step')] as CoachPlay['step'], channel: l[col('channel')] as CoachPlay['channel'],
    technique: l[col('technique')] as CoachPlay['technique'], say: l[col('say')] ?? '', thenDo: l[col('then_do')] ?? '', avoid: l[col('avoid')] ?? '',
    status: l[col('status')] as CoachPlay['status'], shownCount: 0, cooledCount: 0,
  }));
}
