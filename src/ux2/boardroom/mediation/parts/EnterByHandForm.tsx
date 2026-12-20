import { useState } from 'react';
import type { MediationIssue, MediationParty, Ranking, Submission } from '@/types/mediation';
import { Button, Field, INPUT, Why } from '../../../components';
import { partyFirstName } from '../stage';

const AREA = 'w-full rounded-[14px] border border-ux2-line-strong bg-white px-3.5 py-2.5 text-sm font-normal text-ux2-ink placeholder:text-ux2-dim';

export interface HandEntry { rankings: Ranking[]; words: string; goodOutcome: string; keepWordsPrivate: boolean }

/** Each rank used once, 1 to n. */
export function ranksComplete(ranks: Record<string, number>, issues: Pick<MediationIssue, 'id'>[]): boolean {
  const used = issues.map(i => ranks[i.id]).filter(n => n >= 1 && n <= issues.length);
  return used.length === issues.length && new Set(used).size === issues.length;
}

/**
 * The mediator enters one owner's answers for them: asked in person, away
 * from the other owner. Inline, under the Next card.
 */
export default function EnterByHandForm({ party, issues, existing, error, onSave, onCancel }: {
  party: MediationParty; issues: MediationIssue[]; existing?: Submission; error?: string | null; onSave: (v: HandEntry) => void; onCancel: () => void;
}) {
  const name = partyFirstName(party);
  const [ranks, setRanks] = useState<Record<string, number>>(() => Object.fromEntries((existing?.rankings ?? []).map(r => [r.issueId, r.rank])));
  const [words, setWords] = useState(existing?.words ?? '');
  const [goodOutcome, setGoodOutcome] = useState(existing?.goodOutcome ?? '');
  const [keepWordsPrivate, setKeep] = useState(existing?.keepWordsPrivate ?? true);
  const ok = ranksComplete(ranks, issues);

  return (
    <form
      aria-label={`Enter ${name}'s answers for them`}
      onSubmit={e => { e.preventDefault(); if (ok) onSave({ rankings: issues.map(i => ({ issueId: i.id, rank: ranks[i.id] })), words: words.trim(), goodOutcome: goodOutcome.trim(), keepWordsPrivate }); }}
      className="flex flex-col gap-3 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3 text-ux2-ink"
    >
      <Why>Ask them the questions yourself, away from the other owner, and enter what they say.</Why>
      <div role="group" aria-label="Put these in order" className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-ux2-muted">Put these in order. 1 matters most. Use each number once.</span>
        {issues.map(i => (
          <label key={i.id} className="flex items-center gap-3 text-sm">
            <select aria-label={`Rank for ${i.label}`} value={ranks[i.id] ?? ''} onChange={e => setRanks(r => ({ ...r, [i.id]: Number(e.target.value) }))} className={`${INPUT} w-[84px] shrink-0`}>
              <option value="">Rank</option>
              {issues.map((_, n) => <option key={n} value={n + 1}>{n + 1}</option>)}
            </select>
            <span className="min-w-0">{i.label}{i.addedByPartyId ? ' (their own)' : ''}</span>
          </label>
        ))}
      </div>
      <Field label="What happened, in their words?"><textarea rows={4} value={words} onChange={e => setWords(e.target.value)} className={AREA} /></Field>
      <Field label="What would a good outcome look like, to them?"><textarea rows={3} value={goodOutcome} onChange={e => setGoodOutcome(e.target.value)} className={AREA} /></Field>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={keepWordsPrivate} onChange={e => setKeep(e.target.checked)} className="mt-1" />
        <span>Keep {name}'s words private, even after the decision.</span>
      </label>
      {error && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{error}</p>}
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <Button type="submit" disabled={!ok}>Save {name}'s answers</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        {!ok && <span className="text-xs text-ux2-muted">Give every issue its own number first.</span>}
      </div>
    </form>
  );
}
