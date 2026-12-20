import { useEffect, useMemo, useState } from 'react';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useDisputesStore, type CloseHow } from '@/store/useDisputesStore';
import type { DisputeParty, Temperature } from '@/types/disputes';
import { Button, Card, Chip, Field, INPUT, LinkButton, RowMenu, SectionLabel } from '../../components';
import { dayLabel } from '../../home/calendar';
import type { BoardRoomSnapshot } from '../metrics';
import { disputedWhat, isHeard, nextMove, ORIGIN_PHRASE, ownerStatusLine, stepNumber, termSuggestions, unknownSuggestions, type TermSuggestion } from './defaults';
import { assigneeOf, leadChoice } from './leads';
import { useLeadRoster } from './useLeadRoster';
import TemperatureScale from './parts/TemperatureScale';
import TemperatureForm from './parts/TemperatureForm';
import StepTrack from './parts/StepTrack';
import SidesCard, { sideAnchor } from './parts/SidesCard';
import TermsCard from './parts/TermsCard';
import UnknownsCard from './parts/UnknownsCard';
import TimelineCard from './parts/TimelineCard';
import GroundRulesCard from './parts/GroundRulesCard';
import StallCard from './parts/StallCard';
import OwnerSeesCard from './parts/OwnerSeesCard';
import ChangeLeadForm from './parts/ChangeLeadForm';
import CoachSlot from './parts/CoachSlot';
import MediationFrame from '../mediation/MediationFrame';
import MediationStatus from '../mediation/MediationStatus';
import { useMediationStore } from '@/store/useMediationStore';

const CLOSE_REASONS = ['Sorted out directly', 'Owner withdrew', 'Moved to a hearing', 'Moved to counsel'];
type Panel = null | 'lead' | 'resolved' | 'mistake';

/**
 * The dispute view: one page beside the action, for the board only. Header,
 * temperature and steps, what the lead does next, then both sides, terms,
 * what is still unknown and what has happened.
 */
