/**
 * The agreement that is filed when a mediation closes (pure, apart from
 * making the file). It holds the final terms and the dates. It never holds
 * what either owner submitted, their rankings, or the mediator's working notes.
 */
import type { Decision, DecisionLine, MediationParty, PartyResponse } from '@/types/mediation';
import { dayLabel } from '../../home/calendar';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const day = (iso?: string | null) => (iso ? dayLabel(iso.slice(0, 10)) : '');
export const unitOf = (p: Pick<MediationParty, 'unitNumber' | 'displayName'>) => (p.unitNumber ? `Unit ${p.unitNumber}` : p.displayName);

export function asksOf(line: Pick<DecisionLine, 'asksPartyId'>, parties: MediationParty[]): string {
  const p = parties.find(x => x.id === line.asksPartyId);
  return p ? unitOf(p) : 'Both';
}

/** The dated record, one line each. Says that a line was looked at again, never which or why. */
export function closeRecord(decisions: Decision[], responses: PartyResponse[], parties: MediationParty[]): string[] {
  const out: string[] = [];
  const released = decisions.filter(d => d.status !== 'draft' && d.releasedAt).sort((a, b) => a.version - b.version);
  released.forEach((d, i) => out.push(i === 0 ? `Decision released ${day(d.releasedAt)}.` : `Revised after one line was looked at again, ${day(d.releasedAt)}.`));
  const last = released[released.length - 1];
  if (!last) return out;
  for (const p of parties) {
    const r = responses.find(x => x.decisionId === last.id && x.partyId === p.id);
    if (r?.response === 'accept') out.push(`${unitOf(p)} accepted ${day(r.createdAt)}.`);
    else if (r?.keptAt) out.push(`${unitOf(p)} asked for one line to be looked at again. The mediator kept it as written ${day(r.keptAt)}.`);
  }
  return out;
}

export function agreementHtml(o: { title: string; mediatorName: string; closedOn: string; parties: MediationParty[]; decision: Decision; lines: DecisionLine[]; record: string[] }): string {
  const lines = o.lines.slice().sort((a, b) => a.sortOrder - b.sortOrder);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(o.title)}</title>
<style>body{font:16px/1.5 Georgia,serif;max-width:680px;margin:40px auto;padding:0 20px;color:#16213a}h1{font-size:24px}h2{font-size:16px;margin-top:28px}li{margin:6px 0}small{color:#5b6472}</style></head><body>
<h1>Agreement reached by mediation</h1>
<p>${esc(o.title)}</p>
<p><small>Between ${o.parties.map(p => esc(unitOf(p))).join(' and ')}. Mediated by ${esc(o.mediatorName)}. Closed ${esc(dayLabel(o.closedOn))}.</small></p>
<h2>Final terms</h2>
<ol>${lines.map(l => `<li>${esc(l.body)} <small>(${esc(asksOf(l, o.parties))}${l.dueOn ? `, by ${esc(dayLabel(l.dueOn))}` : ''})</small></li>`).join('')}</ol>
${o.decision.reasonNote.trim() ? `<h2>The mediator's reason</h2><p>${esc(o.decision.reasonNote)}</p>` : ''}
<h2>Record</h2>
<ul>${o.record.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
<p><small>Nothing in this agreement goes on either unit's record. What each owner wrote to the mediator stays sealed.</small></p>
</body></html>`;
}

export function agreementFile(html: string): File {
  return new File([html], 'Mediation agreement.html', { type: 'text/html' });
}
