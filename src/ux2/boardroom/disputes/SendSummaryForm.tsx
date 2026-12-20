import { useState } from 'react';
import type { DisputeParty } from '@/types/disputes';
import { Button, Field, Inner, INPUT, KV, SectionLabel, Why } from '../../components';
import { dayLabel } from '../../home/calendar';
import { addDays } from '../../runbook/model';
import { firstName } from './defaults';
import { buildSummary, checkSummary } from './summary';

const MAX = 5;

/**
 * Inline at the top of both sides: the few lines the owner will read, to
 * confirm the board heard them. When the owner cannot answer in the app, the
 * lead reads the lines out loud and records the answer.
 */
export default function SendSummaryForm({ owner, lead, today, inApp, onSend, onByHand, onCancel }: {
  owner: DisputeParty; lead: { name: string; title: string }; today: string;
  /** Whether the owner can read and answer this under My Unit. */
  inApp: boolean;
  onSend: (lines: string[]) => void; onByHand: (lines: string[], ok: boolean, correction: string) => void; onCancel: () => void;
}) {
  const first = firstName(owner.displayName);
  const leadFirst = firstName(lead.name);
  const [lines, setLines] = useState<string[]>(() => { const kept = (owner.summaryText ?? '').split('\n').filter(Boolean); return kept.length ? kept : buildSummary(owner).length ? buildSummary(owner) : ['']; });
  const [notQuite, setNotQuite] = useState(false);
  const [said, setSaid] = useState('');
  const notes = checkSummary(lines);
  const clean = lines.map(l => l.trim()).filter(Boolean);
  const blocked = clean.length === 0 || notes.some(Boolean);
  const setLine = (i: number, v: string) => setLines(list => list.map((x, j) => (j === i ? v : x)));

  return (
    <form aria-label="Write the summary" onSubmit={e => { e.preventDefault(); if (inApp && !blocked) onSend(clean); }} className="flex flex-col gap-4 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3">
      <div className="flex flex-col gap-2">
        <SectionLabel>What {first} will read</SectionLabel>
        {owner.correctionText && <p className="m-0 text-sm text-ux2-ink">In their words: “{owner.correctionText}”</p>}
        {lines.map((v, i) => (
          <div key={i} className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5">
              <input aria-label={`Summary line ${i + 1}`} value={v} onChange={e => setLine(i, e.target.value)} className={INPUT} />
              {lines.length > 1 && <button type="button" aria-label={`Remove summary line ${i + 1}`} onClick={() => setLines(list => list.filter((_, j) => j !== i))} className="shrink-0 text-xs font-semibold text-ux2-teal hover:underline">Remove</button>}
            </div>
            {notes[i] && <span className="text-xs text-ux2-red-ink">{notes[i]}</span>}
          </div>
        ))}
        {lines.length < MAX && <button type="button" onClick={() => setLines(list => [...list, ''])} className="self-start text-xs font-semibold text-ux2-teal hover:underline">Add a line</button>}
      </div>
      <Inner aria-label="Preview" role="group" className="flex flex-col gap-2 !bg-white">
        <p className="m-0 font-display text-xl font-semibold text-ux2-ink">{first}, did we get this right?</p>
        {clean.map((l, i) => <p key={i} className="m-0 rounded-[14px] bg-ux2-surface px-3.5 py-2.5 text-sm text-ux2-ink">{l}</p>)}
      </Inner>
      <div>
        <KV label="From">{leadFirst}{lead.title ? `, ${lead.title}` : ''}</KV>
        <KV label="Where">{inApp ? 'Under My Unit. The app does not email one unit, so let them know' : 'Read out loud by you'}</KV>
        <KV label="Answer by">{dayLabel(addDays(today, 2))}</KV>
      </div>
      {inApp ? (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={blocked}>Send to {first} to confirm</Button>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Button disabled={blocked} onClick={() => onByHand(clean, true, '')}>They said that's right</Button>
            <Button variant="ghost" disabled={blocked} aria-expanded={notQuite} onClick={() => setNotQuite(true)}>They said not quite</Button>
            <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          </div>
          {notQuite && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="What did they say?" className="min-w-[220px] flex-1"><input value={said} onChange={e => setSaid(e.target.value)} className={INPUT} /></Field>
              <Button size="sm" disabled={!said.trim() || blocked} onClick={() => onByHand(clean, false, said)}>Record it</Button>
            </div>
          )}
          <Why>Read the lines to them out loud, then record their answer.</Why>
        </div>
      )}
    </form>
  );
}
