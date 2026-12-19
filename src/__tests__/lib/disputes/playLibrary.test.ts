import { describe, it, expect } from 'vitest';
import libraryCsv from '../../../../supabase/seed/coach_plays.csv?raw';
import { selectPlays } from '@/lib/disputes/selectPlay';
import { fillSlots, KNOWN_SLOTS, SPOKEN_SLOT_PROMPTS } from '@/lib/disputes/fillSlots';
import { DISPUTE_TYPES, MOMENTS, SAFETY_MOMENT, type CoachPlay } from '@/types/disputes';

// The seeded library itself (supabase/seed/coach_plays.csv), so the selection
// rules are checked against the real plays and the library against the code.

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

const [header, ...lines] = parseCsv(libraryCsv);
const col = (name: string) => header.indexOf(name);
const library: CoachPlay[] = lines.map(l => ({
  id: l[col('id')], tenantId: null, moment: l[col('moment')],
  temperature: l[col('temperature')] as CoachPlay['temperature'], disputeType: l[col('dispute_type')],
  step: l[col('step')] as CoachPlay['step'], channel: l[col('channel')] as CoachPlay['channel'],
  technique: l[col('technique')] as CoachPlay['technique'], say: l[col('say')], thenDo: l[col('then_do')], avoid: l[col('avoid')],
  status: l[col('status')] as CoachPlay['status'], shownCount: 0, cooledCount: 0,
}));

describe('the seeded play library', () => {
  it('has 181 plays with unique ids, all shipped as drafts', () => {
    expect(library).toHaveLength(181);
    expect(new Set(library.map(p => p.id)).size).toBe(181);
    expect(library.every(p => p.status === 'draft')).toBe(true);
  });

  it('ranks P018 above P010 above P011 for a raised voice on a heated damage call', () => {
    const ranked = selectPlays(library, {
      moment: 'raised_voice', temperature: 'heated', disputeType: 'damage_responsibility', step: 'cool_down', channel: 'call',
    });
    expect(ranked.map(p => p.id)).toEqual(['P018', 'P010', 'P011']);
  });

  it('leaves hostile-only plays out when things are only tense', () => {
    const hostileOnly = library.filter(p => p.temperature === 'hostile');
    expect(hostileOnly.length).toBeGreaterThan(0);
    for (const p of hostileOnly) {
      const ranked = selectPlays(library, { moment: p.moment, temperature: 'tense', disputeType: 'any', step: 'cool_down', channel: 'call' });
      expect(ranked.map(x => x.id)).not.toContain(p.id);
    }
  });

  it('uses only the moments and dispute types the app knows, and covers every moment', () => {
    for (const p of library) {
      expect(MOMENTS, p.id).toContain(p.moment);
      expect(DISPUTE_TYPES, p.id).toContain(p.disputeType);
    }
    expect(new Set(library.map(p => p.moment)).size).toBe(MOMENTS.length);
  });

  it('uses only slots fillSlots knows, and never leaves one blank or raw', () => {
    const known = new Set<string>([...KNOWN_SLOTS, ...Object.keys(SPOKEN_SLOT_PROMPTS)]);
    for (const p of library) {
      for (const text of [p.say, p.thenDo, p.avoid]) {
        for (const m of text.matchAll(/\{(\w+)\}/g)) expect(known, `${p.id} {${m[1]}}`).toContain(m[1]);
        const out = fillSlots(text, {});
        expect(out, p.id).not.toMatch(/[{}]/);
        expect(out, p.id).not.toMatch(/\[\s*\]/);
      }
    }
  });

  it('keeps the safety moment about ending the conversation, never about what to say next', () => {
    const safety = library.filter(p => p.moment === SAFETY_MOMENT);
    expect(safety.length).toBeGreaterThan(0);
    for (const p of safety) {
      expect(p.technique).toBe('boundary');
      expect(p.temperature).toBe('hostile');
    }
    expect(safety.some(p => p.thenDo.includes('911'))).toBe(true);
  });
});
