import { useState } from 'react';
import { TEMPERATURES, type Temperature } from '@/types/disputes';
import { Button, INPUT } from '../../../components';
import { TEMPERATURE_LABEL } from '../defaults';
import Pills from './Pills';
import { cooledFrom, firstWords, type ShownPlay } from './talk';

/** Inline, after a talk: where it ended, anything to remember, and which plays helped. */
export default function AfterTalkForm({ current, shown, onSave, onDiscard }: {
  current: Temperature; shown: ShownPlay[]; onSave: (end: Temperature, note: string, checks: Record<string, boolean>) => void; onDiscard: () => void;
}) {
  const [end, setEnd] = useState<Temperature>(current);
  const [note, setNote] = useState('');
  /** Only what the person changed by hand; everything else follows the temperature. */
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const helped = (x: ShownPlay) => (x.playId in checks ? checks[x.playId] : cooledFrom(x.tempBefore, end));
  return (
    <form aria-label="Log the talk" onSubmit={e => { e.preventDefault(); onSave(end, note.trim(), checks); }} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-ux2-ink">How did it end?</span>
        <Pills label="How did it end?" options={TEMPERATURES.map(t => ({ id: t, label: TEMPERATURE_LABEL[t] }))} value={end} onChange={setEnd} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="talk-note" className="text-sm font-semibold text-ux2-ink">Anything to remember?</label>
        <textarea id="talk-note" value={note} onChange={e => setNote(e.target.value)} rows={3} className={INPUT} aria-describedby="talk-note-help" />
        <span id="talk-note-help" className="text-xs text-ux2-muted">For the board only.</span>
      </div>
      {shown.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-ux2-ink">What you tried</span>
          <ul className="m-0 flex list-none flex-col p-0">
            {shown.map(x => (
              <li key={x.playId} className="flex flex-wrap items-center justify-between gap-x-3 border-b border-ux2-line py-1 text-sm last:border-b-0">
                <span className="min-w-0 flex-1 text-ux2-ink">{firstWords(x.say)}</span>
                <label className="flex min-h-[44px] items-center gap-2 text-ux2-ink">
                  <input type="checkbox" checked={helped(x)} onChange={e => setChecks(c => ({ ...c, [x.playId]: e.target.checked }))} className="h-5 w-5" />
                  This helped
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit">Save and go back</Button>
        <button type="button" onClick={onDiscard} className="min-h-[44px] text-sm font-semibold text-ux2-teal underline">Discard</button>
      </div>
    </form>
  );
}
