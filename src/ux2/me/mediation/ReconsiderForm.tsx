import { useState } from 'react';
import type { PartyViewLine } from '@/types/mediation';
import { Button, Field } from '../../components';

const AREA = 'w-full rounded-[14px] border border-ux2-line-strong bg-white px-3.5 py-2.5 text-sm font-normal text-ux2-ink placeholder:text-ux2-dim';

/** Ask the mediator to look at one line again. One line, and a reason. */
export default function ReconsiderForm({ lines, busy, onSend, onCancel }: { lines: PartyViewLine[]; busy?: boolean; onSend: (lineId: string, reason: string) => void; onCancel: () => void }) {
  const [lineId, setLineId] = useState('');
  const [reason, setReason] = useState('');
  const ok = !!lineId && !!reason.trim();
  return (
    <form aria-label="Ask the mediator to look at one line again" onSubmit={e => { e.preventDefault(); if (ok && !busy) onSend(lineId, reason.trim()); }} className="flex flex-col gap-3 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3">
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 p-0 text-xs font-semibold text-ux2-muted">Which line?</legend>
        {lines.map(l => (
          <label key={l.id} className="flex items-start gap-2 text-sm text-ux2-ink">
            <input type="radio" name="reconsider-line" value={l.id} checked={lineId === l.id} onChange={() => setLineId(l.id)} className="mt-1" />
            <span>{l.body}</span>
          </label>
        ))}
      </fieldset>
      <Field label="Why should it change?"><textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} className={AREA} /></Field>
      <div className="flex flex-col gap-2 md:flex-row">
        <Button type="submit" disabled={!ok || busy} className="min-h-[44px] w-full md:w-auto">Send to the mediator</Button>
        <Button variant="ghost" onClick={onCancel} className="min-h-[44px] w-full md:w-auto">Cancel</Button>
      </div>
    </form>
  );
}
