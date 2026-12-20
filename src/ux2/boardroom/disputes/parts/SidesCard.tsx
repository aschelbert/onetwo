import type { ReactNode } from 'react';
import type { Dispute, DisputeParty, Temperature } from '@/types/disputes';
import { Button, Card, Chip, Inner, SectionLabel } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import { isHeard } from '../defaults';
import HearSideForm from './HearSideForm';

export const sideAnchor = (partyId: string) => `dispute-side-${partyId}`;

/** Both sides, each in their own words. One box per party; the form opens inside the box. */
export default function SidesCard({ dispute, parties, editing, onEdit, onSave, className, top, notQuiteOn }: {
  dispute: Dispute; parties: DisputeParty[]; editing: string | null; onEdit: (partyId: string | null) => void;
  /** The summary form, when it is open. */
  top?: ReactNode;
  /** The day the owner last said "not quite". */
  notQuiteOn?: string | null;
  onSave: (party: DisputeParty, v: { positionText: string; interests: string[]; temperature: Temperature }) => void; className?: string;
}) {
  const order = [...parties].sort((a, b) => (a.side === 'owner' ? 0 : 1) - (b.side === 'owner' ? 0 : 1));
  return (
    <Card aria-label="Both sides" className={className}>
      <SectionLabel>Both sides, in their own words</SectionLabel>
      {top}
      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {order.map(p => {
          const name = p.side === 'board' ? 'The board' : p.displayName || 'The owner';
          const day = (iso: string) => dayLabel(iso.slice(0, 10));
          return (
            <Inner key={p.id} id={sideAnchor(p.id)} data-side={p.side} className="flex flex-col gap-2">
              {editing === p.id ? (
                <HearSideForm party={p} disputeType={dispute.disputeType} level={dispute.temperature} onSave={v => onSave(p, v)} onCancel={() => onEdit(null)} />
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <b className="text-sm text-ux2-ink">{name}</b>
                    {p.confirmedAt ? <Chip tone="sage">Confirmed {day(p.confirmedAt)}</Chip>
                      : p.summarySentAt ? <Chip tone="navy">Sent {day(p.summarySentAt)}</Chip>
                        : p.correctionText ? <Chip tone="red">Not quite{notQuiteOn ? `, ${day(notQuiteOn)}` : ''}</Chip>
                        : isHeard(p) ? (p.side === 'board' ? <Chip tone="sage">Heard</Chip> : <Chip tone="amber">Not confirmed yet</Chip>) : <Chip tone="ghost">Not heard yet</Chip>}
                  </div>
                  {isHeard(p) ? (
                    <>
                      <p className="m-0 text-sm text-ux2-ink">“{p.positionText}”</p>
                      {p.interests.length > 0 && (
                        <>
                          <SectionLabel>Underneath</SectionLabel>
                          <ul className="m-0 list-disc pl-5 text-sm text-ux2-ink">{p.interests.map(i => <li key={i}>{i}</li>)}</ul>
                        </>
                      )}
                      {p.correctionText && !p.confirmedAt && <p className="m-0 text-sm text-ux2-ink">In their words: “{p.correctionText}”</p>}
                      <button type="button" onClick={() => onEdit(p.id)} className="self-start text-xs font-semibold text-ux2-teal hover:underline">Edit</button>
                    </>
                  ) : (
                    <>
                      <p className="m-0 text-sm text-ux2-muted">Nothing yet.</p>
                      <Button size="sm" variant="ghost" className="self-start" onClick={() => onEdit(p.id)}>{p.side === 'board' ? "Write down the board's side" : 'Write down what they said'}</Button>
                    </>
                  )}
                </>
              )}
            </Inner>
          );
        })}
      </div>
    </Card>
  );
}
