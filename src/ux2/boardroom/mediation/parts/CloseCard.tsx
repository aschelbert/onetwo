import type { DecisionLine, MediationParty } from '@/types/mediation';
import { Button, Card, SectionLabel, Why } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import { asksOf } from '../agreement';
import { partyFirstName } from '../stage';

/** Both accepted: the record, the final terms, and what closing does. */
export default function CloseCard({ parties, lines, record, busy, error, onClose, className }: {
  parties: MediationParty[]; lines: DecisionLine[]; record: string[]; busy?: boolean; error?: string | null; onClose: () => void; className?: string;
}) {
  const [a, b] = parties;
  return (
    <Card tone="white" aria-label="Close the mediation" className={`border-ux2-navy ${className ?? ''}`}>
      <SectionLabel>Both accepted</SectionLabel>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm text-ux2-muted">{record.map(r => <li key={r}>{r}</li>)}</ul>
      <SectionLabel>Final terms</SectionLabel>
      <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-5 text-sm text-ux2-ink">
        {lines.map(l => <li key={l.id}>{l.body} <span className="text-xs text-ux2-muted">({asksOf(l, parties)}{l.dueOn ? `, by ${dayLabel(l.dueOn)}` : ''})</span></li>)}
      </ol>
      <SectionLabel>When you close</SectionLabel>
      <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm text-ux2-ink">
        <li>The agreement is filed where {a ? partyFirstName(a) : 'one owner'}, {b ? partyFirstName(b) : 'the other'} and you can read it.</li>
        <li>The rest of the board sees "Resolved by mediation" and nothing else.</li>
        <li>Each is asked privately in 30 days if it is holding.</li>
        <li>Nothing goes on either unit's record.</li>
      </ul>
      {error && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{error}</p>}
      <Button disabled={busy} onClick={onClose}>Close the mediation and file the agreement</Button>
      <Why>If either says it is not holding, it comes back to you with this record. Sealed submissions stay sealed.</Why>
    </Card>
  );
}
