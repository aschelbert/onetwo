import { useState } from 'react';
import type { CheckinAnswer } from '@/types/disputes';
import { Button, Card, Chip, Field, INPUT, SectionLabel } from '../../components';
import { dayLabel } from '../../home/calendar';

/** A month on, in the closed dispute view: is it holding? The owner is asked the same under My Unit. */
export default function CheckinForm({ what, ownerFirst, mine, theirs, onAnswer, className }: {
  what: string; ownerFirst: string; mine?: CheckinAnswer; theirs?: CheckinAnswer; onAnswer: (holding: boolean, note: string) => void; className?: string;
}) {
  const [note, setNote] = useState('');
  const said = (a: CheckinAnswer) => `${a.holding ? 'Yes, it is working' : 'Not really'}${a.note ? `: “${a.note}”` : ''} · ${dayLabel(a.at.slice(0, 10))}`;
  return (
    <Card tone="white" aria-label="Check-in" className={className}>
      <SectionLabel>A month on</SectionLabel>
      <p className="m-0 text-sm text-ux2-ink">It has been a month since we agreed on {what}. Is it holding?</p>
      {mine ? <p className="m-0 text-sm text-ux2-ink"><b className="font-semibold">You said:</b> {said(mine)}</p> : (
        <>
          <Field label="Anything to add?"><input value={note} onChange={e => setNote(e.target.value)} className={INPUT} /></Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => onAnswer(true, note)}>Yes, it is working</Button>
            <Button size="sm" variant="ghost" onClick={() => onAnswer(false, note)}>Not really</Button>
          </div>
        </>
      )}
      <div className="flex flex-wrap items-center gap-2 text-sm text-ux2-ink">
        <b className="font-semibold">{ownerFirst}:</b>
        {theirs ? <span>{said(theirs)}</span> : <Chip tone="ghost">No answer yet</Chip>}
      </div>
    </Card>
  );
}
