import { useState, type ReactNode } from 'react';
import type { DisputeTerm } from '@/types/disputes';
import { Button, Card, INPUT, RowMenu, SectionLabel, Why } from '../../../components';
import type { TermSuggestion } from '../defaults';

type Kind = 'fixed' | 'flexible';
/** Cutting the amount for one unit is a vote, not a trade. */
export const REDUCES_AMOUNT = /\b(half|split|reduce|knock off|waive half)\b/i;
const VOTE_NOTE = 'Reducing the amount for one unit needs a board vote, not a trade.';

function Panel({ kind, label, terms, onSave, onRemove }: { kind: Kind; label: string; terms: DisputeTerm[]; onSave: (t: { id?: string; kind: Kind; body: string }) => void; onRemove: (id: string) => void }) {
  const dark = kind === 'fixed';
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const warn = (text: string) => kind === 'flexible' && REDUCES_AMOUNT.test(text);
  const add = () => { if (!draft.trim()) return; onSave({ kind, body: draft }); setDraft(''); };
  return (
    <Card tone={dark ? 'navy' : 'white'} aria-label={label} className="gap-2">
      <SectionLabel className={dark ? 'text-white/75' : undefined}>{label}</SectionLabel>
      {terms.length === 0 && <p className={`m-0 text-sm ${dark ? 'text-white/75' : 'text-ux2-muted'}`}>Nothing here yet.</p>}
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {terms.map(t => (
          <li key={t.id} className="flex flex-col gap-1">
            {editing?.id === t.id ? (
              <form aria-label="Edit the term" onSubmit={e => { e.preventDefault(); if (!editing.body.trim()) return; onSave({ id: t.id, kind, body: editing.body }); setEditing(null); }} className="flex flex-wrap items-center gap-1.5">
                <input aria-label="Term" value={editing.body} onChange={e => setEditing({ id: t.id, body: e.target.value })} className={`${INPUT} min-w-[160px] flex-1`} />
                <Button type="submit" size="sm" variant="ghost">Save</Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
              </form>
            ) : removing === t.id ? (
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="min-w-0 flex-1">Remove “{t.body}”?</span>
                <Button size="sm" variant="danger" onClick={() => { onRemove(t.id); setRemoving(null); }}>Remove</Button>
                <Button size="sm" variant="ghost" onClick={() => setRemoving(null)}>Keep it</Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0">{t.body}</span>
                <RowMenu label={`Options for ${t.body}`} items={[{ label: 'Edit', onSelect: () => setEditing({ id: t.id, body: t.body }) }, { label: 'Remove', danger: true, onSelect: () => setRemoving(t.id) }]} />
              </div>
            )}
            {warn(editing?.id === t.id ? editing.body : t.body) && <span className="text-xs text-ux2-red-ink">{VOTE_NOTE}</span>}
          </li>
        ))}
      </ul>
      <form aria-label={`Add to ${label}`} onSubmit={e => { e.preventDefault(); add(); }} className="flex flex-wrap items-center gap-1.5">
        <input aria-label={`Add to ${label}`} value={draft} onChange={e => setDraft(e.target.value)} placeholder="Add a line" className={`${INPUT} min-w-[160px] flex-1`} />
        <Button type="submit" size="sm" variant="ghost" disabled={!draft.trim()}>Add</Button>
      </form>
      {warn(draft) && <span className="text-xs text-ux2-red-ink">{VOTE_NOTE}</span>}
    </Card>
  );
}

/** What the board cannot trade, and where there is room to move. */
export default function TermsCard({ terms, suggestions, onSave, onRemove, onKeep, className, top }: {
  /** The trade form, when it is open. */
  top?: ReactNode;
  terms: DisputeTerm[]; suggestions: TermSuggestion[]; onSave: (t: { id?: string; kind: Kind; body: string }) => void; onRemove: (id: string) => void;
  onKeep: (s: TermSuggestion[]) => void; className?: string;
}) {
  const mine = terms.filter(t => t.kind !== 'agreed');
  const [dismissed, setDismissed] = useState(false);
  const offer = mine.length === 0 && !dismissed && suggestions.length > 0;
  return (
    <Card aria-label="Terms" className={className}>
      <SectionLabel>Hold the line, trade on terms</SectionLabel>
      <Why>No meeting in the middle. Halving an amount for one unit breaks equal treatment. The agreement comes from the right-hand list.</Why>
      {top}
      {offer ? (
        <>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {(['fixed', 'flexible'] as Kind[]).map(kind => (
              <Card key={kind} tone={kind === 'fixed' ? 'navy' : 'white'} aria-label={kind === 'fixed' ? 'Not up for trade' : 'Room to move'} className="gap-2">
                <SectionLabel className={kind === 'fixed' ? 'text-white/75' : undefined}>{kind === 'fixed' ? 'Not up for trade' : 'Room to move'}</SectionLabel>
                <ul className="m-0 list-disc pl-5 text-sm">{suggestions.filter(s => s.kind === kind).map(s => <li key={s.body}>{s.body}</li>)}</ul>
              </Card>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => onKeep(suggestions)}>Keep these</Button>
            <button type="button" onClick={() => setDismissed(true)} className="text-xs font-semibold text-ux2-teal hover:underline">Start from blank</button>
            <span className="text-xs text-ux2-muted">Suggested for this kind of dispute. Nothing is saved until you keep them.</span>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          <Panel kind="fixed" label="Not up for trade" terms={mine.filter(t => t.kind === 'fixed')} onSave={onSave} onRemove={onRemove} />
          <Panel kind="flexible" label="Room to move" terms={mine.filter(t => t.kind === 'flexible')} onSave={onSave} onRemove={onRemove} />
        </div>
      )}
    </Card>
  );
}
