import { caseLabel } from '../caseLabel';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTenantContext } from '@/components/TenantProvider';
import { isBackendEnabled } from '@/lib/supabase';
import { canEnterStep } from '@/lib/disputes/gates';
import { useAuthStore } from '@/store/useAuthStore';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useLetterStore } from '@/store/useLetterStore';
import { useDisputesStore, type Actor, type AgreedDraft, type CloseHow } from '@/store/useDisputesStore';
import type { DisputeParty, Temperature } from '@/types/disputes';
import { Button, Card, Chip, Field, INPUT, LinkButton, RowMenu, SectionLabel } from '../../components';
import { dayLabel } from '../../home/calendar';
import type { BoardRoomSnapshot } from '../metrics';
import { addDays } from '../../runbook/model';
import { ownerConcernOf } from '../../me/disputes/ownerView';
import { disputedWhat, firstName, isHeard, nextMove, ORIGIN_PHRASE, ownerStatusLine, stepNumber, termSuggestions, unknownSuggestions, type TermSuggestion } from './defaults';
import { currentAgreement, signatureState, signedAgreement, whoLabel } from './agreement';
import { checkinDue, notHolding } from './checkin';
import { promiseRows } from './rows';
import AgreementCard from './AgreementCard';
import CheckinForm from './CheckinForm';
import SendSummaryForm from './SendSummaryForm';
import TradeForm from './TradeForm';
import PromisesCard from './parts/PromisesCard';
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
import { useCoachStore } from '@/store/useCoachStore';
import { channelOf, slotValues, type TalkChannel } from './coach/context';
import { SAFETY_NOTE, talkSentence, type PlayResult } from './coach/talk';
import StartTalk from './coach/StartTalk';
import TalkMode from './coach/TalkMode';
import MediationFrame from '../mediation/MediationFrame';
import MediationStatus from '../mediation/MediationStatus';
import { useMediationStore } from '@/store/useMediationStore';

