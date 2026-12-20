import { useState } from 'react';
import { Button, Card, INPUT, SectionLabel } from '../../../components';

/** The ground rules to propose before anyone talks. An editable list. */
export default function GroundRulesCard({ rules, onSave, className }: { rules: string[]; onSave: (rules: string[]) => void; className?: string }) {
  const [draft, setDraft] = useState<string[] | null>(null);
  return (
    <Card aria-label="Ground rules" className={className}>
      <SectionLabel>Ground rules to propose</SectionLabel>
      {draft ? (
        <form aria-label="Edit the ground rules" onSubmit={e => { e.preventDefault(); onSave(draft); setDraft(null); }} className="flex flex-col gap-1.5">
          {draft.map((r, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input aria-label={`Ground rule ${i + 1}`} value={r} onChange={e => setDraft(d => d!.map((x, j) => (j === i ? e.target.value : x)))} className={INPUT} />
              <button type="button" aria-label={`Remove ground rule ${i + 1}`} onClick={() => setDraft(d => d!.filter((_, j) => j !== i))} className="shrink-0 text-xs font-semibold text-ux2-teal hover:underline">Remove</button>
            </div>
          ))}
          <button type="button" onClick={() => setDraft(d => [...d!, ''])} className="self-start text-xs font-semibold text-ux2-teal hover:underline">Add a rule</button>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm">Save</Button>
            <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <>
          {rules.length === 0 ? <p className="m-0 text-sm text-ux2-muted">None yet.</p> : <ol className="m-0 list-decimal pl-5 text-sm text-ux2-ink">{rules.map(r => <li key={r}>{r}</li>)}</ol>}
          <button type="button" onClick={() => setDraft(rules.length ? [...rules] : [''])} className="self-start text-xs font-semibold text-ux2-teal hover:underline">Edit</button>
        </>
      )}
    </Card>
  );
}
