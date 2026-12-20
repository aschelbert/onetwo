import { useState } from 'react';
import type { AgreementLine } from '@/types/disputes';
import { Button, Field, INPUT } from '../../components';
import AgreementLines from './parts/AgreementLines';

/** Inline in the agreement: read the lines, type a full name. An acknowledgment made in the app. */
export default function SignForm({ body, as, error, onSign, onCancel }: { body: AgreementLine[]; as: string; error?: string | null; onSign: (typedName: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('');
  return (
    <form aria-label="Read and sign" onSubmit={e => { e.preventDefault(); if (name.trim()) onSign(name); }} className="flex flex-col gap-3 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3">
      <AgreementLines body={body} />
      <Field label="Type your full name to sign"><input value={name} onChange={e => setName(e.target.value)} autoComplete="name" className={INPUT} /></Field>
      {error && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!name.trim()}>Sign as {as}</Button>
        <Button variant="ghost" onClick={onCancel}>Not now</Button>
      </div>
    </form>
  );
}
