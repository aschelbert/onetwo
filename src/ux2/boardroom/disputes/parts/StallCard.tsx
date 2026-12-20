import { Card, KV, SectionLabel, Why } from '../../../components';

/** The rungs after talking, in order. Static. */
export default function StallCard({ className }: { className?: string }) {
  return (
    <Card aria-label="If talks stall" className={className}>
      <SectionLabel>If talks stall</SectionLabel>
      <Why>After two tries at confirming, the next rung is offered, not another round.</Why>
      <div>
        <KV label="Outside community mediator">First</KV>
        <KV label="Hearing before the full board">Per bylaws</KV>
        <KV label="Counsel">Last</KV>
      </div>
    </Card>
  );
}
