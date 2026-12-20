import { Button, Card } from '../../../components';

/** Safety, not negotiation: end the conversation. The person decides who to call. */
export default function SafetyCard({ text, onEnd, onBack }: { text: string; onEnd: () => void; onBack: () => void }) {
  return (
    <Card tone="outline" role="alert" aria-label="Safety">
      <p className="m-0 font-display text-xl font-semibold text-ux2-ink">End the conversation now.</p>
      <p className="m-0 text-sm text-ux2-ink">{text}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="danger" onClick={onEnd}>End the talk and note it</Button>
        <button type="button" onClick={onBack} className="min-h-[44px] text-sm font-semibold text-ux2-teal underline">Back</button>
      </div>
    </Card>
  );
}
