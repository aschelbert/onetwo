import { useState } from 'react';
import { Button, Field, INPUT, Why } from '../../components';
import { dayLabel } from '../../home/calendar';
import AgreementLines from '../../boardroom/disputes/parts/AgreementLines';
import type { OwnerConcern } from './ownerView';

/** What we agreed, to read and sign. A typed name, recorded with the time, against these exact lines. */
export default function OwnerAgreement({ concern, onSign, onClose }: { concern: OwnerConcern; onSign: (typedName: string) => Promise<{ ok: boolean; error?: string }>; onClose: () => void }) {
  const a = concern.agreement;
  const [name, setName] = useState('');
  const [note, setNote] = useState<string | null>(null);
  if (!a) return <p className="m-0 text-sm text-ux2-muted">There is nothing to sign right now.</p>;
  const sign = async () => {
    const r = await onSign(name.trim());
    setNote(r.ok ? null : r.error === 'changed' ? 'The board changed what is written here. Read it again before you sign.' : 'That could not be saved. Try again.');
  };
  return (
    <div className="flex flex-col gap-3">
      <h3 className="m-0 font-display text-xl font-semibold text-ux2-ink">{concern.firstName ? `${concern.firstName}, here` : 'Here'} is what we agreed</h3>
      <AgreementLines body={a.body} />
      {a.mySignature ? (
        <p role="status" className="m-0 text-sm text-ux2-ink">Signed {dayLabel(a.mySignature.signedAt.slice(0, 10))}.</p>
      ) : (
        <form aria-label="Sign what we agreed" onSubmit={e => { e.preventDefault(); if (name.trim()) void sign(); }} className="flex flex-col gap-3">
          <Field label="Type your full name to sign"><input value={name} onChange={e => setName(e.target.value)} autoComplete="name" className={INPUT} /></Field>
          <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!name.trim()}>I agree to this</Button><Button variant="ghost" onClick={onClose}>Later</Button></div>
        </form>
      )}
      {note && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{note}</p>}
      {a.status === 'sent' && <Why>{Math.min(a.boardSigned, a.boardRequired)} of {a.boardRequired} board members have signed. You will get a copy when everyone has.</Why>}
      {a.mySignature && <div><Button size="sm" variant="ghost" onClick={onClose}>Close</Button></div>}
    </div>
  );
}
