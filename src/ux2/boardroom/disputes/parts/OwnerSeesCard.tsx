import { Card, SectionLabel, Why } from '../../../components';

/** What the owner is told, and what they are never shown. */
export default function OwnerSeesCard({ line, className }: { line: string; className?: string }) {
  return (
    <Card tone="white" aria-label="What the owner sees" className={className}>
      <SectionLabel>What the owner sees</SectionLabel>
      <p className="m-0 text-sm text-ux2-ink">{line}</p>
      <Why>Nothing about this page, the temperature or the board's notes. Owner screens arrive in a later release, so today the owner sees their action as On hold.</Why>
    </Card>
  );
}
