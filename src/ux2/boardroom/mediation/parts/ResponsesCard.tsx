import { useState } from 'react';
import type { Decision, DecisionLine, MediationParty, PartyResponse } from '@/types/mediation';
import { Button, Card, Chip, Field, SectionLabel, Why } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import { unitOf } from '../agreement';
import { partyFirstName } from '../stage';

const AREA = 'w-full rounded-[14px] border border-ux2-line-strong bg-white px-3.5 py-2.5 text-sm font-normal text-ux2-ink placeholder:text-ux2-dim';

/** Where the released decision stands with each owner. Each answers the mediator, never the other owner. */
export default function ResponsesCard({ decision, lines, parties, responses, suggestEscalation, revising, onRevise, onKeep, className }: {
  decision: Decision; lines: DecisionLine[]; parties: MediationParty[]; responses: PartyResponse[]; suggestEscalation: boolean;
  /** The line open for revision in the decision card, if any. */
  revising: string | null;
  onRevise: (lineId: string) => void; onKeep: (response: PartyResponse, note: string) => void; className?: string;
}) {
  const [keeping, setKeeping] = useState<string | null>(null);
  const [note, setNote] = useState('');
  return (
    <Card tone="white" aria-label="Their answers" className={className}>
      <SectionLabel>Their answers{decision.version > 1 ? ` to version ${decision.version}` : ''}</SectionLabel>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {parties.map(p => {
          const r = responses.find(x => x.decisionId === decision.id && x.partyId === p.id);
          const line = r?.lineId ? lines.find(l => l.id === r.lineId) : undefined;
          return (
            <li key={p.id} data-answer={p.id} className="flex flex-col gap-2 border-b border-ux2-line pb-3 text-sm text-ux2-ink last:border-b-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b className="font-semibold">{p.displayName || unitOf(p)}{p.unitNumber ? `, Unit ${p.unitNumber}` : ''}</b>
                {!r ? <Chip tone="ghost">No answer yet</Chip>
                  : r.response === 'accept' ? <Chip tone="sage">Accepted {dayLabel(r.createdAt.slice(0, 10))}</Chip>
                    : r.keptAt ? <Chip tone="ghost">Kept as written {dayLabel(r.keptAt.slice(0, 10))}</Chip>
                      : <Chip tone="amber">Asked to reconsider</Chip>}
              </div>
              {r?.response === 'reconsider' && (
                <>
                  {line && <p className="m-0 text-ux2-muted">The line: “{line.body}”</p>}
                  <p className="m-0 whitespace-pre-wrap">Their reason: {r.reason}</p>
                  {r.keptAt && r.keptNote && <p className="m-0 text-ux2-muted">Your answer: {r.keptNote}</p>}
                  {!r.keptAt && keeping !== r.id && (
                    <div className="flex flex-col gap-2 md:flex-row">
                      {line && <Button size="sm" disabled={revising === line.id} onClick={() => onRevise(line.id)}>Revise that line</Button>}
                      <Button size="sm" variant="ghost" onClick={() => { setKeeping(r.id); setNote(''); }}>Keep it as written</Button>
                    </div>
                  )}
                  {!r.keptAt && keeping === r.id && (
                    <form aria-label={`Keep it as written, for ${partyFirstName(p)}`} onSubmit={e => { e.preventDefault(); if (note.trim()) { onKeep(r, note.trim()); setKeeping(null); } }} className="flex flex-col gap-2 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3">
                      <Field label={`Tell ${partyFirstName(p)} why it stays. Only ${partyFirstName(p)} reads this.`}>
                        <textarea rows={3} value={note} onChange={e => setNote(e.target.value)} className={AREA} />
                      </Field>
                      <Why>This is your final word on that line. {partyFirstName(p)} is told an answer is waiting under My Unit; the note itself stays out of the Outbox.</Why>
                      <div className="flex flex-col gap-2 md:flex-row">
                        <Button type="submit" size="sm" disabled={!note.trim()}>Keep it as written and tell {partyFirstName(p)}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setKeeping(null)}>Cancel</Button>
                      </div>
                    </form>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
      {suggestEscalation && <Why className="text-ux2-amber">Two rounds have not settled it. Consider an outside mediator or a hearing before a third.</Why>}
    </Card>
  );
}
