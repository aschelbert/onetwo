import { useState } from 'react';
import { TEMPERATURES, type DisputeParty, type Temperature } from '@/types/disputes';
import { Button, Field, INPUT, PillTabs } from '../../../components';
import { interestSuggestions, TEMPERATURE_LABEL } from '../defaults';

const MAX = 5;

/** Inline, inside one side's box: what they said, what matters underneath, how the talk went. */
export default function HearSideForm({ party, disputeType, level, onSave, onCancel }: {
  party: DisputeParty; disputeType: string; level: Temperature;
  onSave: (v: { positionText: string; interests: string[]; temperature: Temperature }) => void; onCancel: () => void;
}) {
  const board = party.side === 'board';
  const name = board ? 'the board' : party.displayName || 'the owner';
  const [position, setPosition] = useState(party.positionText);
  const [interests, setInterests] = useState<string[]>(party.interests.length ? party.interests.slice(0, MAX) : ['']);
  const [temp, setTemp] = useState<Temperature>(level);
  const setLine = (i: number, v: string) => setInterests(list => list.map((x, j) => (j === i ? v : x)));
  /** A suggestion fills the next empty line, adding one when every line is taken. */
  const suggest = (text: string) => setInterests(list => {
    if (list.includes(text)) return list;
    const empty = list.findIndex(x => !x.trim());
    if (empty >= 0) return list.map((x, j) => (j === empty ? text : x));
    return list.length < MAX ? [...list, text] : list;
  });
  const chips = interestSuggestions(disputeType, party.side).filter(s => !interests.includes(s));
  return (
    <form aria-label={`Write down ${name}'s side`} onSubmit={e => { e.preventDefault(); onSave({ positionText: position, interests, temperature: temp }); }} className="flex flex-col gap-3">
      <Field label={board ? "What is the board's position, in a sentence?" : 'What did they say, in their words?'}>
        <textarea value={position} onChange={e => setPosition(e.target.value)} rows={3} className="w-full rounded-[14px] border border-ux2-line-strong bg-white px-3.5 py-2 text-sm font-normal text-ux2-ink placeholder:text-ux2-dim" />
        {!board && <span className="font-normal">Write it the way they said it, not the way you would.</span>}
      </Field>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-ux2-muted">What matters underneath?</span>
        {interests.map((v, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <input aria-label={`What matters underneath, line ${i + 1}`} value={v} onChange={e => setLine(i, e.target.value)} className={INPUT} />
            {interests.length > 1 && <button type="button" aria-label={`Remove line ${i + 1}`} onClick={() => setInterests(list => list.filter((_, j) => j !== i))} className="shrink-0 text-xs font-semibold text-ux2-teal hover:underline">Remove</button>}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-1.5">
          {interests.length < MAX && <button type="button" onClick={() => setInterests(list => [...list, ''])} className="text-xs font-semibold text-ux2-teal hover:underline">Add a line</button>}
          {chips.map(s => <button key={s} type="button" onClick={() => suggest(s)} className="rounded-full border border-ux2-line-strong bg-white px-2.5 py-1 text-xs text-ux2-ink hover:bg-ux2-surface">{s}</button>)}
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs font-semibold text-ux2-muted">How did the talk go?</span>
        <PillTabs size="filter" surface="white" aria-label="How did the talk go?" value={temp} onChange={setTemp} tabs={TEMPERATURES.map(t => ({ id: t, label: TEMPERATURE_LABEL[t] }))} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={!position.trim()}>{board ? "Save the board's side" : `Save ${name}'s side`}</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
