/**
 * Park this item. Three answers: what should come back, which two people
 * bring it, and by when. One button then tables the item, opens the action
 * that tracks it and puts the return first on the next agenda. Inline, in
 * place of the slow-the-room panel's body.
 */
import { useMemo, useState } from 'react';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useMeetingsStore } from '@/store/useMeetingsStore';
import { Button, Field, INPUT, Inner, KV, PillTabs, SectionLabel, Why } from '../../components';
import { itemsOf, type AgendaItem } from '../meetingRecord';
import type { MeetingCtx } from '../meeting/useMeeting';
import { longDate } from './floorMinutes';
import { VOTE_RECORDED, actionDue, addDays, askSuggestions, nextBoardMeeting, notOfferedText, parkItem, seatTitle, shortDate, suggestPair, type ParkCtx } from './park';
import type { ItemFloor, ParkPerson } from './types';

const PILL = 'min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold';
const pill = (on: boolean) => `${PILL} ${on ? 'border-ux2-navy bg-ux2-navy text-white' : 'border-ux2-line-strong bg-white text-ux2-ink hover:bg-ux2-surface'}`;
const key = (p: ParkPerson) => `${p.kind}|${p.name}|${p.unit ?? ''}`;
const label = (p: ParkPerson) => (p.kind === 'owner' ? `${p.name}${p.unit ? ` · Unit ${p.unit}` : ''} · owner` : p.name);

/** The calls parking needs, from the meeting screen and the stores. */
export function parkCtxOf(ctx: MeetingCtx): ParkCtx {
  return {
    meetingId: ctx.m.id,
    items: ctx.fresh,
    floorOf: id => ctx.freshPrivate().floor?.[id],
    setFloor: (id, patch) => ctx.setFloor(id, patch),
    setItems: next => ctx.setItems(next),
    currentItemId: () => useMeetingsStore.getState().meetings.find(x => x.id === ctx.m.id)?.session?.currentItemId ?? ctx.fresh().find(i => !i.endedAt)?.id,
    setCurrentItem: id => ctx.updateSession({ currentItemId: id }),
    createCase: data => useIssuesStore.getState().createCase(data),
    agendaOf: id => { const m = useMeetingsStore.getState().meetings.find(x => x.id === id); return m ? itemsOf(m) : undefined; },
    setAgenda: (id, items) => useMeetingsStore.getState().setItems(id, items),
    privateAttachments: () => ctx.freshPrivate().attachments,
    setPrivateAttachments: a => ctx.setPrivateAttachments(a),
  };
}

type When = 'meeting' | 'two_weeks' | 'pick';

