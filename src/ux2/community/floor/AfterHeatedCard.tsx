/**
 * After a heated item. Once the meeting has ended, each item that was slowed
 * gets one card for the chair: the minutes text as it will stand, a thank-you
 * note to the owner who raised it (saved as a draft, never sent from here),
 * and a way to take anything personal out of the meeting. Board only. It never
 * blocks approving the minutes.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTenantContext } from '@/components/TenantProvider';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useLetterStore } from '@/store/useLetterStore';
import { Button, Card, Chip, Field, INPUT, Inner, LinkButton, SectionLabel, Why } from '../../components';
import type { AgendaItem } from '../meetingRecord';
import type { MeetingCtx } from '../meeting/useMeeting';
import { minutesFlags, minutesFor, ownersOnFloor, thankYouNote } from './after';
import { BRING_BACK, seatTitle } from './park';
import type { FollowUp, ItemFloor } from './types';

const TEXT_BUTTON = 'min-h-[44px] text-left text-[13px] font-semibold text-ux2-teal hover:underline';
const key = (p: { name: string; unit?: string }) => `${p.name}|${p.unit ?? ''}`;
const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export default function AfterHeatedCard({ ctx, item, floor }: { ctx: MeetingCtx; item: AgendaItem; floor: ItemFloor }) {
  const navigate = useNavigate();
  const board = useBuildingStore(s => s.board);
  const disputesOn = useTenantContext().features?.disputes === true;
  const owners = ownersOnFloor(floor);
  const [toKey, setToKey] = useState(() => { const saved = owners.find(o => o.name === floor.followUp?.noteTo); return key(saved ?? owners[0] ?? { name: '' }); });
  const owner = owners.find(o => key(o) === toKey) ?? owners[0];

  const follow = (patch: Partial<FollowUp>) => ctx.setFloor(item.id, cur => ({ followUp: { ...(cur?.followUp ?? {}), ...patch } }));
  const names = [...ctx.boardNames, ...ctx.present.map(a => a.owner), ...ctx.units.map(u => u.owner), ...floor.queue.map(s => s.name)].filter(Boolean);
  const flagged = minutesFlags(item, floor, names);
  const note = owner ? thankYouNote(item, floor, owner) : null;
  const saved = !!floor.followUp?.noteDraftId;
  const recused = Object.entries(item.vote?.rollCall ?? {}).filter(([, c]) => c === 'recused').map(([n]) => n);

  const saveNote = () => {
    if (!owner || !note || saved) return;
    const unit = owner.unit ?? ctx.units.find(u => u.owner === owner.name)?.number ?? '';
    useLetterStore.getState().addLetter({
      templateId: '', templateName: 'Thank-you note', recipient: owner.name, unitNumber: unit,
      subject: note.subject, body: note.body, status: 'draft', sentDate: '', sentVia: 'In-app and email', createdBy: ctx.snap.viewer.name, caseId: null,
    });
    follow({ noteDraftId: useLetterStore.getState().letters[0]?.id ?? 'draft', noteTo: owner.name });
  };
  const editMinutes = () => {
    const field = document.getElementById(`minutes-${item.id}`);
    field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    field?.focus({ preventScroll: true });
  };
  const takeOutside = () => {
    follow({ tookOutside: 'action' });
    navigate(`/boardroom?view=new&cat=${BRING_BACK.catId}&sit=${BRING_BACK.sitId}`);
  };

  return (
    <Card tone="white" aria-label={`After a heated item: ${item.title}`} className="gap-3 border-ux2-navy">
      <div className="flex flex-col gap-1">
        <SectionLabel>After a heated item · {item.title}</SectionLabel>
        <Why>Three small things in the next day keep this from coming back hotter.</Why>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Inner className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-ux2-ink">The minutes</div>
            {flagged.length ? <Chip tone="amber">Check the wording</Chip> : <Chip tone="sage">Neutral</Chip>}
          </div>
          <p className="m-0 whitespace-pre-wrap text-sm leading-relaxed text-ux2-ink">{minutesFor(item, floor) || 'Nothing recorded for this item yet.'}</p>
          {flagged.length > 0 && (
            <div className="flex flex-col items-start">
              <p className="m-0 text-[13px] text-ux2-ink">These words point at a person or a motive: {flagged.join(', ')}.</p>
              <button type="button" className={TEXT_BUTTON} onClick={editMinutes}>Edit the minutes</button>
            </div>
          )}
          <Why>Decisions and disclosures only. No quotes from the argument.</Why>
        </Inner>

        {owner && note && (
          <Inner className="flex flex-col gap-2">
            <div className="text-sm font-semibold text-ux2-ink">A note to {owner.name}</div>
            {saved ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-ux2-ink">Draft saved under Board Room, Outbox.</span>
                <LinkButton size="sm" to="/boardroom?tab=outbox">Open the Outbox</LinkButton>
              </div>
            ) : (
              <>
                {owners.length > 1 && (
                  <Field label="Who gets the note">
                    <select value={toKey} onChange={e => setToKey(e.target.value)} className={`${INPUT} !h-11`}>
                      {owners.map(o => <option key={key(o)} value={key(o)}>{o.name}{o.unit ? ` · Unit ${o.unit}` : ''}</option>)}
                    </select>
                  </Field>
                )}
                <p className="m-0 text-sm leading-relaxed text-ux2-ink">{note.body}</p>
                <Button size="sm" className="min-h-[44px] self-start" onClick={saveNote}>Save as a draft</Button>
                <Why>It is saved as a draft. Nothing is sent until you send it from the Outbox.</Why>
              </>
            )}
          </Inner>
        )}

        {recused.length > 0 && (
          <Inner className="flex flex-col gap-1">
            <div className="text-sm font-semibold text-ux2-ink">Anyone recused</div>
            {recused.map(n => <p key={n} className="m-0 text-sm leading-relaxed text-ux2-ink">{capital(seatTitle(n, board))} was recorded as recused. The minutes say so.</p>)}
          </Inner>
        )}
      </div>

      <Inner className="flex flex-col gap-1.5">
        <SectionLabel>Did this turn personal?</SectionLabel>
        <p className="m-0 text-sm leading-relaxed text-ux2-ink">If tonight left a problem with one person, take it out of the meeting.</p>
        {floor.followUp?.tookOutside ? (
          <p role="status" className="m-0 text-[13px] font-semibold text-ux2-ink">{floor.followUp.tookOutside === 'action' ? 'You opened an action for it.' : 'Noted. The meeting covered it.'}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Button size="sm" variant="ghost" className="min-h-[44px]" onClick={takeOutside}>Open an action for it</Button>
            <button type="button" className={TEXT_BUTTON} onClick={() => follow({ tookOutside: 'none' })}>No, the meeting covered it</button>
          </div>
        )}
        {disputesOn && floor.followUp?.tookOutside !== 'none' && <Why>On the action, use Flag a dispute to start the calmer track.</Why>}
      </Inner>

      <div><Button className="min-h-[44px]" onClick={() => follow({ dismissedAt: new Date().toISOString() })}>Done with this item</Button></div>
    </Card>
  );
}
