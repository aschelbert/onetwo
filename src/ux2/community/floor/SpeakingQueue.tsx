/**
 * The speaking queue for a slowed item. Everyone who wants to speak gets one
 * turn before anyone gets a second. Nothing is cut off automatically: when a
 * turn runs out the screen says so and the chair moves on.
 */
import { useState } from 'react';
import { Button, Card, Chip, SectionLabel, Why, INPUT } from '../../components';
import type { MeetingCtx } from '../meeting/useMeeting';
import { addSpeaker, addTime, currentSpeaker, endTurn, removeSpeaker, secondsLeft, speakingOrder, startTurn, type SpeakerPerson } from './queue';
import { clockLeft } from './hooks';
import type { ItemFloor } from './types';

const TEXT_BUTTON = 'min-h-[44px] text-[13px] font-semibold text-ux2-teal hover:underline disabled:opacity-55';
const ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
const OTHER = '__other__';

export default function SpeakingQueue({ ctx, itemId, floor, now }: { ctx: MeetingCtx; itemId: string; floor: ItemFloor; now: number }) {
  const [pick, setPick] = useState('');
  const [other, setOther] = useState('');
  const setQueue = (fn: (f: ItemFloor) => Partial<ItemFloor>) => ctx.setFloor(itemId, cur => (cur ? fn(cur) : {}));

  const people: { key: string; label: string; person: SpeakerPerson }[] = [
    ...ctx.present.filter(a => a.owner).map(a => ({ key: `o:${a.unit}`, label: `${a.owner}, Unit ${a.unit}`, person: { name: a.owner, unit: a.unit, kind: 'owner' as const } })),
    ...ctx.boardNames.map(n => ({ key: `b:${n}`, label: `${n}, board`, person: { name: n, kind: 'board' as const } })),
  ];
  const chosen = pick === OTHER ? (other.trim() ? { name: other.trim(), kind: 'owner' as const } : null) : people.find(p => p.key === pick)?.person ?? null;
  const add = () => {
    if (!chosen) return;
    setQueue(f => ({ queue: addSpeaker(f.queue, chosen) }));
    setPick(''); setOther('');
  };

  const speaking = currentSpeaker(floor.queue);
  const waiting = speakingOrder(floor.queue);
  const next = waiting[0];
  const left = speaking ? secondsLeft(speaking, floor.speakerSeconds, now) : 0;
  const spoken = floor.queue.filter(s => s.status === 'done').length;

  return (
    <Card aria-label="Speaking queue" className="gap-2.5 self-start">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel>Speaking queue</SectionLabel>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-ux2-muted">
          Each turn
          <select aria-label="Turn length" value={floor.speakerSeconds} onChange={e => setQueue(() => ({ speakerSeconds: Number(e.target.value) }))} className="h-9 rounded-full border border-ux2-line-strong bg-white px-2.5 text-xs font-normal text-ux2-ink">
            <option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={180}>3 minutes</option>
          </select>
        </label>
      </div>

      <form aria-label="Add a speaker" onSubmit={e => { e.preventDefault(); add(); }} className="flex flex-col gap-2 rounded-[12px] bg-white p-2.5">
        <select aria-label="Who wants to speak" value={pick} onChange={e => setPick(e.target.value)} className={INPUT}>
          <option value="">Who wants to speak…</option>
          {people.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
          <option value={OTHER}>Someone else</option>
        </select>
        {pick === OTHER && <input aria-label="Their name" placeholder="Their name" value={other} onChange={e => setOther(e.target.value)} className={INPUT} />}
        <Button type="submit" size="sm" disabled={!chosen} className="self-start">Add</Button>
      </form>

      <ol aria-label="Who speaks, in order" className="m-0 flex list-none flex-col gap-1.5 p-0">
        {speaking && (
          <li className="flex flex-col gap-1.5 rounded-[12px] border border-ux2-navy bg-white px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-ux2-ink">{speaking.name}{speaking.unit ? <span className="font-normal text-ux2-muted"> · Unit {speaking.unit}</span> : null}</span>
              <Chip tone="navy">Now</Chip>
            </div>
            {left === 0 && <p className="m-0 text-[13px] font-semibold text-ux2-red-ink">Time. Thank them and move to {next ? next.name : 'the question'}.</p>}
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={() => setQueue(f => ({ queue: endTurn(f.queue) }))}>Done</Button>
              <button type="button" className={TEXT_BUTTON} onClick={() => setQueue(f => ({ queue: addTime(f.queue, 30, Date.now(), f.speakerSeconds) }))}>30 more seconds</button>
              <span className={`ml-auto text-sm font-semibold ${left === 0 ? 'text-ux2-red-ink' : 'text-ux2-ink'}`} aria-hidden="true">{clockLeft(left)}</span>
            </div>
          </li>
        )}
        {waiting.map((s, i) => {
          const position = i + 1 + (speaking ? 1 : 0);
          return (
            <li key={s.id} className="flex flex-col gap-1 rounded-[12px] bg-white px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-ux2-ink"><span className="font-semibold">{s.name}</span>{s.unit ? <span className="text-ux2-muted"> · Unit {s.unit}</span> : null}</span>
                <span className="flex flex-wrap items-center gap-x-2">
                  {s.held ? <Chip tone="ghost">After the others</Chip> : <Chip tone={i === 0 ? 'cyan' : 'ghost'}>{i === 0 ? 'Next' : ORDINAL[position] ?? `${position}th`}</Chip>}
                  <button type="button" aria-label={`Remove ${s.name} from the queue`} className="min-h-[44px] px-1 text-[13px] font-semibold text-ux2-muted hover:text-ux2-ink hover:underline" onClick={() => setQueue(f => ({ queue: removeSpeaker(f.queue, s.id) }))}>Remove</button>
                </span>
              </div>
              {s.held && <p className="m-0 text-xs text-ux2-muted">Asked to speak again. Held until everyone has had a first turn.</p>}
            </li>
          );
        })}
        {!speaking && !waiting.length && <li className="rounded-[12px] bg-white px-3 py-2 text-[13px] text-ux2-muted">{spoken ? 'Everyone in the queue has spoken.' : 'Nobody in the queue yet. Add whoever wants to speak.'}</li>}
      </ol>

      {!speaking && next && <Button size="sm" variant="ghost" className="self-start" onClick={() => setQueue(f => ({ queue: startTurn(f.queue, next.id, new Date().toISOString()) }))}>Start {next.name}</Button>}
      <Why>{spoken ? `${spoken} ${spoken === 1 ? 'turn' : 'turns'} taken. ` : ''}Everyone speaks once before anyone speaks twice.</Why>
    </Card>
  );
}
