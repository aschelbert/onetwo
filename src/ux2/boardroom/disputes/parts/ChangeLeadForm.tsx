import { useState } from 'react';
import { Button, Field, INPUT, Why } from '../../../components';
import type { LeadMember } from '../leads';

/** Inline: hand the dispute to another neutral board member. Those who cannot lead are listed with the reason. */
export default function ChangeLeadForm({ eligible, notOffered, current, onSave, onCancel }: {
  eligible: LeadMember[]; notOffered: { member: LeadMember; reason: string }[]; current: string | null; onSave: (m: LeadMember) => void; onCancel: () => void;
}) {
  const [id, setId] = useState(eligible.some(m => m.id === current) ? current! : eligible[0]?.id ?? '');
  const pick = eligible.find(m => m.id === id);
  return (
    <form aria-label="Change the lead" onSubmit={e => { e.preventDefault(); if (pick) onSave(pick); }} className="flex flex-col gap-2 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3">
      {eligible.length === 0 ? <p className="m-0 text-sm text-ux2-ink">Nobody on the board is neutral. Look for an outside mediator.</p> : (
        <Field label="Neutral lead">
          <select value={id} onChange={e => setId(e.target.value)} className={INPUT}>
            {eligible.map(m => <option key={m.id} value={m.id}>{m.name}{m.title ? `, ${m.title}` : ''}</option>)}
          </select>
        </Field>
      )}
      {notOffered.map(n => <Why key={n.member.id}>{n.member.name}{n.member.title ? `, ${n.member.title}` : ''}: {n.reason}</Why>)}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={!pick || pick.id === current}>Save</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
