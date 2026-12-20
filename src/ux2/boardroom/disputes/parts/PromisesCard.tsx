import { useState } from 'react';
import { Button, Card, Chip, SectionLabel, Why } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import type { PromiseRow } from '../rows';

/** After the agreement: each promise, who owes it, and whether it was kept. */
export default function PromisesCard({ rows, who, canMark, canReopen, reopenWhy, onDone, onReopen, className }: {
  rows: PromiseRow[]; who: (row: PromiseRow) => string; canMark: (row: PromiseRow) => boolean;
  /** Offer going back to trading terms, and the reason shown beside it. */
  canReopen: boolean; reopenWhy: string; onDone: (termId: string, proof: File | null) => void; onReopen: () => void; className?: string;
}) {
  const [proving, setProving] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  return (
    <Card aria-label="Promises" className={className}>
      <SectionLabel>Promises</SectionLabel>
      {rows.length === 0 && <p className="m-0 text-sm text-ux2-muted">Nothing was promised with a date.</p>}
      <ul className="m-0 flex list-none flex-col gap-0 p-0">
        {rows.map(r => (
          <li key={r.term.id} data-promise={r.term.id} className="flex flex-col gap-1.5 border-b border-ux2-line py-2 last:border-b-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ux2-ink">
              <span className="min-w-0 flex-1">{r.term.body}<span className="block text-xs text-ux2-muted">{[who(r), r.progress ? `${r.progress.paid} of ${r.progress.months} paid` : '', r.due ? `${r.term.termType === 'payment_plan' ? 'through' : 'by'} ${dayLabel(r.due)}` : ''].filter(Boolean).join(' · ')}</span></span>
              {r.done ? <Chip tone="sage">Done</Chip> : r.missed ? <Chip tone="red">Missed</Chip> : <Chip tone="ghost">Open</Chip>}
              {!r.done && canMark(r) && proving !== r.term.id && <Button size="sm" variant="ghost" onClick={() => { setProving(r.term.id); setFile(null); }}>Done</Button>}
            </div>
            {proving === r.term.id && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-ux2-muted">Proof, if there is any<input type="file" onChange={e => setFile(e.target.files?.[0] ?? null)} className="text-sm font-normal text-ux2-ink" /></label>
                <Button size="sm" onClick={() => { onDone(r.term.id, file); setProving(null); }}>Mark it done</Button>
                <Button size="sm" variant="ghost" onClick={() => setProving(null)}>Cancel</Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {canReopen && (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onReopen}>Reopen at trading terms</Button>
          <span className="text-sm text-ux2-muted">{reopenWhy}</span>
        </div>
      )}
      <Why>A missed promise never posts a fee or sends a notice on its own. The lead decides what happens next.</Why>
    </Card>
  );
}
