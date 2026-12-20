import type { PartyView } from '@/types/mediation';
import { Inner, KV, SectionLabel, Why } from '../../components';
import { dayLabel } from '../../home/calendar';
import { Badge } from './SubmitForm';

const day = (iso?: string | null) => (iso ? dayLabel(iso.slice(0, 10)) : '');

/** After an owner has answered: their own order, and where things stand. Nothing of the neighbor's but whether they have answered. */
export default function Waiting({ view, firstName, onChange, onBack }: { view: PartyView; firstName: string; onChange?: () => void; onBack: () => void }) {
  const order = (view.submission?.rankings ?? []).slice().sort((a, b) => a.rank - b.rank);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-xl font-semibold text-ux2-ink">Your side is in{firstName ? `, ${firstName}` : ''}</h3>
        <p className="m-0 text-sm text-ux2-muted">Only the mediator can read what you wrote. Your neighbor cannot see it, and you cannot see theirs.</p>
      </div>
      <Inner className="flex flex-col gap-2">
        <SectionLabel>What matters most to you</SectionLabel>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm text-ux2-ink">
          {order.map(r => <li key={r.issueId} className="flex items-center gap-3"><Badge n={r.rank} /><span>{view.issues.find(i => i.id === r.issueId)?.label ?? ''}</span></li>)}
        </ol>
      </Inner>
      <Inner>
        <SectionLabel>Where this stands</SectionLabel>
        <KV label="You answered">{day(view.submission?.submittedAt) || 'Yes'}</KV>
        <KV label="Your neighbor"><span data-neighbor>{view.otherSubmitted ? `Answered ${day(view.otherSubmittedAt)}`.trim() : 'Not yet'}</span></KV>
        <KV label="The decision">{view.dispute.decideBy ? `Expected by ${day(view.dispute.decideBy)}` : 'After you have both answered'}</KV>
      </Inner>
      <Why>You and your neighbor will get the decision at the same moment. You can accept it, or ask the mediator to look at one line again.</Why>
      <div className="flex flex-wrap gap-4">
        {onChange && <button type="button" onClick={onChange} className="text-sm font-semibold text-ux2-teal hover:underline">Change my answers</button>}
        <button type="button" onClick={onBack} className="text-sm font-semibold text-ux2-teal hover:underline">Back</button>
      </div>
    </div>
  );
}
