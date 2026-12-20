import { useState } from 'react';
import { Button, Field, INPUT, Why } from '../../../components';
import { MOMENT_LABEL, type PickerMoment } from './moments';

/** Inline: a line this building's board would use, kept for next time. */
export default function AddPlayForm({ moment, onSave, onCancel }: { moment: PickerMoment; onSave: (v: { say: string; thenDo: string; avoid: string }) => void; onCancel: () => void }) {
  const [say, setSay] = useState('');
  const [thenDo, setThenDo] = useState('');
  const [avoid, setAvoid] = useState('');
  return (
    <form
      aria-label="Add what you would say"
      onSubmit={e => { e.preventDefault(); if (say.trim()) onSave({ say: say.trim(), thenDo: thenDo.trim(), avoid: avoid.trim() }); }}
      className="flex flex-col gap-2.5 rounded-[14px] border border-ux2-line bg-white px-3.5 py-3 text-ux2-ink"
    >
      <p className="m-0 text-sm text-ux2-muted">For: <span className="font-semibold text-ux2-ink">{MOMENT_LABEL[moment]}</span></p>
      <Field label="What would you say?"><textarea value={say} onChange={e => setSay(e.target.value)} rows={3} className={INPUT} /></Field>
      <Field label="Then do"><input value={thenDo} onChange={e => setThenDo(e.target.value)} className={INPUT} /></Field>
      <Field label="Leave out"><input value={avoid} onChange={e => setAvoid(e.target.value)} className={INPUT} /></Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!say.trim()}>Save for this building</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
      <Why>Only your building's board sees this.</Why>
    </form>
  );
}
