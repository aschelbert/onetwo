import { caseLabel } from '../caseLabel';
import { useEffect, useMemo, useState } from 'react';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useLetterStore } from '@/store/useLetterStore';
import { INVITE_TEMPLATE, useMediationStore } from '@/store/useMediationStore';
import { analyzeGaps } from '@/lib/mediation/gaps';
import { draftDecision } from '@/lib/mediation/draftDecision';
import { responseState, type LineEdit } from '@/lib/mediation/responses';
import type { Dispute } from '@/types/disputes';
import type { MediationParty, PartyResponse } from '@/types/mediation';
import { Button, Card, Chip, Inner, LinkButton, SectionLabel, Why } from '../../components';
import { dayLabel } from '../../home/calendar';
import type { BoardRoomSnapshot } from '../metrics';
import type { LeadMember } from '../disputes/leads';
import { agreementFile, agreementHtml, closeRecord, unitOf } from './agreement';
import { nextFor, partyFirstName, STAGE_LABEL, stageOf } from './stage';
import GapsCard from './parts/GapsCard';
import WordsCard from './parts/WordsCard';
import DecisionCard from './parts/DecisionCard';
import ReleaseCard from './parts/ReleaseCard';
import ResponsesCard from './parts/ResponsesCard';
import CloseCard from './parts/CloseCard';
import EnterByHandForm from './parts/EnterByHandForm';

const TEXT_BUTTON = 'text-left text-sm font-semibold text-white underline';

/**
 * The mediation view: one page beside the action, for the mediator only.
 * Both sealed submissions side by side once both are in, the decision, what
 * to share, the release to both at once, their answers, and the close.
 */
