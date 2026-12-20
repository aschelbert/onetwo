import type { GapRow, MediationIssue, MediationParty } from '@/types/mediation';
import { Card, Chip, SectionLabel, Table, Td, Th, Why } from '../../../components';
import { unitOf } from '../agreement';

function Rank({ n, unit }: { n: number; unit: string }) {
  return <span aria-label={`${unit} ranked this ${n}`} className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-semibold ${n <= 2 ? 'bg-ux2-navy text-white' : 'bg-ux2-surface text-ux2-ink'}`}>{n}</span>;
}

function Reading({ g, a, b }: { g: GapRow; a: MediationParty; b: MediationParty }) {
  if (g.kind === 'easy_trade') return <span className="flex flex-wrap items-center gap-2"><Chip tone="sage">Easy trade</Chip><span>{unitOf(g.giver === 'a' ? a : b)} can give this</span></span>;
  if (g.kind === 'needs_call') return <Chip tone="amber">Needs your call</Chip>;
  return <span className="text-ux2-muted">{g.kind === 'low_for_both' ? 'Low for both' : 'Close'}</span>;
}

/** Both rankings side by side, and what the distance between them says. The mediator only, and only once both are in. */
export default function GapsCard({ gaps, a, b, added, className }: { gaps: GapRow[]; a: MediationParty; b: MediationParty; added: MediationIssue[]; className?: string }) {
  const ua = unitOf(a);
  const ub = unitOf(b);
  return (
    <Card tone="white" aria-label="What matters most, to each of them" className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel>What matters most, to each of them</SectionLabel>
        <Chip tone="ghost">Sealed from each other</Chip>
      </div>
      <Why>Each ranked the same list alone. 1 matters most. Where the numbers are far apart, there is a trade that costs one little and gives the other a lot.</Why>
      <div className="hidden md:block">
        <Table>
          <thead><tr><Th>Issue</Th><Th>{ua}</Th><Th>{ub}</Th><Th>What the gap says</Th></tr></thead>
          <tbody>
            {gaps.map(g => (
              <tr key={g.issueId} data-gap={g.kind}>
                <Td>{g.label}</Td>
                <Td><Rank n={g.rankA} unit={ua} /></Td>
                <Td><Rank n={g.rankB} unit={ub} /></Td>
                <Td><Reading g={g} a={a} b={b} /></Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
      <ul className="m-0 flex list-none flex-col gap-3 p-0 md:hidden">
        {gaps.map(g => (
          <li key={g.issueId} className="flex flex-col gap-1.5 border-b border-ux2-line pb-3 text-sm last:border-b-0">
            <b className="font-semibold text-ux2-ink">{g.label}</b>
            <span className="flex items-center gap-3 text-ux2-muted">{ua} <Rank n={g.rankA} unit={ua} /> {ub} <Rank n={g.rankB} unit={ub} /></span>
            <Reading g={g} a={a} b={b} />
          </li>
        ))}
      </ul>
      {added.map(i => {
        const by = i.addedByPartyId === a.id ? a : b;
        return <p key={i.id} className="m-0 text-sm text-ux2-ink">Added by {unitOf(by)}: {i.label}</p>;
      })}
    </Card>
  );
}
