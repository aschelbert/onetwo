import { Card, SectionLabel, Why } from '../../../components';

/** What the owner is told, and what they are never shown. */
export default function OwnerSeesCard({ line, inApp, className }: { line: string; inApp?: boolean; className?: string }) {
  return (
    <Card tone="white" aria-label="What the owner sees" className={className}>
      <SectionLabel>What the owner sees</SectionLabel>
      <p className="m-0 text-sm text-ux2-ink">{line}</p>
      <Why>{inApp
        ? "Under My Unit: this line, the summary to confirm and the agreement. Nothing about this page, the temperature or the board's notes."
        : "Nothing about this page, the temperature or the board's notes. This owner does not see it in the app, so you tell them and record their answers here."}</Why>
    </Card>
  );
}
