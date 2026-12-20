import { useState } from 'react';
import type { CaseComm } from '@/types/issues';
import type { Dispute, DisputeEvent } from '@/types/disputes';
import { Button, Card, INPUT, SectionLabel, Why } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import { addDays } from '../../../runbook/model';
import { stepEventTarget, STEP_NAME, TEMPERATURE_LABEL } from '../defaults';

/** One event as a sentence. */
export function eventSentence(e: DisputeEvent): string {
  switch (e.kind) {
    case 'flagged': return `Flagged as a dispute.${e.tempAfter ? ` Temperature: ${TEMPERATURE_LABEL[e.tempAfter]}.` : ''}`;
    case 'temperature': return e.tempBefore && e.tempAfter ? `Temperature: ${TEMPERATURE_LABEL[e.tempBefore]} to ${TEMPERATURE_LABEL[e.tempAfter]}.` : 'Temperature updated.';
    case 'lead_changed': return e.body || 'Lead changed.';
    case 'step': { const to = stepEventTarget(e); return to ? `Moved to ${STEP_NAME[to]}.` : 'Moved to the next step.'; }
    case 'closed': return e.body && !e.body.includes('→') ? e.body : 'Closed.';
    case 'reopened': return 'Reopened.';
    default: return e.body || '';
  }
}

/** What has happened: the dispute's own events with the action's communications from the month before it opened. */
export default function TimelineCard({ dispute, events, comms, onAddNote, className }: { dispute: Dispute; events: DisputeEvent[]; comms: CaseComm[]; onAddNote: (text: string) => void; className?: string }) {
  const [note, setNote] = useState('');
  const from = addDays(dispute.openedAt.slice(0, 10), -30);
  const rows = [
    ...events.map((e, i) => ({ key: `e:${e.id}`, at: e.createdAt, order: i, text: eventSentence(e) })),
    // The note flagging wrote on the action says what the first event already says.
    ...comms.filter(m => (m.date || '') >= from && m.type !== 'note').map((m, i) => ({ key: `c:${m.id}`, at: `${(m.date || '').slice(0, 10)}T00:00:00`, order: i, text: `${m.method ? `${m.method[0].toUpperCase()}${m.method.slice(1)}: ` : ''}${m.subject}${m.sentBy ? ` (${m.sentBy})` : ''}` })),
  ].filter(r => r.text).sort((a, b) => a.at.localeCompare(b.at) || a.order - b.order);
  return (
    <Card aria-label="What has happened" className={className}>
      <SectionLabel>What has happened</SectionLabel>
      <ol className="m-0 flex list-none flex-col p-0">
        {rows.map(r => (
          <li key={r.key} className="flex gap-3 border-b border-ux2-line py-2 text-sm last:border-b-0">
            <span className="w-[56px] shrink-0 text-ux2-muted">{dayLabel(r.at.slice(0, 10))}</span>
            <span className="min-w-0 text-ux2-ink">{r.text}</span>
          </li>
        ))}
      </ol>
      <form aria-label="Add a note" onSubmit={e => { e.preventDefault(); if (!note.trim()) return; onAddNote(note.trim()); setNote(''); }} className="flex flex-wrap items-center gap-1.5">
        <input aria-label="Add a note for the board" value={note} onChange={e => setNote(e.target.value)} placeholder="Add a note for the board" className={`${INPUT} min-w-[180px] flex-1`} />
        <Button type="submit" size="sm" disabled={!note.trim()}>Add</Button>
      </form>
      <Why>Notes here are for the board only.</Why>
    </Card>
  );
}