export default function ParkForm({ ctx, item, floor, onBack }: { ctx: MeetingCtx; item: AgendaItem; floor: ItemFloor; onBack: () => void }) {
  const board = useBuildingStore(s => s.board);
  const today = ctx.snap.today;
  const suggestions = useMemo(() => askSuggestions(floor.concern), [floor.concern]);
  const [extra, setExtra] = useState<string[]>([]);
  const [asks, setAsks] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const pair = useMemo(
    () => suggestPair({ boardNames: ctx.boardNames, board, rollCall: item.vote?.rollCall, queue: floor.queue, viewerName: ctx.snap.viewer.name, mover: item.vote?.movedBy }),
    [ctx.boardNames, board, item.vote?.rollCall, item.vote?.movedBy, floor.queue, ctx.snap.viewer.name],
  );
  const [picked, setPicked] = useState<(string | null)[]>([null, null]);
  const nextMeeting = useMemo(() => nextBoardMeeting(ctx.snap.meetings, { id: ctx.m.id, date: ctx.m.date }, today), [ctx.snap.meetings, ctx.m.id, ctx.m.date, today]);
  const [when, setWhen] = useState<When>(nextMeeting ? 'meeting' : 'two_weeks');
  const [date, setDate] = useState('');
  const [share, setShare] = useState(false);
  const [error, setError] = useState('');

  // Everyone who may be picked: eligible board members, and the owners who were in the queue.
  const pool: ParkPerson[] = [...pair.eligibleBoard.map(name => ({ name, kind: 'board' as const })), ...pair.owners];
  const people = [0, 1]
    .map(i => pool.find(p => key(p) === picked[i]) ?? pair.people[i])
    .filter((p): p is ParkPerson => !!p);
  const options = (slot: number) => pool.filter(p => (slot === 0 ? p.kind === 'board' || !pair.eligibleBoard.length : true) && !people.some((x, i) => i !== slot && key(x) === key(p)));

  const dueDate = when === 'meeting' && nextMeeting ? nextMeeting.date : when === 'two_weeks' ? addDays(today, 14) : date;
  const toMeeting = when === 'meeting' ? nextMeeting : undefined;
  const lead = people.find(p => p.kind === 'board') ?? people[0];
  const closed = item.vote?.status === 'closed';
  const boardOnly = ctx.privateAtts.filter(a => a.itemId === item.id).length;
  const ready = asks.length > 0 && people.length > 0 && !!dueDate && dueDate >= today && !closed;

  const toggle = (a: string) => setAsks(cur => (cur.includes(a) ? cur.filter(x => x !== a) : [...cur, a]));
  const addCustom = () => {
    const a = custom.trim();
    if (!a) return;
    if (![...suggestions, ...extra].includes(a)) setExtra(cur => [...cur, a]);
    setAsks(cur => (cur.includes(a) ? cur : [...cur, a]));
    setCustom('');
  };
  const table = () => {
    const res = parkItem(parkCtxOf(ctx), { itemId: item.id, asks, people, dueDate, toMeetingId: toMeeting?.id, shareAttachments: share, board, today, at: new Date().toISOString() });
    if (!res.ok) setError(res.reason);
  };

  const tabs = [
    ...(nextMeeting ? [{ id: 'meeting' as When, label: `${shortDate(nextMeeting.date)} board meeting` }] : []),
    { id: 'two_weeks' as When, label: 'In two weeks' },
    { id: 'pick' as When, label: 'Pick a date' },
  ];

  return (
    <form aria-label="Park this item" onSubmit={e => { e.preventDefault(); if (ready) table(); }} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <SectionLabel>Park this item</SectionLabel>
        <Why>The room is not ready to decide. Parking sends the question away with two people and brings back options, not positions.</Why>
      </div>

      <div className="flex flex-col gap-1.5">
        <div id={`park-asks-${item.id}`} className="text-xs font-semibold text-ux2-muted">What should come back?</div>
        <div role="group" aria-labelledby={`park-asks-${item.id}`} className="flex flex-wrap gap-1.5">
          {[...suggestions, ...extra].map(a => <button key={a} type="button" aria-pressed={asks.includes(a)} onClick={() => toggle(a)} className={pill(asks.includes(a))}>{a}</button>)}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Something else" className="min-w-0 flex-1 basis-[220px]"><input value={custom} onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }} className={`${INPUT} !h-11`} /></Field>
          <Button type="button" variant="ghost" className="!h-11" disabled={!custom.trim()} onClick={addCustom}>Add</Button>
        </div>
        {!asks.length && <Why>Pick at least one.</Why>}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-semibold text-ux2-muted">Which two people bring it?</div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {[0, 1].map(slot => {
            const p = people[slot];
            const opts = options(slot);
            if (!p && !opts.length) return null;
            return (
              <Inner key={slot} className="flex flex-col gap-1.5">
                <div className="text-sm font-semibold text-ux2-ink">{p ? p.name : 'Nobody yet'}</div>
                <div className="text-xs text-ux2-muted">{p ? (p.kind === 'owner' ? `Owner${p.unit ? ` · Unit ${p.unit}` : ''}` : seatTitle(p.name, board) === p.name ? 'Board member' : seatTitle(p.name, board).replace(/^the /, '')) : 'Pick someone'}</div>
                <Field label={slot === 0 ? 'First person' : 'Second person'}>
                  <select value={p ? key(p) : ''} onChange={e => setPicked(cur => cur.map((x, i) => (i === slot ? e.target.value || null : x ?? (people[i] ? key(people[i]) : null))))} className={`${INPUT} !h-11`}>
                    {!p && <option value="">Choose</option>}
                    {[...(p && !opts.some(o => key(o) === key(p)) ? [p] : []), ...opts].map(o => <option key={key(o)} value={key(o)}>{label(o)}</option>)}
                  </select>
                </Field>
              </Inner>
            );
          })}
        </div>
        {pair.notOffered.length > 0 && <Why>{notOfferedText(pair.notOffered)}</Why>}
        {pair.noOwner && <Why>No owner spoke on this, so the pair is two board members.</Why>}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="text-xs font-semibold text-ux2-muted">Back by when?</div>
        <PillTabs aria-label="Back by when" size="filter" surface="white" tabs={tabs} value={when} onChange={setWhen} />
        {when === 'pick' && <Field label="The date it comes back" className="max-w-[240px]"><input type="date" min={today} value={date} onChange={e => setDate(e.target.value)} className={`${INPUT} !h-11`} /></Field>}
      </div>

      <Inner className="flex flex-col">
        <SectionLabel className="pb-1">What this does</SectionLabel>
        <KV label="Minutes">{dueDate ? `Tabled to ${longDate(dueDate)}` : 'Tabled, once a date is picked'}</KV>
        <KV label="Tracked as">{lead && dueDate ? `An action for ${lead.kind === 'board' ? seatTitle(lead.name, board) : lead.name}, due ${longDate(actionDue(dueDate, today))}` : 'An action, once the people and date are set'}</KV>
        <KV label="Next agenda">{toMeeting ? `First item on ${longDate(toMeeting.date)}` : 'Added when the next meeting is scheduled'}</KV>
        <label className="flex min-h-[44px] items-center gap-2.5 pt-1 text-sm text-ux2-ink">
          <input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)} className="h-5 w-5" />
          Share this item's attachments with all owners now
        </label>
        <Why>Board-only attachments stay board-only unless you tick this.{boardOnly ? ` This item has ${boardOnly} board-only attachment${boardOnly === 1 ? '' : 's'}.` : ''}</Why>
      </Inner>

      {(closed || error) && <p role="alert" className="m-0 text-[13px] font-semibold text-ux2-red-ink">{closed ? VOTE_RECORDED : error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!ready} className="!h-auto min-h-[44px] py-2 text-left">Table this item and assign {people.map(p => p.name).join(' and ') || 'two people'}</Button>
        <Button type="button" variant="ghost" className="min-h-[44px]" onClick={onBack}>Back</Button>
      </div>
    </form>
  );
}
