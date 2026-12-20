/**
 * A straw poll: a read of the room, not a vote. It is recorded on the item's
 * floor record only and never touches the item's own vote.
 */
import { useState } from 'react';
import { Button, Field, Inner, INPUT } from '../../components';
import type { StrawPoll } from './types';

const count = (v: string) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };

export default function StrawPollForm({ question, onRecord, onCancel }: { question: string; onRecord: (poll: StrawPoll) => void; onCancel: () => void }) {
  const [q, setQ] = useState(question);
  const [f, setF] = useState({ for: '', against: '', unsure: '' });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(v => ({ ...v, [k]: e.target.value }));
  const total = count(f.for) + count(f.against) + count(f.unsure);
  return (
    <Inner>
      <form aria-label="Straw poll" onSubmit={e => { e.preventDefault(); if (!total) return; onRecord({ question: q.trim(), for: count(f.for), against: count(f.against), unsure: count(f.unsure), takenAt: new Date().toISOString() }); }} className="flex flex-col gap-2.5">
        <Field label="Ask the room"><input value={q} onChange={e => setQ(e.target.value)} className={INPUT} /></Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="For"><input type="number" min={0} inputMode="numeric" value={f.for} onChange={set('for')} className={`${INPUT} text-center`} /></Field>
          <Field label="Against"><input type="number" min={0} inputMode="numeric" value={f.against} onChange={set('against')} className={`${INPUT} text-center`} /></Field>
          <Field label="Not sure"><input type="number" min={0} inputMode="numeric" value={f.unsure} onChange={set('unsure')} className={`${INPUT} text-center`} /></Field>
        </div>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!total}>Record the straw poll</Button><Button variant="ghost" onClick={onCancel}>Cancel</Button></div>
      </form>
    </Inner>
  );
}
