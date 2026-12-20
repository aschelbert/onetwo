import type { CoachPlay } from '@/types/disputes';

/** Splits CSV text into rows of fields; handles quoted fields with commas and doubled quotes. */
export function parseCsv(text: string): string[][] {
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

/** The seeded play library (supabase/seed/coach_plays.csv) as plays, each with the status its row carries. */
export function parseLibrary(csv: string): CoachPlay[] {
  const [header, ...lines] = parseCsv(csv);
  if (!header) return [];
  const col = (name: string) => header.indexOf(name);
  return lines.map(l => ({
    id: l[col('id')], tenantId: null, moment: l[col('moment')],
    temperature: l[col('temperature')] as CoachPlay['temperature'], disputeType: l[col('dispute_type')],
    step: l[col('step')] as CoachPlay['step'], channel: l[col('channel')] as CoachPlay['channel'],
    technique: l[col('technique')] as CoachPlay['technique'], say: l[col('say')], thenDo: l[col('then_do')] ?? '', avoid: l[col('avoid')] ?? '',
    status: l[col('status')] as CoachPlay['status'], shownCount: 0, cooledCount: 0,
  }));
}
