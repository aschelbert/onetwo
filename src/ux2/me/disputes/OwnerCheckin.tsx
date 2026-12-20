import { useState } from 'react';
import { Button, Field, INPUT } from '../../components';
import type { OwnerConcern } from './ownerView';

/** A month on: is what we agreed holding? */
export default function OwnerCheckin({ concern, onAnswer, onClose }: { concern: OwnerConcern; onAnswer: (holding: boolean, note: string) => Promise<boolean>; onClose: () => void }) {
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const answer = async (holding: boolean) => { setFailed(false); if (await onAnswer(holding, note.trim())) setDone(true); else setFailed(true); };
  if (done || concern.checkin?.mine) {
    return <div className="flex flex-col gap-2"><p role="status" className="m-0 text-sm text-ux2-ink">Thank you. The board will read your answer.</p><div><Button size="sm" variant="ghost" onClick={onClose}>Close</Button></div></div>;
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-sm text-ux2-ink">{concern.checkin?.question ?? `It has been a month since we agreed on ${concern.what}. Is it holding?`}</p>
      <Field label="Anything to add?"><input value={note} onChange={e => setNote(e.target.value)} className={INPUT} /></Field>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { void answer(true); }}>Yes, it is working</Button>
        <Button variant="ghost" onClick={() => { void answer(false); }}>Not really</Button>
      </div>
      {failed && <p role="alert" className="m-0 text-sm text-ux2-red-ink">That could not be sent. Try again.</p>}
    </div>
  );
}
