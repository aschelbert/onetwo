import { describe, it, expect } from 'vitest';
import libraryCsv from '../../../supabase/seed/coach_plays.csv?raw';
import { QUIET_WORD_FALLBACK, SAFETY_FALLBACK, chairLines, fallbackChairLine, playsFromCsv, quietWordLine, safetyGuidance, turnLength } from '@/ux2/community/floor/chairLine';
import type { CoachPlay } from '@/types/disputes';

const FALLBACK = 'I can hear this matters to a lot of people. Everyone who wants to speak gets two minutes, once, before anyone speaks twice. Dana, you are first.';
const library = playsFromCsv(libraryCsv);
const play = (over: Partial<CoachPlay>): CoachPlay => ({ id: 'X1', tenantId: null, moment: 'crowd_piles_on', temperature: 'any', disputeType: 'any', step: 'any', channel: 'meeting', technique: 'reframe', say: 'Line.', thenDo: '', avoid: '', status: 'active', shownCount: 0, cooledCount: 0, ...over });

describe('chairLines', () => {
  it('with no library there is still a line', () => {
    expect(chairLines([], { temperature: 'heated', firstName: 'Dana' })).toEqual([FALLBACK]);
    expect(fallbackChairLine('Dana')).toBe(FALLBACK);
  });
  it('the built-in line is always present and always last', () => {
    for (const plays of [[], library, [play({})], [play({ moment: 'interrupting' })]]) {
      const lines = chairLines(plays, { temperature: 'heated', firstName: 'Dana', question: 'Should the board get another bid?' });
      expect(lines.length).toBeGreaterThan(0);
      expect(lines[lines.length - 1]).toBe(FALLBACK);
      expect(lines.every(l => l.trim().length > 0)).toBe(true);
    }
  });
  it('drops the last sentence when nobody is next, and follows the turn length', () => {
    expect(chairLines([], { temperature: 'heated' })[0]).toBe('I can hear this matters to a lot of people. Everyone who wants to speak gets two minutes, once, before anyone speaks twice.');
    expect(chairLines([], { temperature: 'heated', speakerSeconds: 180 })[0]).toContain('gets three minutes, once');
    expect(turnLength(60)).toBe('one minute');
    expect(turnLength(90)).toBe('90 seconds');
  });
  it('takes library lines for a room piling on, in a meeting, with the question and the name filled', () => {
    const lines = chairLines(library, { temperature: 'heated', firstName: 'Dana', question: 'Should the board get another bid before it decides on roof contract?' });
    expect(lines.length).toBeGreaterThan(1);
    expect(lines[0]).toBe('I can hear this matters to a lot of people. The question on the floor is should the board get another bid before it decides on roof contract. I will take speakers one at a time.');
    expect(lines.join(' ')).not.toMatch(/\{/);
  });
  it('uses only meeting plays for this moment, and never a retired one', () => {
    const lines = chairLines([
      play({ id: 'A', say: 'Meeting line for {first_name}.' }),
      play({ id: 'B', say: 'Phone line.', channel: 'call' }),
      play({ id: 'C', say: 'Other moment.', moment: 'interrupting' }),
      play({ id: 'D', say: 'Retired line.', status: 'retired' }),
      play({ id: 'E', say: 'Hostile only.', temperature: 'hostile' }),
    ], { temperature: 'heated', firstName: 'Dana' });
    expect(lines).toEqual(['Meeting line for Dana.', FALLBACK]);
  });
  it('shows a gap as a prompt, never as nothing', () => {
    expect(chairLines([play({ say: '{first_name}, the floor is yours.' })], { temperature: 'heated' })[0]).toBe('[their first name], the floor is yours.');
  });
});

describe('quietWordLine', () => {
  it('has a fallback', () => expect(quietWordLine([])).toBe(QUIET_WORD_FALLBACK));
  it('takes a face-to-face line from the library that needs no filling in', () => {
    const line = quietWordLine(library);
    expect(line).not.toMatch(/\{/);
    expect(line.length).toBeGreaterThan(10);
  });
  it('skips a line that needs words only the speaker has', () => {
    expect(quietWordLine([play({ moment: 'same_point_again', channel: 'any', say: '{mirror_last_words}?' })])).toBe(QUIET_WORD_FALLBACK);
  });
});

describe('safetyGuidance', () => {
  it('has a fallback that points to 911 and away from the minutes', () => {
    expect(safetyGuidance([])).toBe(SAFETY_FALLBACK);
    expect(SAFETY_FALLBACK).toMatch(/911/);
  });
  it("uses the meeting play's guidance, not its line to say", () => {
    const g = safetyGuidance(library);
    expect(g).toBe('Clear the room calmly. Call 911 if anyone is in danger. Record what was said in a private board note, not the minutes.');
  });
});
