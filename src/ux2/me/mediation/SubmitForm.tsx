import { useState } from 'react';
import type { PartyView, SubmitRanking } from '@/types/mediation';
import { Button, INPUT, Why } from '../../components';
import { mediatorFirstName } from './ownerCopy';
import { fromRankings, moveDown, moveUp, OWN, toRankings } from './ranking';

const AREA = 'w-full rounded-[14px] border border-ux2-line-strong bg-white px-3.5 py-2.5 text-sm font-normal text-ux2-ink placeholder:text-ux2-dim';
const LABEL = 'text-xs font-semibold text-ux2-muted';

export interface OwnerAnswers { rankings: SubmitRanking[]; words: string; goodOutcome: string; keepWordsPrivate: boolean; ownIssue: string | null }

export function Badge({ n }: { n: number }) {
  return <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${n <= 2 ? 'bg-ux2-navy text-white' : 'bg-ux2-surface text-ux2-ink'}`}>{n}</span>;
}

/** An owner answers alone: the order, what happened, what a good outcome would be. Sent to the mediator only. */
export default function SubmitForm({ view, firstName, error, busy, onSend, onBack }: {
  view: PartyView; firstName: string; error?: string | null; busy?: boolean; onSend: (v: OwnerAnswers) => void; onBack: () => void;
}) {
  const shared = view.issues.filter(i => !i.own);
  const mine = view.issues.find(i => i.own);
  const key = (id: string) => (mine && id === mine.id ? OWN : id);
  const [ownLabel, setOwnLabel] = useState(mine?.label ?? '');
  const [adding, setAdding] = useState(!!mine);
  const [order, setOrder] = useState<string[]>(() => fromRankings([...shared.map(i => i.id), ...(mine ? [OWN] : [])], (view.submission?.rankings ?? []).map(r => ({ ...r, issueId: key(r.issueId) }))));
  const [words, setWords] = useState(view.submission?.words ?? '');
  const [goodOutcome, setGoodOutcome] = useState(view.submission?.goodOutcome ?? '');
  const [keep, setKeep] = useState(view.submission?.keepWordsPrivate ?? true);
  const [moved, setMoved] = useState('');
  const mediator = mediatorFirstName(view);

  const labelOf = (id: string) => (id === OWN ? ownLabel.trim() || 'Your own' : shared.find(i => i.id === id)?.label ?? '');
  const move = (id: string, up: boolean) => {
    const next = up ? moveUp(order, id) : moveDown(order, id);
    setOrder(next);
    setMoved(`${labelOf(id)}, now ${next.indexOf(id) + 1} of ${next.length}`);
  };
  const addOwn = () => { setAdding(true); setOrder(o => (o.includes(OWN) ? o : [...o, OWN])); };
  const dropOwn = () => { setAdding(false); setOwnLabel(''); setOrder(o => o.filter(x => x !== OWN)); };
  const hasOwn = adding && !!ownLabel.trim();
  const send = () => {
    const sent = hasOwn ? order : order.filter(x => x !== OWN);
    onSend({ rankings: toRankings(sent), words: words.trim(), goodOutcome: goodOutcome.trim(), keepWordsPrivate: keep, ownIssue: hasOwn ? ownLabel.trim() : null });
  };

  return (
    <form aria-label="Tell the mediator your side" onSubmit={e => { e.preventDefault(); if (words.trim() && !busy) send(); }} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-xl font-semibold text-ux2-ink">{firstName ? `${firstName}, tell` : 'Tell'} the mediator your side</h3>
        <p className="m-0 text-sm text-ux2-muted">Your neighbor gets the same three questions. Neither of you sees the other's answers. {mediator} reads both and decides.</p>
      </div>

      <div role="group" aria-label="Put these in order" className="flex flex-col gap-2">
        <span className={LABEL}>1. Put these in order. Top matters most.</span>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
          {order.map((id, i) => (
            <li key={id} data-issue={id} className="flex flex-col gap-2 rounded-[14px] border border-ux2-line bg-white px-3 py-2 text-sm text-ux2-ink md:flex-row md:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Badge n={i + 1} />
                <span className="min-w-0">
                  {labelOf(id)}
                  {id === OWN && <span className="block text-xs text-ux2-muted">Yours. Only the mediator sees this one.</span>}
                </span>
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="ghost" disabled={i === 0} aria-label={`Move ${labelOf(id)} up`} onClick={() => move(id, true)}>Move up</Button>
                <Button size="sm" variant="ghost" disabled={i === order.length - 1} aria-label={`Move ${labelOf(id)} down`} onClick={() => move(id, false)}>Move down</Button>
              </div>
            </li>
          ))}
        </ol>
        <p aria-live="polite" className="sr-only">{moved}</p>
        {adding ? (
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <input aria-label="One of your own" value={ownLabel} onChange={e => setOwnLabel(e.target.value)} placeholder="One of your own, in a few words" maxLength={160} className={`${INPUT} md:flex-1`} />
            <button type="button" onClick={dropOwn} className="self-start text-sm font-semibold text-ux2-teal hover:underline">Leave it out</button>
          </div>
        ) : <button type="button" onClick={addOwn} className="self-start text-sm font-semibold text-ux2-teal hover:underline">Add one of your own</button>}
      </div>

      <label className="flex flex-col gap-1">
        <span className={LABEL}>2. What happened, in your words?</span>
        <textarea rows={4} value={words} onChange={e => setWords(e.target.value)} className={AREA} />
      </label>
      <label className="flex flex-col gap-1">
        <span className={LABEL}>3. What would a good outcome look like?</span>
        <textarea rows={3} value={goodOutcome} onChange={e => setGoodOutcome(e.target.value)} className={AREA} />
      </label>

      <div className="flex flex-col gap-1">
        <label className="flex items-start gap-2 text-sm text-ux2-ink">
          <input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} className="mt-1" />
          <span>Keep my words private, even after the decision.</span>
        </label>
        <Why className="pl-6">The mediator may still use what they learn from them.</Why>
      </div>

      {error && <p role="alert" className="m-0 text-sm text-ux2-red-ink">That could not be sent. {/connection|online/i.test(error) ? 'Check the connection and try again.' : error}</p>}
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <Button type="submit" disabled={!words.trim() || busy} className="min-h-[44px] w-full md:w-auto">Send to the mediator only</Button>
        <button type="button" onClick={onBack} className="self-start text-sm font-semibold text-ux2-teal hover:underline md:self-center">Back</button>
      </div>
    </form>
  );
}