export default function DisputeFrame({ snap, disputeId, onBack, onOpenCase }: { snap: BoardRoomSnapshot; disputeId: string; onBack: () => void; onOpenCase: (id: string) => void }) {
  const store = useDisputesStore();
  const d = store.disputes.find(x => x.id === disputeId);
  const parties = useMemo(() => store.parties.filter(p => p.disputeId === disputeId), [store.parties, disputeId]);
  const terms = useMemo(() => store.terms.filter(t => t.disputeId === disputeId), [store.terms, disputeId]);
  const events = useMemo(() => store.events.filter(e => e.disputeId === disputeId), [store.events, disputeId]);
  const invoices = useFinancialStore(s => s.unitInvoices);
  const unitCount = useFinancialStore(s => s.units.length);
  const lateFeeEnabled = useFinancialStore(s => s.lateFeeEnabled);
  const { roster, me } = useLeadRoster(snap.viewer);
  const [panel, setPanel] = useState<Panel>(null);
  const [reason, setReason] = useState('');
  const [updating, setUpdating] = useState(false);
  const [editingSide, setEditingSide] = useState<string | null>(null);
  // A mediation between two owners is sealed: the mediator gets its own page, everyone else a status.
  const sealed = d?.track === 'mediation';
  const mediates = sealed && !!me && d?.leadUserId === me.id;
  const boardStatus = useMediationStore(s => s.boardStatus[disputeId]);
  useEffect(() => { if (sealed && !mediates) void useMediationStore.getState().loadBoardStatus(disputeId); }, [sealed, mediates, disputeId]);

  if (!d) {
    return (
      <div data-page="ux2-boardroom-dispute" className="flex flex-col gap-5">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-ux2-muted">
          <button type="button" onClick={onBack} className="font-semibold text-ux2-teal hover:underline">Current Actions</button><span>/</span><span className="text-ux2-ink">Dispute</span>
        </nav>
        <p className="m-0 text-sm text-ux2-muted">That dispute could not be found.</p>
      </div>
    );
  }

  if (sealed) {
    if (mediates && me) return <MediationFrame snap={snap} dispute={d} me={me} onBack={onBack} onOpenCase={onOpenCase} />;
    const mediator = roster.find(m => m.id === d.leadUserId);
    // The units come from the database's status answer; on the demo building, from the title the form wrote.
    const units = boardStatus?.units ?? [...d.title.matchAll(/Unit (\S+?)(?=[ :])/g)].map(m => m[1]).slice(0, 2);
    return <MediationStatus dispute={d} units={units} mediatorName={mediator ? `${mediator.name}${mediator.title ? `, ${mediator.title}` : ''}` : d.leadRole ?? 'A board member'} onBack={onBack} />;
  }

  const c = snap.cases.find(x => x.id === d.caseId);
  const owner = parties.find(p => p.side === 'owner');
  const board = parties.find(p => p.side === 'board');
  const unit = d.unitNumber || c?.unit || '';
  const lead = roster.find(m => m.id === d.leadUserId);
  const isLead = !!me && d.leadUserId === me.id;
  /** With no lead on the board (an outside mediator is being found), any board member keeps it moving. */
  const drives = d.leadUserId ? isLead : true;
  const open = d.status === 'open';
  const what = c ? disputedWhat(c, invoices) : d.title;
  const choice = leadChoice(c ?? {}, unit, roster);
  const assignee = c ? assigneeOf(c, roster) : undefined;
  const leftOut = assignee && assignee.id !== d.leadUserId ? assignee : undefined;
  const move = nextMove(d, parties);
  const feesPaused = d.feesPaused && lateFeeEnabled;
  const actor = me?.id ?? null;

  const openSide = (p?: DisputeParty) => {
    if (!p) return;
    setEditingSide(p.id);
    // After the form is on the page; jsdom has no scrollIntoView.
    setTimeout(() => document.getElementById(sideAnchor(p.id))?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 0);
  };
  const saveSide = async (p: DisputeParty, v: { positionText: string; interests: string[]; temperature: Temperature }) => {
    setEditingSide(null);
    await store.saveParty(p.id, { positionText: v.positionText, interests: v.interests });
    await store.addEvent(d.id, { kind: 'talk', body: `Heard ${p.side === 'board' ? 'the board' : p.displayName || 'the owner'}.`, createdBy: actor });
    if (v.temperature !== d.temperature) await store.setTemperature(d.id, v.temperature, actor);
    // Both sides written down: the hearing step is done.
    const now = useDisputesStore.getState();
    const mine = now.parties.filter(x => x.disputeId === d.id);
    const cur = now.disputes.find(x => x.id === d.id);
    if (cur?.status === 'open' && cur.step === 'hear' && isHeard(mine.find(x => x.side === 'owner')) && isHeard(mine.find(x => x.side === 'board'))) await store.setStep(d.id, 'confirm', actor);
  };
  const keep = async (list: TermSuggestion[]) => { for (const s of list) await store.saveTerm(d.id, s); };
  const close = async (how: CloseHow) => { await store.closeDispute(d.id, how, reason, actor); setPanel(null); setReason(''); };

  const menu = [
    ...(open ? [
      { label: 'Change the lead', onSelect: () => setPanel('lead') },
      { label: 'Close: resolved without an agreement', onSelect: () => setPanel('resolved') },
      { label: 'Close: opened by mistake', danger: true, onSelect: () => setPanel('mistake') },
    ] : [{ label: 'Reopen', onSelect: () => { void store.reopenDispute(d.id, actor); } }]),
  ];

  return (
    <div data-page="ux2-boardroom-dispute" className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-ux2-muted">
          <button type="button" onClick={onBack} className="font-semibold text-ux2-teal hover:underline">Current Actions</button>
          {d.caseId && <><span>/</span><button type="button" onClick={() => onOpenCase(d.caseId!)} className="font-semibold text-ux2-teal hover:underline">{d.caseId}</button></>}
          <span>/</span><span className="text-ux2-ink">Dispute</span>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ux2-ink">{d.title}</h1>
            <p className="text-sm text-ux2-muted">
              {[owner?.displayName, unit ? `Unit ${unit}` : '', lead ? `led by ${isLead ? 'you' : lead.name}${lead.title ? `, ${lead.title}` : ''}` : 'no lead on the board yet', `started ${ORIGIN_PHRASE[d.origin]} ${dayLabel(d.openedAt.slice(0, 10))}`].filter(Boolean).join(' · ')}
            </p>
            {leftOut && open && (
              <p className="text-sm text-ux2-muted">
                {leftOut.title ? `The ${leftOut.title}` : leftOut.name} is assigned the action, so they are a party, not the lead.{' '}
                <button type="button" onClick={() => setPanel('lead')} className="font-semibold text-ux2-teal hover:underline">Change</button>
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {open ? <Chip tone="navy">Step {stepNumber(d.step)} of 5</Chip> : <Chip tone="sage">Closed{d.closedAt ? ` ${dayLabel(d.closedAt.slice(0, 10))}` : ''}</Chip>}
            {open && c?.status === 'on-hold' && <Chip tone="amber">Action on hold</Chip>}
            {open && feesPaused && <Chip tone="teal">Late fees paused</Chip>}
            <RowMenu label="Dispute options" items={menu} />
          </div>
        </div>
        {store.saveError && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{store.saveError}</p>}
        {panel === 'lead' && (
          <ChangeLeadForm eligible={choice.eligible} notOffered={choice.notOffered} current={d.leadUserId} onCancel={() => setPanel(null)} onSave={m => { void store.changeLead(d.id, m, actor); setPanel(null); }} />
        )}
        {panel === 'resolved' && (
          <form aria-label="Close: resolved without an agreement" onSubmit={e => { e.preventDefault(); if (reason) void close('resolved'); }} className="flex flex-wrap items-end gap-2 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3">
            <Field label="How did it end?" className="min-w-[220px] flex-1">
              <select value={reason} onChange={e => setReason(e.target.value)} className={INPUT}>
                <option value="">Pick a reason</option>
                {CLOSE_REASONS.map(r => <option key={r}>{r}</option>)}
              </select>
            </Field>
            <Button type="submit" size="sm" disabled={!reason}>Close the dispute</Button>
            <Button size="sm" variant="ghost" onClick={() => { setPanel(null); setReason(''); }}>Keep it open</Button>
          </form>
        )}
        {panel === 'mistake' && (
          <div role="group" aria-label="Close: opened by mistake" className="flex flex-wrap items-center gap-2 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3 text-sm text-ux2-ink">
            <span className="min-w-0 flex-1">Close this as opened by mistake? The action comes off hold and late fees run again.</span>
            <Button size="sm" variant="danger" onClick={() => { void close('mistake'); }}>Close the dispute</Button>
            <Button size="sm" variant="ghost" onClick={() => setPanel(null)}>Keep it open</Button>
          </div>
        )}
      </header>

      <Card aria-label="Temperature and steps">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <TemperatureScale level={d.temperature} events={events} updating={updating} onUpdate={open ? () => setUpdating(true) : undefined}>
            {updating && <TemperatureForm level={d.temperature} onCancel={() => setUpdating(false)} onSave={t => { setUpdating(false); void store.setTemperature(d.id, t, actor); }} />}
          </TemperatureScale>
          <StepTrack dispute={d} parties={parties} terms={terms} events={events} />
        </div>
      </Card>

      <Card tone="navy" aria-label="Next">
        <SectionLabel className="text-white/75">Next</SectionLabel>
        {!open ? <p className="m-0 text-sm">This dispute is closed. Reopen it from the menu if the conversation starts again.</p>
          : !drives ? <p className="m-0 text-sm">{lead?.name ?? 'Someone else'} is leading this. You can read it; only the lead moves it forward.</p> : (
            <>
              <p className="m-0 text-base font-semibold">{move.sentence}</p>
              {move.kind === 'send_note' && (
                <div className="flex flex-wrap items-center gap-3">
                  <LinkButton to="/boardroom?tab=outbox" variant="ghost" size="sm">Open the draft</LinkButton>
                  <button type="button" onClick={() => { void store.setStep(d.id, 'hear', actor); }} className="text-sm font-semibold text-white underline">It is sent</button>
                </div>
              )}
              {move.kind === 'hear_owner' && <Button variant="ghost" size="sm" className="self-start" onClick={() => openSide(owner)}>Write down what they said</Button>}
              {move.kind === 'hear_board' && <Button variant="ghost" size="sm" className="self-start" onClick={() => openSide(board)}>Write down the board's side</Button>}
            </>
          )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <SidesCard className="order-1" dispute={d} parties={parties} editing={editingSide} onEdit={setEditingSide} onSave={(p, v) => { void saveSide(p, v); }} />
          <TermsCard className="order-2" terms={terms} suggestions={termSuggestions(d.disputeType, c, unitCount)} onSave={t => { void store.saveTerm(d.id, t); }} onRemove={id => { void store.removeTerm(id); }} onKeep={list => { void keep(list); }} />
          <UnknownsCard className="order-3" unknowns={d.unknowns} suggestions={unknownSuggestions(d.disputeType)} onSave={next => { void store.saveUnknowns(d.id, next); }} />
          <TimelineCard className="order-8" dispute={d} events={events} comms={c?.comms ?? []} onAddNote={text => { void store.addEvent(d.id, { kind: 'note', body: text, createdBy: actor }); }} />
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <CoachSlot />
          <GroundRulesCard className="order-5" rules={d.groundRules} onSave={rules => { void store.saveGroundRules(d.id, rules); }} />
          <StallCard className="order-6" />
          <OwnerSeesCard className="order-7" line={ownerStatusLine(d, what, lateFeeEnabled)} />
        </div>
      </div>
      {open && !d.leadUserId && <p className="m-0 text-xs text-ux2-muted">Nobody on the board leads this yet. Until there is a neutral lead, any board member can keep it moving.</p>}
    </div>
  );
}
