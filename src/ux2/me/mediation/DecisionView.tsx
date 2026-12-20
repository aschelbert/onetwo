import { useState } from 'react';
import type { PartyView } from '@/types/mediation';
import { Button, Card, Chip, Inner, SectionLabel, Table, Td, Th, Why } from '../../components';
import { dayLabel } from '../../home/calendar';
import { asksLabel, neighborAnswerLine } from './ownerCopy';
import ReconsiderForm from './ReconsiderForm';

function when(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const time = Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${dayLabel(iso.slice(0, 10))}${time ? ` at ${time}` : ''}`;
}

/**
 * The mediator's decision, as one owner receives it. Only what the database
 * put in this owner's view is drawn: when rankings or words were not shared
 * there is nothing here to show, and no placeholder says so.
 */
export default function DecisionView({ view, busy, error, onAccept, onReconsider, onBack }: {
  view: PartyView; busy?: boolean; error?: string | null; onAccept: () => void; onReconsider: (lineId: string, reason: string) => void; onBack: () => void;
}) {
  const d = view.decision!;
  const [mode, setMode] = useState<'read' | 'accept' | 'reconsider'>('read');
  const mine = d.yourResponse;
  const canAnswer = d.status === 'released' && !mine && view.dispute.status === 'open';
  const revised = d.version > 1 && d.lines.some(l => l.revised);
  const myRanks = (view.submission?.rankings ?? []).slice().sort((a, b) => a.rank - b.rank);
  const askedLine = mine?.lineId ? d.lines.find(l => l.id === mine.lineId) : undefined;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 className="font-display text-xl font-semibold text-ux2-ink">The mediator's decision</h3>
        <p className="m-0 text-sm text-ux2-muted">Sent to you and your neighbor at the same time{d.releasedAt ? `, ${when(d.releasedAt)}` : ''}.</p>
        {revised && canAnswer && <p className="m-0 text-sm font-semibold text-ux2-ink">The mediator changed one line. Please answer again.</p>}
      </div>

      {d.commonGround && d.commonGround.length > 0 && (
        <Card tone="teal" aria-label="You both already agree on">
          <SectionLabel className="text-white/75">You both already agree on</SectionLabel>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm">{d.commonGround.map(g => <li key={g}>{g}</li>)}</ul>
        </Card>
      )}

      <Inner>
        <ol className="m-0 flex list-none flex-col gap-3 p-0">
          {d.lines.map(l => (
            <li key={l.id} data-line={l.id} className="flex flex-col gap-1.5 border-b border-ux2-line pb-3 text-sm text-ux2-ink last:border-b-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone="ghost">{asksLabel(l.asks)}</Chip>
                {l.revised && <Chip tone="amber">Revised</Chip>}
              </div>
              <span>{l.body}</span>
              {l.dueOn && <span className="text-xs text-ux2-muted">By {dayLabel(l.dueOn)}</span>}
            </li>
          ))}
        </ol>
      </Inner>
      {d.reasonNote && <Why>The mediator's reason: {d.reasonNote}</Why>}

      {d.otherRankings && (
        <Inner className="flex flex-col gap-2">
          <SectionLabel>How you each ranked things</SectionLabel>
          <Table>
            <thead><tr><Th>You</Th><Th>Your neighbor</Th></tr></thead>
            <tbody>
              {Array.from({ length: Math.max(myRanks.length, d.otherRankings.length) }, (_, i) => (
                <tr key={i}>
                  <Td>{myRanks[i] ? `${myRanks[i].rank}. ${view.issues.find(x => x.id === myRanks[i].issueId)?.label ?? ''}` : ''}</Td>
                  <Td>{d.otherRankings![i] ? `${d.otherRankings![i].rank}. ${d.otherRankings![i].label}` : ''}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Inner>
      )}
      {d.otherWords && (
        <Inner className="flex flex-col gap-2">
          <SectionLabel>What your neighbor wrote</SectionLabel>
          <p className="m-0 whitespace-pre-wrap text-sm text-ux2-ink">{d.otherWords}</p>
        </Inner>
      )}

      {error && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{error}</p>}

      {canAnswer && mode === 'read' && (
        <>
          <div className="flex flex-col gap-2 md:flex-row">
            <Button onClick={() => setMode('accept')} className="min-h-[44px] w-full md:w-auto">Accept the decision</Button>
            <Button variant="ghost" onClick={() => setMode('reconsider')} className="min-h-[44px] w-full md:w-auto">Ask the mediator to look at one line again</Button>
          </div>
          <Why className="text-center">You will see your neighbor's answer only after you give yours.</Why>
        </>
      )}
      {canAnswer && mode === 'accept' && (
        <div role="group" aria-label="Accept the decision" className="flex flex-col gap-2 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3 text-sm text-ux2-ink">
          <span>Accept the decision as written?</span>
          <div className="flex flex-col gap-2 md:flex-row">
            <Button disabled={busy} onClick={onAccept} className="min-h-[44px] w-full md:w-auto">Yes, accept</Button>
            <Button variant="ghost" onClick={() => setMode('read')} className="min-h-[44px] w-full md:w-auto">Not yet</Button>
          </div>
        </div>
      )}
      {canAnswer && mode === 'reconsider' && <ReconsiderForm lines={d.lines} busy={busy} onSend={onReconsider} onCancel={() => setMode('read')} />}

      {mine && (
        <Inner data-answers className="flex flex-col gap-1.5 text-sm text-ux2-ink">
          <SectionLabel>Answers</SectionLabel>
          <span>{mine.response === 'accept' ? `You accepted ${dayLabel(mine.createdAt.slice(0, 10))}.` : `You asked for one line to be looked at again${askedLine ? `: “${askedLine.body}”` : ''}.`}</span>
          {mine.response === 'reconsider' && mine.reason && <span className="text-ux2-muted">Your reason: {mine.reason}</span>}
          {mine.keptAt && <span>The mediator looked again and kept it as written.{mine.keptNote ? ` ${mine.keptNote}` : ''}</span>}
          {d.otherResponse && <span data-neighbor-answer>{neighborAnswerLine(d.otherResponse)}</span>}
        </Inner>
      )}

      <button type="button" onClick={onBack} className="self-start text-sm font-semibold text-ux2-teal hover:underline">Back</button>
    </div>
  );
}
