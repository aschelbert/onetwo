import { useState } from 'react';
import type { PartyView } from '@/types/mediation';
import { Button, Field } from '../../components';
import { ownerTitle } from './ownerCopy';

const AREA = 'w-full rounded-[14px] border border-ux2-line-strong bg-white px-3.5 py-2.5 text-sm font-normal text-ux2-ink placeholder:text-ux2-dim';

/** A month on: is it holding? The answer goes to the mediator alone. */
export default function CheckinView({ view, busy, error, onAnswer, onBack }: { view: PartyView; busy?: boolean; error?: string | null; onAnswer: (holding: boolean, note: string) => void; onBack: () => void }) {
  const [notReally, setNotReally] = useState(false);
  const [note, setNote] = useState('');
  if (view.checkin?.answeredAt) {
    return (
      <div className="flex flex-col gap-3">
        <p role="status" className="m-0 text-sm text-ux2-ink">Thank you. Only the mediator sees this.</p>
        <button type="button" onClick={onBack} className="self-start text-sm font-semibold text-ux2-teal hover:underline">Back</button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-sm text-ux2-ink">It has been a month since the decision on {ownerTitle(view.dispute.title)}. Is it holding?</p>
      {error && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{error}</p>}
      {!notReally ? (
        <div className="flex flex-col gap-2 md:flex-row">
          <Button disabled={busy} onClick={() => onAnswer(true, '')} className="min-h-[44px] w-full md:w-auto">Yes, it is working</Button>
          <Button variant="ghost" onClick={() => setNotReally(true)} className="min-h-[44px] w-full md:w-auto">Not really</Button>
        </div>
      ) : (
        <form aria-label="What has not held" onSubmit={e => { e.preventDefault(); if (note.trim() && !busy) onAnswer(false, note.trim()); }} className="flex flex-col gap-2">
          <Field label="What has not held?"><textarea rows={3} value={note} onChange={e => setNote(e.target.value)} className={AREA} /></Field>
          <div className="flex flex-col gap-2 md:flex-row">
            <Button type="submit" disabled={!note.trim() || busy} className="min-h-[44px] w-full md:w-auto">Send to the mediator</Button>
            <Button variant="ghost" onClick={() => setNotReally(false)} className="min-h-[44px] w-full md:w-auto">Cancel</Button>
          </div>
        </form>
      )}
      <button type="button" onClick={onBack} className="self-start text-sm font-semibold text-ux2-teal hover:underline">Back</button>
    </div>
  );
}