export default function MediationFrame({ snap, dispute: d, me, onBack, onOpenCase }: {
  snap: BoardRoomSnapshot; dispute: Dispute; me: LeadMember; onBack: () => void; onOpenCase: (id: string) => void;
}) {
  const store = useMediationStore();
  const room = store.rooms[d.id];
  const letters = useLetterStore(s => s.letters);
  const [entering, setEntering] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const [reviseLineId, setReviseLineId] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { void useMediationStore.getState().loadRoom(d.id); }, [d.id]);

  const stage = stageOf(d);
  // Both invitation drafts sent from the Outbox: the same as pressing "They are sent".
  const invitesSent = useMemo(() => {
    const mine = letters.filter(l => l.templateName === INVITE_TEMPLATE && !!d.caseId && l.caseId === d.caseId);
    return mine.length >= 2 && mine.every(l => l.status === 'sent');
  }, [letters, d.caseId]);
  useEffect(() => { if (stage === 'inviting' && invitesSent) void useMediationStore.getState().markInvited(d.id); }, [stage, invitesSent, d.id]);

  const parties = room?.parties ?? [];
  const [a, b] = parties as (MediationParty | undefined)[];
  const submissions = room?.submissions ?? [];
  const allIn = parties.length >= 2 && parties.every(p => submissions.some(s => s.partyId === p.id && s.submittedAt));
  const decision = useMemo(() => (room?.decisions ?? []).slice().sort((x, y) => y.version - x.version)[0] ?? null, [room?.decisions]);
  const lines = useMemo(() => (room?.lines ?? []).filter(l => l.decisionId === decision?.id).sort((x, y) => x.sortOrder - y.sortOrder), [room?.lines, decision?.id]);
  const responses = room?.responses ?? [];
  const gaps = useMemo(() => {
    if (!allIn || !a || !b || !room) return [];
    const of = (p: MediationParty) => submissions.find(s => s.partyId === p.id)?.rankings ?? [];
    return analyzeGaps(room.issues.filter(i => !i.addedByPartyId), of(a), of(b));
  }, [allIn, a, b, room, submissions]);

  const c = snap.cases.find(x => x.id === d.caseId);
  const names = a && b ? `${partyFirstName(a)} and ${partyFirstName(b)}` : 'both owners';
  const next = nextFor(d, parties, submissions, decision, responses, snap.today);
  const rs = decision && decision.status === 'released' ? responseState(decision, responses, parties) : null;
  const by = snap.viewer.name;

  const start = async () => { if (a && b) await store.saveDraft(d.id, draftDecision(gaps, { a, b }), me.id); };
  const toDecision = () => setTimeout(() => document.getElementById('mediation-decision')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0);
  const revise = async (edit: LineEdit) => { if (decision && await store.revise(decision.id, edit, by)) { setReviseLineId(null); setSaid(`Version ${decision.version + 1} is with ${names}. Both answer again.`); } };
  const keep = async (r: PartyResponse, note: string) => { if (await store.keepAsWritten(d.id, r.id, note)) store.draftNote(d.id, r.partyId, 'kept', by); };
  const closeResolved = async () => {
    if (!decision || !room || busy) return;
    setBusy(true);
    const record = closeRecord(room.decisions, responses, parties);
    if (await store.finish(d.id, 'resolved', by)) {
      // Filed under each unit's documents, where that owner can read it.
      const html = agreementHtml({ title: d.title, mediatorName: me.name, closedOn: snap.today, parties, decision, lines, record });
      for (const p of parties) {
        if (p.unitNumber) await useFinancialStore.getState().uploadDocument(p.unitNumber, agreementFile(html), 'mediation_agreement', true, snap.viewer.id, by);
      }
    }
    setBusy(false);
  };

  return (
    <div data-page="ux2-boardroom-mediation" className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-ux2-muted">
          <button type="button" onClick={onBack} className="font-semibold text-ux2-teal hover:underline">Current Actions</button>
          {d.caseId && <><span>/</span><button type="button" onClick={() => onOpenCase(d.caseId!)} className="font-semibold text-ux2-teal hover:underline">{caseLabel(d.caseId, c?.title)}</button></>}
          <span>/</span><span className="text-ux2-ink">Mediation</span>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] text-ux2-ink">{d.title}</h1>
            <p className="text-sm text-ux2-muted">{[...parties.map(p => `${p.displayName}${p.unitNumber ? `, Unit ${p.unitNumber}` : ''}`), 'mediated by you'].join(' · ')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={stage === 'closed' ? 'sage' : 'navy'}>{STAGE_LABEL[stage]}</Chip>
            {stage !== 'closed' && c?.status === 'on-hold' && <Chip tone="amber">Action on hold</Chip>}
          </div>
        </div>
        <Inner className="text-[13px] text-ux2-muted">Mediator view. Only you see both sides. Nothing is shared until you release it.</Inner>
        {store.error && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{store.error}</p>}
      </header>

      {stage !== 'closed' && (
        <Card tone="navy" aria-label="Next">
          <SectionLabel className="text-white/75">Next</SectionLabel>
          <p className="m-0 text-base font-semibold">{next.sentence}</p>
          {next.kind === 'send_invites' && (
            <div className="flex flex-wrap items-center gap-3">
              <LinkButton to="/boardroom?tab=outbox" variant="ghost" size="sm">Open the drafts</LinkButton>
              <button type="button" onClick={() => { void store.markInvited(d.id); }} className={TEXT_BUTTON}>They are sent</button>
            </div>
          )}
          {next.kind === 'waiting_one' && next.waitingOn[0] && (
            <button type="button" onClick={() => { store.draftNote(d.id, next.waitingOn[0].id, 'reminder', by); setSaid(`A reminder to ${partyFirstName(next.waitingOn[0])} is in the Outbox as a draft.`); }} className={`${TEXT_BUTTON} self-start`}>Draft a reminder</button>
          )}
          {(next.kind === 'overdue' || next.kind === 'stuck') && !withdrawing && (
            <div className="flex flex-col gap-2 md:flex-row">
              {next.kind === 'overdue' && d.submitBy && <Button variant="ghost" size="sm" onClick={() => { void store.extendDeadline(d.id, d.submitBy!, snap.today); }}>Give 5 more days</Button>}
              <Button variant="ghost" size="sm" onClick={() => setWithdrawing(true)}>Close without a decision</Button>
            </div>
          )}
          {withdrawing && (
            <div role="group" aria-label="Close without a decision" className="flex flex-col gap-2 rounded-[14px] bg-white px-3.5 py-3 text-sm text-ux2-ink">
              <span>Close this without a decision? A neutral note to {names} is left in the Outbox as a draft, and the action comes off hold. Nothing either of them wrote is shared.</span>
              <div className="flex flex-col gap-2 md:flex-row">
                <Button size="sm" variant="danger" onClick={() => { setWithdrawing(false); void store.finish(d.id, 'withdrawn', by); }}>Close it and draft the note to {names}</Button>
                <Button size="sm" variant="ghost" onClick={() => setWithdrawing(false)}>Keep it open</Button>
              </div>
            </div>
          )}
          {next.kind === 'decide' && <Button variant="ghost" size="sm" className="self-start" onClick={() => { if (!decision) void start(); toDecision(); }}>Start the decision</Button>}
          {(stage === 'inviting' || stage === 'submitting') && !entering && next.waitingOn.length > 0 && (
            <div className="flex flex-col items-start gap-1.5">
              {next.waitingOn.map(p => <button key={p.id} type="button" onClick={() => setEntering(p.id)} className={TEXT_BUTTON}>Enter {partyFirstName(p)}'s answers for them</button>)}
            </div>
          )}
          {said && <p role="status" className="m-0 text-sm text-white/85">{said}</p>}
        </Card>
      )}

      {entering && room && parties.some(p => p.id === entering) && (
        <EnterByHandForm
          key={entering}
          party={parties.find(p => p.id === entering)!}
          issues={room.issues.filter(i => !i.addedByPartyId || i.addedByPartyId === entering)}
          existing={submissions.find(s => s.partyId === entering)}
          error={store.error}
          onCancel={() => setEntering(null)}
          onSave={v => { void store.enterSubmission(d.id, entering, v, me.id).then(ok => { if (ok) setEntering(null); }); }}
        />
      )}

      {!room ? <p className="m-0 text-sm text-ux2-muted">Opening the mediation.</p> : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            {allIn && a && b ? (
              <>
                <GapsCard gaps={gaps} a={a} b={b} added={room.issues.filter(i => !!i.addedByPartyId)} />
                <WordsCard parties={parties} submissions={submissions} onAsk={stage === 'closed' ? undefined : p => { store.draftNote(d.id, p.id, 'question', by); setSaid(`A question to ${partyFirstName(p)} is in the Outbox as a draft.`); }} />
              </>
            ) : (
              <Card tone="white" aria-label="Who has answered">
                <SectionLabel>Who has answered</SectionLabel>
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm text-ux2-ink">
                  {parties.map(p => {
                    const s = submissions.find(x => x.partyId === p.id && x.submittedAt);
                    return <li key={p.id} data-answered={p.id}>{p.displayName || unitOf(p)}{p.unitNumber ? `, Unit ${p.unitNumber}` : ''}: {s ? `answered ${dayLabel(s.submittedAt!.slice(0, 10))}` : 'not yet'}</li>;
                  })}
                </ul>
                <Why>Hidden until both have answered, so the first to answer does not shape how you read the second.</Why>
              </Card>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <DecisionCard
              disputeId={d.id} parties={parties} decision={decision} lines={lines} names={names} canStart={allIn && stage !== 'closed'}
              reviseLineId={reviseLineId} onStart={() => { void start(); }} onRevise={edit => { void revise(edit); }} onCancelRevise={() => setReviseLineId(null)}
            />
            {decision?.status === 'draft' && stage !== 'closed' && (
              <ReleaseCard decision={decision} lines={lines} parties={parties} submissions={submissions} names={names} onRelease={() => { void store.release(decision.id, by); }} />
            )}
            {decision && decision.status !== 'draft' && (
              <ResponsesCard
                decision={decision} lines={lines} parties={parties} responses={responses} suggestEscalation={!!rs?.suggestEscalation}
                revising={reviseLineId} onRevise={id => { setReviseLineId(id); toDecision(); }} onKeep={(r, note) => { void keep(r, note); }}
              />
            )}
            {stage === 'closed' && (room.checkins ?? []).length > 0 && (
              <Card tone="white" aria-label="A month on">
                <SectionLabel>A month on · only you see this</SectionLabel>
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm text-ux2-ink">
                  {(room.checkins ?? []).map(k => {
                    const p = parties.find(x => x.id === k.partyId);
                    return <li key={k.partyId} data-checkin={k.partyId}>{p ? partyFirstName(p) : 'An owner'}: {k.holding ? 'it is working.' : `not really. ${k.note}`}</li>;
                  })}
                </ul>
              </Card>
            )}
            {next.kind === 'ready_to_close' && room && (
              <CloseCard parties={parties} lines={lines} record={closeRecord(room.decisions, responses, parties)} busy={busy} error={store.error} onClose={() => { void closeResolved(); }} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
