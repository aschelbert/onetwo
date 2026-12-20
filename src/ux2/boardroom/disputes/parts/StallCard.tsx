import { Card, Chip, KV, SectionLabel, Why } from '../../../components';

/** The rungs after talking, in order. After two "not quite" answers the first rung is offered. */
export default function StallCard({ className, offer, drafted, onDraft }: { className?: string; offer?: boolean; drafted?: boolean; onDraft?: () => void }) {
  return (
    <Card aria-label="If talks stall" className={className}>
      <SectionLabel>If talks stall</SectionLabel>
      <Why>After two tries at confirming, the next rung is offered, not another round.</Why>
      <div>
        <KV label="Outside community mediator">
          {offer ? (
            <span className="flex flex-wrap items-center justify-end gap-2">
              <Chip tone="amber">Offer this</Chip>
              {drafted ? <span className="text-xs text-ux2-muted">Draft is in the Outbox</span> : <button type="button" onClick={onDraft} className="text-xs font-semibold text-ux2-teal hover:underline">Draft the offer</button>}
            </span>
          ) : 'First'}
        </KV>
        <KV label="Hearing before the full board">Per bylaws</KV>
        <KV label="Counsel">Last</KV>
      </div>
    </Card>
  );
}