const unitKey = (u?: string | null) => (u ?? '').trim().toLowerCase();
const MEDIATION_OFFER = 'We have not managed to state your concern in a way that feels right to you. Would you be open to a neutral mediator from outside the building?';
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
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [signing, setSigning] = useState(false);
  const [sentNote, setSentNote] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const [talkChannel, setTalkChannel] = useState<TalkChannel | null>(null);
  const coachPlays = useCoachStore(s => s.plays);
  const tenant = useTenantContext();
  const members = useAuthStore(s => s.buildingMembers);
  const units = useFinancialStore(s => s.units);
  const letters = useLetterStore(s => s.letters);
  const agreement = currentAgreement(store.agreements, disputeId);
  const signatures = useMemo(() => store.signatures.filter(x => x.disputeId === disputeId), [store.signatures, disputeId]);
  const allSigned = !!agreement && signatureState(agreement, signatures).complete;
  const actorOf: Actor = { id: me?.id ?? null, userId: snap.viewer.id, name: snap.viewer.name };
  // The owner may sign last, from My Unit. The first board member to see every signature in sets the follow-through going, once.
  useEffect(() => {
    if (agreement && allSigned) void useDisputesStore.getState().completeAgreement(agreement.id, actorOf);
  }, [agreement?.id, allSigned]); // eslint-disable-line react-hooks/exhaustive-deps

  // A refresh in talk mode still needs the library.
  const talkParam = params.get('talk') === '1';
  useEffect(() => { if (talkParam) void useCoachStore.getState().loadPlays(); }, [talkParam]);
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
  const move = nextMove(d, parties, { agreementOut: !!agreement });
  const feesPaused = d.feesPaused && lateFeeEnabled;
  const actor = me?.id ?? null;
  const today = snap.today;
  const first = firstName(owner?.displayName);
  /** Whether the owner can read and answer under My Unit: the building has the owner screens, and someone signs in for that unit. */
  const ownerSignsIn = isBackendEnabled ? store.roster.some(r => !!r.user_id && unitKey(r.unit) === unitKey(unit)) : members.some(m => unitKey(m.unit) === unitKey(unit));
  const inApp = tenant?.features?.disputesOwner === true && !!unit && ownerSignsIn;
  const signed = signedAgreement(store.agreements, d.id);
  const sigState = agreement ? signatureState(agreement, signatures) : null;
  const iSign = !!agreement && !!me && agreement.boardSigners.includes(me.id) && !sigState?.board.some(x => x.tenantUserId === me.id);
  const tradeGate = canEnterStep(d, parties, 'trade', terms);
  const notQuite = events.filter(e => e.kind === 'not_quite');
  const offerMediator = open && !owner?.confirmedAt && notQuite.length >= 2;
  const offerDrafted = letters.some(l => l.templateName === 'Mediation offer' && l.unitNumber === unit && (l.caseId ?? null) === (d.caseId ?? null));
  const unitRow = units.find(u => u.number === unit);
  const fees = (unitRow?.lateFees ?? []).map((f, index) => ({ index, amount: f.amount, date: f.date, gone: f.waived || !!f.paid })).filter(f => !f.gone);
  const openInvoices = invoices.filter(i => i.unitNumber === unit && (i.status === 'sent' || i.status === 'overdue')).map(i => ({ id: i.id, label: i.description, balance: Math.round((i.amount - (i.paidAmount ?? 0)) * 100) / 100 }));
  const linkedInvoice = openInvoices.find(i => (c?.linkedInvoiceIds ?? []).includes(i.id))?.id;
  const promises = promiseRows(d.id, store.terms, store.plans, invoices, today);
  const missed = promises.some(r => r.missed);
  const byAgreement = !open && !!signed && d.step === 'closed';
  const concern = owner ? ownerConcernOf(d, owner, { disputes: store.disputes, parties: store.parties, terms: store.terms, agreements: store.agreements, signatures: store.signatures, plans: store.plans, invoices, leadOf: () => lead, today }) : null;
  const ownerLine = concern && !concern.nextPlain.startsWith('The board is reviewing') ? concern.nextPlain : ownerStatusLine(d, what, lateFeeEnabled);
  const mailto = unitRow?.email ? (subject: string, body: string) => `mailto:${unitRow.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : null;
  const lastNotice = letters.find(l => l.templateName === 'Dispute notice' && l.unitNumber === unit);

  const slots = slotValues(d, c, owner, lead, { unitCount, invoices, events });
  const channel = talkChannel ?? channelOf(d.origin);
  /** Talk mode is a state of this page, kept in the address so a phone refresh stays in it. */
  const talking = params.get('talk') === '1' && open && drives;
  const startTalk = (ch: TalkChannel) => { setTalkChannel(ch); void useCoachStore.getState().loadPlays(); setParams(prev => { const p = new URLSearchParams(prev); p.set('talk', '1'); return p; }); };
  const endTalk = () => setParams(prev => { const p = new URLSearchParams(prev); p.delete('talk'); return p; }, { replace: true });
  const saveTalk = async (end: Temperature, note: string, results: PlayResult[]) => {
    const before = d.temperature;
    if (end !== before) await store.setTemperature(d.id, end, actor);
    await store.addEvent(d.id, { kind: 'talk', body: talkSentence(channel, first, note), tempBefore: before, tempAfter: end, createdBy: actor });
    for (const r of results) {
      await store.addEvent(d.id, { kind: 'play_used', playId: r.playId, moment: r.moment, tempBefore: r.tempBefore, tempAfter: r.tempAfter, createdBy: actor });
      await useCoachStore.getState().recordResult(r.playId, r.cooled);
    }
  };
  const endForSafety = async () => {
    endTalk();
    if (d.temperature !== 'hostile') await store.setTemperature(d.id, 'hostile', actor);
    await store.addEvent(d.id, { kind: 'note', body: SAFETY_NOTE, createdBy: actor });
  };

  const openTrade = async () => {
    if (d.step !== 'trade') { const gate = await store.setStep(d.id, 'trade', actor); if (!gate.ok) return; }
    setTradeOpen(true);
  };
  const saveTrade = async (drafts: AgreedDraft[], review: boolean) => {
    if (!(await store.saveAgreedTerms(d.id, drafts))) return;
    setTradeOpen(false);
    if (review) await store.setStep(d.id, 'agreement', actor);
  };
  const backToTerms = async () => { await store.setStep(d.id, 'trade', actor); setTradeOpen(true); };
  const draftOffer = () => useLetterStore.getState().addLetter({
    templateId: '', templateName: 'Mediation offer', recipient: owner?.displayName || `Unit ${unit}`, unitNumber: unit, subject: `A next step on ${what}`,
    body: MEDIATION_OFFER, status: 'draft', sentDate: '', sentVia: 'In-app and email', createdBy: snap.viewer.name, caseId: d.caseId ?? null,
  });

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
    ] : d.step === 'closed'
      ? [{ label: 'Reopen at trading terms', onSelect: () => { void store.reopenAtTrade(d.id, actor); } }]
      : [{ label: 'Reopen', onSelect: () => { void store.reopenDispute(d.id, actor); } }]),
  ];

  if (talking) {
    return (
      <div data-page="ux2-boardroom-dispute" className="flex flex-col gap-5">
        <TalkMode
          dispute={d} plays={coachPlays} values={slots} ownerFirst={first} unit={unit} channel={channel}
          onTemperature={t => { void store.setTemperature(d.id, t, actor); }} onBack={endTalk}
          onSave={(end, note, results) => { void saveTalk(end, note, results); }} onSafetyEnd={() => { void endForSafety(); }}
          onAddPlay={input => { void useCoachStore.getState().addOwnPlay(input); }}
          onHear={d.step === 'hear' && owner ? () => { endTalk(); openSide(owner); } : undefined}
        />
      </div>
    );
  }

  return (
    <div data-page="ux2-boardroom-dispute" className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-ux2-muted">
          <button type="button" onClick={onBack} className="font-semibold text-ux2-teal hover:underline">Current Actions</button>
          {d.caseId && <><span>/</span><button type="button" onClick={() => onOpenCase(d.caseId!)} className="font-semibold text-ux2-teal hover:underline">{caseLabel(d.caseId, c?.title)}</button></>}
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
        {!open ? (
          <p className="m-0 text-sm">{byAgreement
            ? missed ? `A promise was missed on the Unit ${unit} agreement. Reopen at trading terms if it needs another conversation.` : 'Resolved by agreement. The promises are below.'
            : 'This dispute is closed. Reopen it from the menu if the conversation starts again.'}</p>
        ) : iSign ? (
          <>
            <p className="m-0 text-base font-semibold">Sign the agreement with Unit {unit}.</p>
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setSigning(true)}>Read and sign</Button>
          </>
        ) : !drives ? <p className="m-0 text-sm">{lead?.name ?? 'Someone else'} is leading this. You can read it; only the lead moves it forward.</p> : (
          <>
            <p className="m-0 text-base font-semibold">{move.kind === 'build' && !tradeGate.ok ? tradeGate.reason : move.sentence}</p>
            {move.kind === 'send_note' && (
              <div className="flex flex-wrap items-center gap-3">
                <LinkButton to="/boardroom?tab=outbox" variant="ghost" size="sm">Open the draft</LinkButton>
                <button type="button" onClick={() => { void store.setStep(d.id, 'hear', actor); }} className="text-sm font-semibold text-white underline">It is sent</button>
              </div>
            )}
            {move.kind === 'hear_owner' && <Button variant="ghost" size="sm" className="self-start" onClick={() => openSide(owner)}>Write down what they said</Button>}
            {move.kind === 'hear_board' && <Button variant="ghost" size="sm" className="self-start" onClick={() => openSide(board)}>Write down the board's side</Button>}
            {(move.kind === 'write_summary' || move.kind === 'fix_summary') && !summaryOpen && <Button variant="ghost" size="sm" className="self-start" onClick={() => { setSummaryOpen(true); setSentNote(null); }}>Write the summary</Button>}
            {move.kind === 'await_confirm' && (
              <p className="m-0 text-sm">
                {owner?.summarySentAt ? `Answer by ${dayLabel(addDays(owner.summarySentAt.slice(0, 10), 2))}. ` : ''}
                {!summaryOpen && <button type="button" onClick={() => setSummaryOpen(true)} className="font-semibold text-white underline">Change it and resend</button>}
              </p>
            )}
            {move.kind === 'build' && tradeGate.ok && !tradeOpen && <Button variant="ghost" size="sm" className="self-start" onClick={() => { void openTrade(); }}>Build the agreement</Button>}
            {move.kind === 'await_signatures' && sigState && <p className="m-0 text-sm">{sigState.owner ? `${first} has signed.` : `${first} has not signed yet.`} {sigState.board.length} of {agreement?.boardSignaturesRequired} board members have signed.</p>}
            {(d.step === 'hear' || d.step === 'confirm' || d.step === 'trade') && <StartTalk initial={channel} onStart={startTalk} onDark />}
            {sentNote && !sigState?.owner && (
              <p role="status" className="m-0 text-sm">
                {sentNote}{' '}
                {mailto && lastNotice && <a href={mailto(lastNotice.subject, lastNotice.body)} className="font-semibold text-white underline">Open in email</a>}
              </p>
            )}
          </>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          {(d.step === 'agreement' || byAgreement) && (
            <AgreementCard
              className="order-1" owner={owner} unit={unit} terms={terms} agreement={byAgreement ? signed : agreement} signatures={signatures} roster={roster} me={me}
              drives={drives && open} ownerCanSign={inApp} signing={signing} onSigning={setSigning}
              onSend={(body, hash, ids) => { void store.sendAgreement(d.id, body, hash, ids, { actor: actorOf, what }).then(a => { if (a) setSentNote(inApp ? `Logged in the Outbox. The app does not email one unit, so let ${first} know it is waiting under My Unit.` : `${first} does not sign in the app. Print it, then record the signed paper copy.`); }); }}
              onBack={() => { void backToTerms(); }}
              onVoid={() => { if (agreement) void store.voidAgreement(agreement.id, actor).then(() => setTradeOpen(true)); }}
              onSign={(typed, hash) => (agreement && me ? store.signAsBoard(agreement.id, me, typed, hash, actorOf) : Promise.resolve({ ok: false as const, error: 'failed' as const }))}
              onPaper={(typed, file) => { if (agreement) void store.recordPaperSignature(agreement.id, typed, file, actorOf); }}
            />
          )}
          {byAgreement && (
            <PromisesCard
              className="order-1" rows={promises} who={r => whoLabel(r.term, owner)}
              canMark={r => r.term.termType !== 'payment_plan' && (drives || (!!me && r.term.ownerUserId === me.id))}
              canReopen={drives && (missed || notHolding(d))} reopenWhy={missed ? 'A promise was missed.' : 'One side says it is not holding.'}
              onDone={(id, proof) => { void store.markTermDone(id, proof, actorOf); }} onReopen={() => { void store.reopenAtTrade(d.id, actor); }}
            />
          )}
          {byAgreement && checkinDue(d, today) && (
            <CheckinForm className="order-1" what={what} ownerFirst={first} mine={d.checkin?.board} theirs={d.checkin?.owner} onAnswer={(holding, note) => { void store.recordCheckin(d.id, 'board', holding, note); }} />
          )}
          <SidesCard
            className="order-1" dispute={d} parties={parties} editing={editingSide} onEdit={setEditingSide} onSave={(p, v) => { void saveSide(p, v); }}
            notQuiteOn={notQuite.slice(-1)[0]?.createdAt ?? null}
            top={summaryOpen && owner && open && drives ? (
              <SendSummaryForm
                owner={owner} lead={lead ?? me ?? { name: snap.viewer.name, title: '' }} today={today} inApp={inApp} onCancel={() => setSummaryOpen(false)}
                onSend={lines => { void store.sendSummary(owner.id, lines, { actor: actorOf, what }).then(ok => { if (ok) { setSummaryOpen(false); setSentNote(`Logged in the Outbox. The app does not email one unit, so let ${first} know it is waiting under My Unit.`); } }); }}
                onByHand={(lines, ok, said) => { setSummaryOpen(false); void store.recordAnswerByHand(owner.id, lines, ok, said, actor); }}
              />
            ) : undefined}
          />
          <TermsCard
            className="order-2" terms={terms} suggestions={termSuggestions(d.disputeType, c, unitCount)} onSave={t => { void store.saveTerm(d.id, t); }} onRemove={id => { void store.removeTerm(id); }} onKeep={list => { void keep(list); }}
            top={tradeOpen && open && drives && d.step === 'trade' ? (
              <TradeForm owner={owner} terms={terms} roster={roster} unit={unit} fees={fees} invoices={openInvoices} defaultInvoiceId={linkedInvoice} onSave={(drafts, review) => { void saveTrade(drafts, review); }} onClose={() => setTradeOpen(false)} />
            ) : undefined}
          />
          <UnknownsCard className="order-3" unknowns={d.unknowns} suggestions={unknownSuggestions(d.disputeType)} onSave={next => { void store.saveUnknowns(d.id, next); }} />
          <TimelineCard className="order-8" dispute={d} events={events} comms={c?.comms ?? []} onAddNote={text => { void store.addEvent(d.id, { kind: 'note', body: text, createdBy: actor }); }} />
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          {open && <CoachSlot className="-order-1" dispute={d} values={slots} ownerFirst={first} canTalk={drives} onStartTalk={startTalk} onSafetyEnd={() => { void endForSafety(); }} />}
          <GroundRulesCard className="order-5" rules={d.groundRules} onSave={rules => { void store.saveGroundRules(d.id, rules); }} />
          <StallCard className="order-6" offer={offerMediator} drafted={offerDrafted} onDraft={draftOffer} />
          <OwnerSeesCard className="order-7" line={ownerLine} inApp={inApp} />
        </div>
      </div>
      {open && !d.leadUserId && <p className="m-0 text-xs text-ux2-muted">Nobody on the board leads this yet. Until there is a neutral lead, any board member can keep it moving.</p>}
    </div>
  );
}
