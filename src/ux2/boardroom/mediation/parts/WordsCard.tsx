import type { MediationParty, Submission } from '@/types/mediation';
import { Card, Chip, Inner, SectionLabel, Why } from '../../../components';
import { unitOf } from '../agreement';
import { partyFirstName } from '../stage';

/** What each owner wrote, side by side. The mediator only, and only once both are in. */
export default function WordsCard({ parties, submissions, onAsk, className }: {
  parties: MediationParty[]; submissions: Submission[]; onAsk?: (p: MediationParty) => void; className?: string;
}) {
  return (
    <Card tone="white" aria-label="In their words" className={className}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {parties.map(p => {
          const s = submissions.find(x => x.partyId === p.id);
          return (
            <Inner key={p.id} data-words={p.id} className="flex flex-col gap-2 text-sm text-ux2-ink">
              <SectionLabel>{unitOf(p)}, in their words · only you see this</SectionLabel>
              <p className="m-0 whitespace-pre-wrap">{s?.words.trim() ? `“${s.words.trim()}”` : 'They left this empty.'}</p>
              <p className="m-0 text-ux2-muted">A good outcome, to them:</p>
              <p className="m-0 whitespace-pre-wrap">{s?.goodOutcome.trim() || 'They left this empty.'}</p>
              <div className="flex flex-wrap items-center gap-2">
                {s?.keepWordsPrivate && <Chip tone="ghost">Asked to keep their words private</Chip>}
                {s?.enteredBy && <Chip tone="ghost">Entered by you</Chip>}
              </div>
              {onAsk && <button type="button" onClick={() => onAsk(p)} className="self-start text-sm font-semibold text-ux2-teal hover:underline">Ask {partyFirstName(p)} a private question</button>}
            </Inner>
          );
        })}
      </div>
      {onAsk && <Why>A question starts as a draft in the Outbox, addressed to that owner alone. The whole board can open the Outbox, so do not quote what either of them wrote.</Why>}
    </Card>
  );
}
