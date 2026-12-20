import { create } from 'zustand';
import { supabase, isBackendEnabled, getActiveTenantId, logDbError } from '@/lib/supabase';
import { generateLocalId } from '@/lib/generateId';
import { canEnterStep, openingStep, type GateResult } from '@/lib/disputes/gates';
import { useIssuesStore } from './useIssuesStore';
import { useLetterStore } from './useLetterStore';
import { useFinancialStore } from './useFinancialStore';
import { useMeetingsStore } from './useMeetingsStore';
import { isFeePaused } from '@/ux2/boardroom/disputes/feePause';
import { coolingNote, DEFAULT_GROUND_RULES, firstName, HOLD_REASON, whatOf } from '@/ux2/boardroom/disputes/defaults';
import { agreementHtml, signatureState, signRefusal } from '@/ux2/boardroom/disputes/agreement';
import { followThrough } from '@/ux2/boardroom/disputes/followThrough';
import { itemsOf, newItemId } from '@/ux2/community/meetingRecord';
import { theTitle, type LeadMember, type TenantUserRow } from '@/ux2/boardroom/disputes/leads';
import type { CaseTrackerCase } from '@/types/issues';
import type {
  AgreementLine, Dispute, DisputeAgreement, DisputeCheckin, DisputeEvent, DisputeEventKind, DisputeOrigin, DisputeParty, DisputeSide,
  DisputeSignature, DisputeStep, DisputeTerm, DisputeTermData, DisputeTermType, DisputeTrack, DisputeUnknown, PaymentPlan, Temperature,
} from '@/types/disputes';

// Disputes (Common Ground). Board Room reads this: the flag form on an action
// and the dispute view. Only board members can read or write these tables, so
// for anyone else loading simply comes back empty.
//
// Kept in memory only. What people said in a dispute should not sit in the
// browser's storage after they close the tab.

type Row = Record<string, unknown>;
const str = (v: unknown) => (v as string | null) ?? null;

export function rowToDispute(r: Row): Dispute {
  const unknowns = Array.isArray(r.unknowns) ? (r.unknowns as Row[]) : [];
  return {
    id: r.id as string,
    caseId: str(r.case_id),
    title: (r.title as string) || '',
    track: r.track as DisputeTrack,
    origin: r.origin as DisputeOrigin,
    originRef: str(r.origin_ref),
    disputeType: (r.dispute_type as string) || 'any',
    unitNumber: str(r.unit_number),
    temperature: r.temperature as Temperature,
    step: r.step as DisputeStep,
    status: r.status as Dispute['status'],
    leadUserId: str(r.lead_user_id),
    leadRole: str(r.lead_role),
    openedBy: str(r.opened_by),
    feesPaused: !!r.fees_paused,
    legalRef: str(r.legal_ref),
    unknowns: unknowns.map((u): DisputeUnknown => ({
      question: (u.question as string) || '',
      askWhom: (u.ask_whom as string) || '',
      answeredAt: str(u.answered_at),
      answer: (u.answer as string) || '',
    })),
    groundRules: Array.isArray(r.ground_rules) ? (r.ground_rules as string[]) : [],
    openedAt: r.opened_at as string,
    closedAt: str(r.closed_at),
    submitBy: str(r.submit_by),
    decideBy: str(r.decide_by),
    invitedAt: str(r.invited_at),
    checkinOn: str(r.checkin_on),
    checkin: (r.checkin && typeof r.checkin === 'object' ? r.checkin : {}) as DisputeCheckin,
  };
}

function rowToAgreement(r: Row): DisputeAgreement {
  return {
    id: r.id as string, disputeId: r.dispute_id as string, version: (r.version as number) ?? 1, status: r.status as DisputeAgreement['status'],
    body: Array.isArray(r.body) ? (r.body as AgreementLine[]) : [], bodyHash: (r.body_hash as string) || '',
    boardSignaturesRequired: (r.board_signatures_required as number) ?? 2, boardSigners: Array.isArray(r.board_signers) ? (r.board_signers as string[]) : [],
    sentAt: str(r.sent_at), signedAt: str(r.signed_at), filedRef: str(r.filed_ref), createdBy: str(r.created_by),
  };
}

function rowToSignature(r: Row): DisputeSignature {
  return {
    id: r.id as string, agreementId: r.agreement_id as string, disputeId: r.dispute_id as string, signerKind: r.signer_kind as 'owner' | 'board',
    partyId: str(r.party_id), tenantUserId: str(r.tenant_user_id), typedName: (r.typed_name as string) || '', bodyHash: (r.body_hash as string) || '',
    onPaper: !!r.on_paper, signedAt: r.signed_at as string,
  };
}

function rowToPlan(r: Row): PaymentPlan {
  return {
    id: r.id as string, unitNumber: (r.unit_number as string) || '', disputeId: str(r.dispute_id), invoiceId: str(r.invoice_id),
    total: Number(r.total) || 0, months: Number(r.months) || 1, amount: Number(r.amount) || 0, startsOn: r.starts_on as string, endsOn: r.ends_on as string,
    status: r.status as PaymentPlan['status'], createdAt: (r.created_at as string) || '',
  };
}

function rowToParty(r: Row): DisputeParty {
  return {
    id: r.id as string,
    disputeId: r.dispute_id as string,
    side: r.side as DisputeSide,
    tenantUserId: str(r.tenant_user_id),
    unitNumber: str(r.unit_number),
    displayName: (r.display_name as string) || '',
    positionText: (r.position_text as string) || '',
    interests: Array.isArray(r.interests) ? (r.interests as string[]) : [],
    summaryText: str(r.summary_text),
    summarySentAt: str(r.summary_sent_at),
    confirmedAt: str(r.confirmed_at),
    correctionText: str(r.correction_text),
  };
}

function rowToTerm(r: Row): DisputeTerm {
  return {
    id: r.id as string,
    disputeId: r.dispute_id as string,
    kind: r.kind as DisputeTerm['kind'],
    body: (r.body as string) || '',
    ownerSide: (r.owner_side as DisputeSide | null) ?? null,
    ownerUserId: str(r.owner_user_id),
    ownerRole: str(r.owner_role),
    dueOn: str(r.due_on),
    status: r.status as DisputeTerm['status'],
    sortOrder: (r.sort_order as number) ?? 0,
    termType: ((r.term_type as DisputeTermType | null) ?? 'other'),
    data: (r.data && typeof r.data === 'object' ? r.data : {}) as DisputeTermData,
    doneAt: str(r.done_at),
    proofRef: str(r.proof_ref),
  };
}

function rowToEvent(r: Row): DisputeEvent {
  return {
    id: r.id as string,
    disputeId: r.dispute_id as string,
    kind: r.kind as DisputeEventKind,
    body: (r.body as string) || '',
    tempBefore: (r.temp_before as Temperature | null) ?? null,
    tempAfter: (r.temp_after as Temperature | null) ?? null,
    playId: str(r.play_id),
    moment: str(r.moment),
    createdBy: str(r.created_by),
    createdAt: r.created_at as string,
  };
}

export interface NewDispute {
  title: string;
  temperature: Temperature;
  caseId?: string | null;
  track?: DisputeTrack;
  origin?: DisputeOrigin;
  originRef?: string | null;
  disputeType?: string;
  unitNumber?: string | null;
  leadUserId?: string | null;
  leadRole?: string | null;
  /** tenant_users.id of the person flagging it. */
  openedBy?: string | null;
  parties?: Array<Pick<DisputeParty, 'side' | 'displayName'> & Partial<Pick<DisputeParty, 'tenantUserId' | 'unitNumber' | 'positionText'>>>;
}

export interface NewDisputeEvent {
  kind: DisputeEventKind;
  body?: string;
  tempBefore?: Temperature | null;
  tempAfter?: Temperature | null;
  playId?: string | null;
  moment?: string | null;
  createdBy?: string | null;
}

/** What the flag form hands over. The form has already worked out the title, the lead and the wording. */
export interface FlagInput {
  c: CaseTrackerCase;
  title: string;
  /** What is in dispute, in a few words, for the notes this writes. */
  what: string;
  unitNumber: string;
  ownerName: string;
  origin: DisputeOrigin;
  originRef?: string | null;
  disputeType: string;
  temperature: Temperature;
  /** The neutral lead; none when nobody on the board is neutral. */
  lead: LeadMember | null;
  /** tenant_users.id of the person flagging it, when they are on the board list. */
  openedBy: string | null;
  /** The name of the person flagging it, for the action's record. */
  openerName: string;
  /** Whether a late fee would otherwise post on the disputed charge; decides the wording of the note. */
  lateFeesApply: boolean;
}

export type CloseHow = 'resolved' | 'mistake';

/** A traded term as the trade form hands it over. */
export interface AgreedDraft {
  body: string;
  termType: Exclude<DisputeTermType, 'held'>;
  ownerSide: 'owner' | 'board';
  /** tenant_users.id of the board member who owns it; null for the owner. */
  ownerUserId: string | null;
  /** The board title shown in the agreement. */
  ownerRole: string | null;
  dueOn: string | null;
  data: DisputeTermData;
}

/** Who is acting, for the things a signature or a filing records. */
export interface Actor { id: string | null; userId: string | null; name: string }
export type SignResult = { ok: true } | { ok: false; error: 'changed' | 'name' | 'failed' };

interface DisputesState {
  /** The board as `tenant_users` has it, on a live building. Who can lead is worked out from this. */
  roster: TenantUserRow[];
  /** True once the board list has been read. Until then nobody can be named lead. */
  rosterReady: boolean;
  /** Everything the flag form sets in motion: the dispute, the hold on the action, the note, the draft. */
  flagDispute: (input: FlagInput) => Promise<Dispute | null>;
  /** What one side said and what matters underneath. */
  saveParty: (partyId: string, patch: Pick<DisputeParty, 'positionText' | 'interests'>) => Promise<void>;
  /** Adds a term, or changes one when `id` is given. */
  saveTerm: (disputeId: string, term: { id?: string; kind: DisputeTerm['kind']; body: string }) => Promise<DisputeTerm | null>;
  removeTerm: (termId: string) => Promise<void>;
  saveUnknowns: (disputeId: string, unknowns: DisputeUnknown[]) => Promise<void>;
  saveGroundRules: (disputeId: string, rules: string[]) => Promise<void>;
  changeLead: (disputeId: string, lead: LeadMember, actorId?: string | null) => Promise<void>;
  /** Closes without an agreement. Lifts the fee pause, and the hold on the action when this dispute placed it. */
  closeDispute: (disputeId: string, how: CloseHow, reason: string, actorId?: string | null) => Promise<void>;
  reopenDispute: (disputeId: string, actorId?: string | null) => Promise<void>;
  agreements: DisputeAgreement[];
  signatures: DisputeSignature[];
  plans: PaymentPlan[];
  /** Puts the summary in front of the owner and logs the notice. Nothing else reaches them. */
  sendSummary: (partyId: string, lines: string[], o: { actor: Actor; what: string }) => Promise<boolean>;
  /** The lead read the lines out loud and records the answer. */
  recordAnswerByHand: (partyId: string, lines: string[], ok: boolean, correction: string, actorId?: string | null, by?: 'lead' | 'owner') => Promise<void>;
  /** Replaces the agreed terms: every "Not up for trade" line as held, then the traded ones. */
  saveAgreedTerms: (disputeId: string, drafts: AgreedDraft[]) => Promise<boolean>;
  sendAgreement: (disputeId: string, body: AgreementLine[], bodyHash: string, signerIds: string[], o: { actor: Actor; what: string }) => Promise<DisputeAgreement | null>;
  /** Changing the terms cancels the signatures so far. */
  voidAgreement: (agreementId: string, actorId?: string | null) => Promise<void>;
  signAsBoard: (agreementId: string, signer: Pick<LeadMember, 'id' | 'name' | 'title'>, typedName: string, bodyHash: string, actor: Actor) => Promise<SignResult>;
  /** The owner's signature, where the owner signs on this device (the demo building). */
  signAsOwner: (agreementId: string, typedName: string, bodyHash: string) => Promise<SignResult>;
  recordPaperSignature: (agreementId: string, typedName: string, file: File | null, actor: Actor) => Promise<SignResult>;
  /** Runs once, when the owner and the board members asked have all signed these exact lines. */
  completeAgreement: (agreementId: string, actor: Actor) => Promise<boolean>;
  markTermDone: (termId: string, proof: File | null, actor: Actor) => Promise<void>;
  reopenAtTrade: (disputeId: string, actorId?: string | null) => Promise<void>;
  recordCheckin: (disputeId: string, side: 'owner' | 'board', holding: boolean, note: string) => Promise<void>;
  disputes: Dispute[];
  parties: DisputeParty[];
  terms: DisputeTerm[];
  events: DisputeEvent[];
  /** Why the last save did not reach the database, when it did not. */
  saveError: string | null;
  loadFromDb: (tenantId: string) => Promise<void>;
  /** Opens a dispute at the step its temperature calls for and records that it was flagged. */
  createDispute: (d: NewDispute) => Promise<Dispute | null>;
  /** Changes how heated things are and records the change on the timeline. */
  setTemperature: (disputeId: string, temperature: Temperature, actorId?: string | null) => Promise<void>;
  /** Moves to a step if the gate allows it; otherwise changes nothing and says why. */
  setStep: (disputeId: string, step: DisputeStep, actorId?: string | null) => Promise<GateResult>;
  addEvent: (disputeId: string, e: NewDisputeEvent) => Promise<DisputeEvent | null>;
}

const isLocal = (id: string) => id.startsWith('dsp-');

/** Dispute fields to their columns, for the ones this store updates in place. */
function disputePatchToRow(patch: Partial<Dispute>): Row {
  const row: Row = {};
  if (patch.feesPaused !== undefined) row.fees_paused = patch.feesPaused;
  if (patch.legalRef !== undefined) row.legal_ref = patch.legalRef;
  if (patch.groundRules !== undefined) row.ground_rules = patch.groundRules;
  if (patch.unknowns !== undefined) row.unknowns = patch.unknowns.map(u => ({ question: u.question, ask_whom: u.askWhom, answered_at: u.answeredAt, answer: u.answer }));
  if (patch.leadUserId !== undefined) row.lead_user_id = patch.leadUserId;
  if (patch.leadRole !== undefined) row.lead_role = patch.leadRole;
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.closedAt !== undefined) row.closed_at = patch.closedAt;
  if (patch.step !== undefined) row.step = patch.step;
  if (patch.checkinOn !== undefined) row.checkin_on = patch.checkinOn;
  if (patch.checkin !== undefined) row.checkin = patch.checkin;
  return row;
}

/**
 * Whether a late fee on this invoice waits for an open dispute. The billing
 * and collections runs ask this; they never read the dispute screens.
 */
export function feePausedFor(unitNumber: string, invoiceId: string): boolean {
  const { disputes, plans } = useDisputesStore.getState();
  const active = plans.filter(p => p.status === 'active');
  if (!active.length && !disputes.some(d => d.status === 'open' && d.feesPaused)) return false;
  return isFeePaused(unitNumber, invoiceId, disputes, useIssuesStore.getState().cases, active, active.length ? useFinancialStore.getState().unitInvoices : []);
}
const SAVE_FAILED = 'That could not be saved. Check the connection and try again.';

export const useDisputesStore = create<DisputesState>()((set, get) => ({
  disputes: [],
  parties: [],
  terms: [],
  events: [],
  roster: [],
  rosterReady: !isBackendEnabled,
  agreements: [],
  signatures: [],
  plans: [],
  saveError: null,

  loadFromDb: async (tenantId) => {
    if (!supabase) return;
    const [d, p, t, e, tu] = await Promise.all([
      supabase.from('disputes').select('*').eq('tenant_id', tenantId).order('opened_at', { ascending: false }),
      supabase.from('dispute_parties').select('*').eq('tenant_id', tenantId),
      supabase.from('dispute_terms').select('*').eq('tenant_id', tenantId).order('sort_order'),
      supabase.from('dispute_events').select('*').eq('tenant_id', tenantId).order('created_at'),
      supabase.from('tenant_users').select('id, user_id, role, role_key, board_title, unit, name, email, status').eq('tenant_id', tenantId),
    ]);
    // The board list is read on its own: without it nobody can be named lead, but the disputes still load.
    if (tu.error) { logDbError('load board for disputes error:', tu.error); set({ rosterReady: true }); }
    else set({ roster: (tu.data || []) as TenantUserRow[], rosterReady: true });
    const failed = d.error || p.error || t.error || e.error;
    if (failed) { logDbError('load disputes error:', failed); return; }
    set({
      disputes: (d.data || []).map(rowToDispute),
      parties: (p.data || []).map(rowToParty),
      terms: (t.data || []).map(rowToTerm),
      events: (e.data || []).map(rowToEvent),
    });
    // Agreements arrive with their own tables. A building that does not have them yet still gets its disputes.
    const [a, g, pl] = await Promise.all([
      supabase.from('dispute_agreements').select('*').eq('tenant_id', tenantId).order('version'),
      supabase.from('dispute_signatures').select('*').eq('tenant_id', tenantId).order('signed_at'),
      supabase.from('payment_plans').select('*').eq('tenant_id', tenantId),
    ]);
    const late = a.error || g.error || pl.error;
    if (late) { logDbError('load dispute agreements error:', late); return; }
    set({ agreements: (a.data || []).map(rowToAgreement), signatures: (g.data || []).map(rowToSignature), plans: (pl.data || []).map(rowToPlan) });
  },

  createDispute: async (d) => {
    const step = openingStep(d.temperature);
    const tid = getActiveTenantId();

    if (!isBackendEnabled || !supabase || !tid) {
      // Demo mode: keep it in memory.
      const now = new Date().toISOString();
      const id = generateLocalId('dsp-');
      const dispute: Dispute = {
        id, caseId: d.caseId ?? null, title: d.title, track: d.track ?? 'board_party', origin: d.origin ?? 'other',
        originRef: d.originRef ?? null, disputeType: d.disputeType ?? 'any', unitNumber: d.unitNumber ?? null,
        temperature: d.temperature, step, status: 'open', leadUserId: d.leadUserId ?? null, leadRole: d.leadRole ?? null,
        openedBy: d.openedBy ?? null, feesPaused: false, legalRef: null, unknowns: [], groundRules: [], openedAt: now, closedAt: null,
      };
      const parties: DisputeParty[] = (d.parties ?? []).map(p => ({
        id: generateLocalId('dsp-'), disputeId: id, side: p.side, tenantUserId: p.tenantUserId ?? null,
        unitNumber: p.unitNumber ?? null, displayName: p.displayName, positionText: p.positionText ?? '', interests: [],
        summaryText: null, summarySentAt: null, confirmedAt: null, correctionText: null,
      }));
      set(s => ({ disputes: [dispute, ...s.disputes], parties: [...s.parties, ...parties], saveError: null }));
      await get().addEvent(id, { kind: 'flagged', tempAfter: d.temperature, createdBy: d.openedBy });
      return dispute;
    }

    const { data, error } = await supabase.from('disputes').insert({
      tenant_id: tid, case_id: d.caseId ?? null, title: d.title, track: d.track ?? 'board_party',
      origin: d.origin ?? 'other', origin_ref: d.originRef ?? null, dispute_type: d.disputeType ?? 'any',
      unit_number: d.unitNumber ?? null, temperature: d.temperature, step,
      lead_user_id: d.leadUserId ?? null, lead_role: d.leadRole ?? null, opened_by: d.openedBy ?? null,
    }).select().single();
    if (error || !data) {
      logDbError('create dispute error:', error);
      set({ saveError: SAVE_FAILED });
      return null;
    }
    const dispute = rowToDispute(data);
    set(s => ({ disputes: [dispute, ...s.disputes], saveError: null }));

    if (d.parties?.length) {
      const { data: rows, error: pErr } = await supabase.from('dispute_parties').insert(d.parties.map(p => ({
        tenant_id: tid, dispute_id: dispute.id, side: p.side, display_name: p.displayName,
        tenant_user_id: p.tenantUserId ?? null, unit_number: p.unitNumber ?? null, position_text: p.positionText ?? '',
      }))).select();
      if (pErr) { logDbError('create dispute parties error:', pErr); set({ saveError: SAVE_FAILED }); }
      else set(s => ({ parties: [...s.parties, ...(rows || []).map(rowToParty)] }));
    }
    await get().addEvent(dispute.id, { kind: 'flagged', tempAfter: d.temperature, createdBy: d.openedBy });
    return dispute;
  },

  setTemperature: async (disputeId, temperature, actorId) => {
    const before = get().disputes.find(x => x.id === disputeId);
    if (!before || before.temperature === temperature) return;
    set(s => ({ disputes: s.disputes.map(x => (x.id === disputeId ? { ...x, temperature } : x)), saveError: null }));
    if (supabase && !isLocal(disputeId)) {
      const { error } = await supabase.from('disputes').update({ temperature }).eq('id', disputeId);
      if (error) {
        logDbError('set dispute temperature error:', error);
        set(s => ({ disputes: s.disputes.map(x => (x.id === disputeId ? { ...x, temperature: before.temperature } : x)), saveError: SAVE_FAILED }));
        return;
      }
    }
    await get().addEvent(disputeId, { kind: 'temperature', tempBefore: before.temperature, tempAfter: temperature, createdBy: actorId });
  },

  setStep: async (disputeId, step, actorId) => {
    const s0 = get();
    const before = s0.disputes.find(x => x.id === disputeId);
    if (!before) return { ok: false, reason: 'That dispute could not be found.' };
    if (before.step === step) return { ok: true, reason: '' };
    const gate = canEnterStep(before, s0.parties.filter(p => p.disputeId === disputeId), step, s0.terms.filter(t => t.disputeId === disputeId));
    if (!gate.ok) return gate;

    const closing = step === 'closed';
    const patch: Partial<Dispute> = closing ? { step, closedAt: new Date().toISOString() } : { step };
    set(s => ({ disputes: s.disputes.map(x => (x.id === disputeId ? { ...x, ...patch } : x)), saveError: null }));
    if (supabase && !isLocal(disputeId)) {
      const { error } = await supabase.from('disputes')
        .update(closing ? { step, closed_at: patch.closedAt } : { step }).eq('id', disputeId);
      if (error) {
        logDbError('set dispute step error:', error);
        set(s => ({ disputes: s.disputes.map(x => (x.id === disputeId ? { ...x, step: before.step, closedAt: before.closedAt } : x)), saveError: SAVE_FAILED }));
        return { ok: false, reason: SAVE_FAILED };
      }
    }
    await get().addEvent(disputeId, { kind: closing ? 'closed' : 'step', body: `${before.step} → ${step}`, createdBy: actorId });
    return gate;
  },

  addEvent: async (disputeId, e) => {
    const tid = getActiveTenantId();
    if (!supabase || !tid || isLocal(disputeId)) {
      const event: DisputeEvent = {
        id: generateLocalId('dsp-'), disputeId, kind: e.kind, body: e.body ?? '', tempBefore: e.tempBefore ?? null,
        tempAfter: e.tempAfter ?? null, playId: e.playId ?? null, moment: e.moment ?? null, createdBy: e.createdBy ?? null,
        createdAt: new Date().toISOString(),
      };
      set(s => ({ events: [...s.events, event] }));
      return event;
    }
    const { data, error } = await supabase.from('dispute_events').insert({
      tenant_id: tid, dispute_id: disputeId, kind: e.kind, body: e.body ?? '', temp_before: e.tempBefore ?? null,
      temp_after: e.tempAfter ?? null, play_id: e.playId ?? null, moment: e.moment ?? null, created_by: e.createdBy ?? null,
    }).select().single();
    if (error || !data) {
      logDbError('add dispute event error:', error);
      set({ saveError: SAVE_FAILED });
      return null;
    }
    const event = rowToEvent(data);
    set(s => ({ events: [...s.events, event] }));
    return event;
  },
  flagDispute: async (input) => {
    const { c, lead } = input;
    const dispute = await get().createDispute({
      title: input.title, temperature: input.temperature, caseId: c.id, origin: input.origin, originRef: input.originRef ?? null,
      disputeType: input.disputeType, unitNumber: input.unitNumber, leadUserId: lead?.id ?? null, leadRole: lead ? (lead.title || lead.roleKey || null) : null,
      openedBy: input.openedBy,
      parties: [
        { side: 'owner', displayName: input.ownerName, unitNumber: input.unitNumber },
        { side: 'board', displayName: 'The board' },
      ],
    });
    if (!dispute) return null;

    // Fees stop on the disputed charge, and the ground rules start from the defaults. Actions carry no legal reference today.
    await patchDispute(dispute.id, { feesPaused: true, groundRules: [...DEFAULT_GROUND_RULES] }, 'flag dispute defaults error:');
    if (lead && lead.id !== input.openedBy) {
      await get().addEvent(dispute.id, { kind: 'lead_changed', body: `Lead moved to ${theTitle(lead)}.`, createdBy: input.openedBy });
    }

    // The existing hold. A hold someone else placed is left exactly as it is.
    const issues = useIssuesStore.getState();
    if (c.status !== 'on-hold') issues.putOnHold(c.id, HOLD_REASON(dispute.id));
    const today = new Date().toISOString().split('T')[0];
    issues.addComm(c.id, {
      type: 'note', subject: lead ? `Dispute opened. Led by ${theTitle(lead)}.` : 'Dispute opened. Looking for an outside mediator.',
      date: today, method: 'note', recipient: 'Board record', sentBy: input.openerName, notes: '', status: 'logged',
    });

    // A cooling-off note, as a draft. Nothing goes to the owner from here.
    if (input.temperature === 'heated' || input.temperature === 'hostile') {
      const note = coolingNote({ ownerName: input.ownerName, what: input.what, leadName: lead?.name ?? input.openerName, feesPaused: input.lateFeesApply });
      useLetterStore.getState().addLetter({
        templateId: '', templateName: 'Cooling-off note', recipient: input.ownerName || `Unit ${input.unitNumber}`, unitNumber: input.unitNumber,
        subject: note.subject, body: note.body, status: 'draft', sentDate: '', sentVia: 'In-app and email', createdBy: input.openerName, caseId: c.id,
      });
    }
    return get().disputes.find(x => x.id === dispute.id) ?? dispute;
  },

  saveParty: async (partyId, patch) => {
    const before = get().parties.find(p => p.id === partyId);
    if (!before) return;
    const next = { positionText: patch.positionText.trim(), interests: patch.interests.map(i => i.trim()).filter(Boolean) };
    set(s => ({ parties: s.parties.map(p => (p.id === partyId ? { ...p, ...next } : p)), saveError: null }));
    if (supabase && !isLocal(partyId)) {
      const { error } = await supabase.from('dispute_parties').update({ position_text: next.positionText, interests: next.interests }).eq('id', partyId);
      if (error) {
        logDbError('save dispute party error:', error);
        set(s => ({ parties: s.parties.map(p => (p.id === partyId ? before : p)), saveError: SAVE_FAILED }));
      }
    }
  },

  saveTerm: async (disputeId, term) => {
    const body = term.body.trim();
    if (!body) return null;
    const tid = getActiveTenantId();
    if (term.id) {
      const before = get().terms.find(t => t.id === term.id);
      if (!before) return null;
      set(s => ({ terms: s.terms.map(t => (t.id === term.id ? { ...t, kind: term.kind, body } : t)), saveError: null }));
      if (supabase && !isLocal(term.id)) {
        const { error } = await supabase.from('dispute_terms').update({ kind: term.kind, body }).eq('id', term.id);
        if (error) {
          logDbError('save dispute term error:', error);
          set(s => ({ terms: s.terms.map(t => (t.id === term.id ? before : t)), saveError: SAVE_FAILED }));
          return null;
        }
      }
      return { ...before, kind: term.kind, body };
    }
    const sortOrder = get().terms.filter(t => t.disputeId === disputeId).reduce((m, t) => Math.max(m, t.sortOrder + 1), 0);
    if (!supabase || !tid || isLocal(disputeId)) {
      const local: DisputeTerm = { id: generateLocalId('dsp-'), disputeId, kind: term.kind, body, ownerSide: null, ownerUserId: null, ownerRole: null, dueOn: null, status: 'proposed', sortOrder, termType: 'other', data: {}, doneAt: null, proofRef: null };
      set(s => ({ terms: [...s.terms, local], saveError: null }));
      return local;
    }
    const { data, error } = await supabase.from('dispute_terms')
      .insert({ tenant_id: tid, dispute_id: disputeId, kind: term.kind, body, sort_order: sortOrder }).select().single();
    if (error || !data) {
      logDbError('add dispute term error:', error);
      set({ saveError: SAVE_FAILED });
      return null;
    }
    const saved = rowToTerm(data);
    set(s => ({ terms: [...s.terms, saved], saveError: null }));
    return saved;
  },

  removeTerm: async (termId) => {
    const before = get().terms;
    if (!before.some(t => t.id === termId)) return;
    set({ terms: before.filter(t => t.id !== termId), saveError: null });
    if (supabase && !isLocal(termId)) {
      const { error } = await supabase.from('dispute_terms').delete().eq('id', termId);
      if (error) {
        logDbError('remove dispute term error:', error);
        set({ terms: before, saveError: SAVE_FAILED });
      }
    }
  },

  saveUnknowns: async (disputeId, unknowns) => { await patchDispute(disputeId, { unknowns }, 'save dispute unknowns error:'); },

  saveGroundRules: async (disputeId, rules) => {
    await patchDispute(disputeId, { groundRules: rules.map(r => r.trim()).filter(Boolean) }, 'save dispute ground rules error:');
  },

  changeLead: async (disputeId, lead, actorId) => {
    const before = get().disputes.find(x => x.id === disputeId);
    if (!before || before.leadUserId === lead.id) return;
    const ok = await patchDispute(disputeId, { leadUserId: lead.id, leadRole: lead.title || lead.roleKey || null }, 'change dispute lead error:');
    if (ok) await get().addEvent(disputeId, { kind: 'lead_changed', body: `Lead moved to ${theTitle(lead)}.`, createdBy: actorId });
  },

  closeDispute: async (disputeId, how, reason, actorId) => {
    const before = get().disputes.find(x => x.id === disputeId);
    if (!before || before.status !== 'open') return;
    const ok = await patchDispute(disputeId, {
      status: how === 'mistake' ? 'withdrawn' : 'resolved', closedAt: new Date().toISOString(), feesPaused: false,
    }, 'close dispute error:');
    if (!ok) return;
    await get().addEvent(disputeId, { kind: 'closed', body: how === 'mistake' ? 'Closed: opened by mistake.' : `Closed without an agreement: ${reason}.`, createdBy: actorId });
    // Lift the hold only when it is this dispute's own. Never resume a hold someone else placed.
    const issues = useIssuesStore.getState();
    const c = issues.cases.find(x => x.id === before.caseId);
    if (c && c.status === 'on-hold' && c.holdReason === HOLD_REASON(disputeId)) issues.resumeCase(c.id);
  },

  reopenDispute: async (disputeId, actorId) => {
    const before = get().disputes.find(x => x.id === disputeId);
    if (!before || before.status === 'open') return;
    const ok = await patchDispute(disputeId, { status: 'open', closedAt: null, feesPaused: true }, 'reopen dispute error:');
    if (!ok) return;
    await get().addEvent(disputeId, { kind: 'reopened', createdBy: actorId });
    const issues = useIssuesStore.getState();
    const c = issues.cases.find(x => x.id === before.caseId);
    if (c && c.status === 'open') issues.putOnHold(c.id, HOLD_REASON(disputeId));
  },

  sendSummary: async (partyId, lines, o) => {
    const text = lines.map(l => l.trim()).filter(Boolean).join('\n');
    const p = get().parties.find(x => x.id === partyId);
    if (!p || !text) return false;
    const ok = await patchParty(partyId, { summaryText: text, summarySentAt: new Date().toISOString(), confirmedAt: null }, 'send dispute summary error:');
    if (!ok) return false;
    await get().addEvent(p.disputeId, { kind: 'summary_sent', createdBy: o.actor.id });
    const d = get().disputes.find(x => x.id === p.disputeId);
    const first = firstName(p.displayName);
    logNotice(d, p, o.actor.name, `Did we hear you right about ${o.what}?`,
      `${first}, before anyone proposes anything about ${o.what}, I want to be sure I heard you correctly. A few short lines are waiting for you under My Unit. Tell me if they are right or what to fix. ${firstName(o.actor.name)}`);
    return true;
  },

  recordAnswerByHand: async (partyId, lines, ok, correction, actorId, by = 'lead') => {
    const p = get().parties.find(x => x.id === partyId);
    if (!p) return;
    const text = lines.map(l => l.trim()).filter(Boolean).join('\n') || p.summaryText || '';
    const now = new Date().toISOString();
    const body = by === 'lead' ? 'Recorded by the lead.' : '';
    if (ok) {
      if (!(await patchParty(partyId, { summaryText: text, summarySentAt: p.summarySentAt ?? now, confirmedAt: now, correctionText: null }, 'record dispute answer error:'))) return;
      await get().addEvent(p.disputeId, { kind: 'confirmed', body, createdBy: actorId });
      // The gate may still hold trading back for the temperature; the step track says why.
      if (by === 'lead') await get().setStep(p.disputeId, 'trade', actorId);
    } else {
      if (!correction.trim()) return;
      if (!(await patchParty(partyId, { summaryText: text, summarySentAt: null, correctionText: correction.trim() }, 'record dispute answer error:'))) return;
      await get().addEvent(p.disputeId, { kind: 'not_quite', body, createdBy: actorId });
    }
  },

  saveAgreedTerms: async (disputeId, drafts) => {
    const tid = getActiveTenantId();
    const mine = get().terms.filter(t => t.disputeId === disputeId);
    const old = mine.filter(t => t.kind === 'agreed');
    const base = mine.filter(t => t.kind !== 'agreed').reduce((m, t) => Math.max(m, t.sortOrder + 1), 0);
    const blank = { ownerSide: null, ownerUserId: null, ownerRole: null, dueOn: null, status: 'proposed' as const, doneAt: null, proofRef: null };
    const next: Omit<DisputeTerm, 'id'>[] = [
      ...mine.filter(t => t.kind === 'fixed').map((t, i) => ({ ...blank, disputeId, kind: 'agreed' as const, body: t.body, sortOrder: base + i, termType: 'held' as const, data: { from: t.id } })),
      ...drafts.map((d, i) => ({ ...blank, disputeId, kind: 'agreed' as const, body: d.body.trim(), ownerSide: d.ownerSide, ownerUserId: d.ownerUserId, ownerRole: d.ownerRole, dueOn: d.dueOn, sortOrder: base + 100 + i, termType: d.termType, data: d.data })),
    ];
    if (!supabase || !tid || isLocal(disputeId)) {
      set(s => ({ terms: [...s.terms.filter(t => !old.some(o => o.id === t.id)), ...next.map(t => ({ ...t, id: generateLocalId('dsp-') }))], saveError: null }));
      return true;
    }
    const { data, error } = await supabase.from('dispute_terms').insert(next.map(t => ({
      tenant_id: tid, dispute_id: disputeId, kind: 'agreed', body: t.body, owner_side: t.ownerSide, owner_user_id: t.ownerUserId, owner_role: t.ownerRole,
      due_on: t.dueOn, sort_order: t.sortOrder, term_type: t.termType, data: t.data ?? {},
    }))).select();
    if (error) { logDbError('save agreed terms error:', error); set({ saveError: SAVE_FAILED }); return false; }
    if (old.length) {
      const { error: delErr } = await supabase.from('dispute_terms').delete().in('id', old.map(t => t.id));
      if (delErr) logDbError('replace agreed terms error:', delErr);
    }
    set(s => ({ terms: [...s.terms.filter(t => !old.some(o => o.id === t.id)), ...(data || []).map(rowToTerm)].sort((a, b) => a.sortOrder - b.sortOrder), saveError: null }));
    return true;
  },

  sendAgreement: async (disputeId, body, bodyHash, signerIds, o) => {
    const tid = getActiveTenantId();
    const d = get().disputes.find(x => x.id === disputeId);
    if (!d || !body.length || !bodyHash) return null;
    const version = get().agreements.filter(a => a.disputeId === disputeId).reduce((m, a) => Math.max(m, a.version), 0) + 1;
    const required = Math.max(1, Math.min(2, signerIds.length));
    const now = new Date().toISOString();
    let agreement: DisputeAgreement;
    if (!supabase || !tid || isLocal(disputeId)) {
      agreement = { id: generateLocalId('dsp-'), disputeId, version, status: 'sent', body, bodyHash, boardSignaturesRequired: required, boardSigners: signerIds, sentAt: now, signedAt: null, filedRef: null, createdBy: o.actor.id };
    } else {
      const { data, error } = await supabase.from('dispute_agreements').insert({
        tenant_id: tid, dispute_id: disputeId, version, status: 'sent', body, body_hash: bodyHash, board_signatures_required: required,
        board_signers: signerIds, sent_at: now, created_by: o.actor.id,
      }).select().single();
      if (error || !data) { logDbError('send dispute agreement error:', error); set({ saveError: SAVE_FAILED }); return null; }
      agreement = rowToAgreement(data);
    }
    set(s => ({ agreements: [...s.agreements, agreement], saveError: null }));
    await get().addEvent(disputeId, { kind: 'agreement_sent', body: version > 1 ? `Version ${version}.` : '', createdBy: o.actor.id });
    const owner = get().parties.find(p => p.disputeId === disputeId && p.side === 'owner');
    logNotice(d, owner, o.actor.name, `What we agreed about ${o.what}`, `What we agreed about ${o.what} is ready for you to read and sign under My Unit.`);
    return agreement;
  },

  voidAgreement: async (agreementId, actorId) => {
    const a = get().agreements.find(x => x.id === agreementId);
    if (!a || a.status !== 'sent') return;
    if (!(await patchAgreement(agreementId, { status: 'void' }, { status: 'void' }, 'void dispute agreement error:'))) return;
    await get().addEvent(a.disputeId, { kind: 'note', body: 'The terms were changed. The signatures so far were cancelled.', createdBy: actorId });
    await get().setStep(a.disputeId, 'trade', actorId);
  },

  signAsBoard: async (agreementId, signer, typedName, bodyHash, actor) => {
    const a = get().agreements.find(x => x.id === agreementId);
    const refusal = signRefusal(a, bodyHash, typedName);
    if (!a || refusal) return { ok: false, error: refusal ?? 'changed' };
    if (get().signatures.some(s => s.agreementId === a.id && s.tenantUserId === signer.id)) return { ok: true };
    const saved = await addSignature(a, { signerKind: 'board', partyId: null, tenantUserId: signer.id, typedName: typedName.trim(), onPaper: false });
    if (!saved) return { ok: false, error: 'failed' };
    await get().addEvent(a.disputeId, { kind: 'signed', body: `${signer.title ? `The ${signer.title}` : signer.name} signed.`, createdBy: signer.id });
    await get().completeAgreement(a.id, actor);
    return { ok: true };
  },

  signAsOwner: async (agreementId, typedName, bodyHash) => {
    const a = get().agreements.find(x => x.id === agreementId);
    const refusal = signRefusal(a, bodyHash, typedName);
    if (!a || refusal) return { ok: false, error: refusal ?? 'changed' };
    const p = get().parties.find(x => x.disputeId === a.disputeId && x.side === 'owner');
    if (get().signatures.some(s => s.agreementId === a.id && s.signerKind === 'owner')) return { ok: true };
    const saved = await addSignature(a, { signerKind: 'owner', partyId: p?.id ?? null, tenantUserId: p?.tenantUserId ?? null, typedName: typedName.trim(), onPaper: false });
    if (!saved) return { ok: false, error: 'failed' };
    await get().addEvent(a.disputeId, { kind: 'signed', body: `${p?.displayName || 'The owner'} signed.` });
    return { ok: true };
  },

  recordPaperSignature: async (agreementId, typedName, file, actor) => {
    const a = get().agreements.find(x => x.id === agreementId);
    const refusal = signRefusal(a, a?.bodyHash ?? '', typedName);
    if (!a || refusal) return { ok: false, error: refusal ?? 'changed' };
    const d = get().disputes.find(x => x.id === a.disputeId);
    const p = get().parties.find(x => x.disputeId === a.disputeId && x.side === 'owner');
    if (file && d?.unitNumber) await useFinancialStore.getState().uploadDocument(d.unitNumber, file, 'Signed agreement', true, actor.userId ?? '', actor.name);
    const saved = await addSignature(a, { signerKind: 'owner', partyId: p?.id ?? null, tenantUserId: null, typedName: typedName.trim(), onPaper: true });
    if (!saved) return { ok: false, error: 'failed' };
    await get().addEvent(a.disputeId, { kind: 'signed', body: `${p?.displayName || 'The owner'} signed on paper. Recorded by the lead.`, createdBy: actor.id });
    await get().completeAgreement(a.id, actor);
    return { ok: true };
  },

  completeAgreement: async (agreementId, actor) => {
    const a = get().agreements.find(x => x.id === agreementId);
    if (!a || a.status !== 'sent' || a.signedAt) return false;
    const sig = signatureState(a, get().signatures);
    const d = get().disputes.find(x => x.id === a.disputeId);
    if (!d || !sig.complete) return false;
    const tid = getActiveTenantId();
    const live = !!supabase && !!tid && !isLocal(a.id);
    const now = new Date().toISOString();

    // Claim it first. Two people looking at the last signature must not both run what follows.
    if (live) {
      const { data, error } = await supabase!.from('dispute_agreements').update({ status: 'signed', signed_at: now }).eq('id', a.id).is('signed_at', null).select();
      if (error || !data?.length) { if (error) logDbError('complete dispute agreement error:', error); return false; }
    }
    set(s => ({ agreements: s.agreements.map(x => (x.id === a.id ? { ...x, status: 'signed', signedAt: now } : x)) }));

    const terms = get().terms.filter(t => t.disputeId === d.id);
    const plan = followThrough(d, terms, now);
    const unit = d.unitNumber || '';
    const fin = useFinancialStore.getState();

    // 1. The payment plan.
    for (const p of plan.plans) {
      const row = { unit_number: unit, dispute_id: d.id, invoice_id: p.invoiceId, total: p.total, months: p.months, amount: p.amount, starts_on: p.startsOn, ends_on: p.endsOn, status: 'active', approved_by: actor.id };
      if (live) {
        const { data, error } = await supabase!.from('payment_plans').insert({ tenant_id: tid, ...row }).select().single();
        if (error || !data) { logDbError('create payment plan error:', error); set({ saveError: SAVE_FAILED }); } else set(s => ({ plans: [...s.plans, rowToPlan(data)] }));
      } else {
        set(s => ({ plans: [...s.plans, rowToPlan({ id: generateLocalId('dsp-'), created_at: now, ...row })] }));
      }
    }
    // 2. The late fee.
    for (const w of plan.waivers) fin.waiveLateFee(w.unit, w.feeIndex, 'Dispute agreement');
    // 3. Each promise gets its owner and its date.
    await patchTerms(plan.accept, { status: 'accepted' }, { status: 'accepted' });
    // 4. Notice practice goes to the next board meeting. With none scheduled, the secretary is reminded on Home.
    if (plan.agenda.length) {
      const today = now.slice(0, 10);
      const meetings = useMeetingsStore.getState();
      const next = meetings.meetings
        .filter(m => m.date >= today && /board/i.test(m.type) && ['SCHEDULED', 'RESCHEDULED'].includes(m.status))
        .sort((x, y) => x.date.localeCompare(y.date))[0];
      if (next) meetings.setItems(next.id, [...itemsOf(next), ...plan.agenda.map(g => ({ id: newItemId(), title: g.title, kind: 'discussion' as const, minutes: '', attachments: [] }))]);
      for (const g of plan.agenda) {
        const t = get().terms.find(x => x.id === g.termId);
        if (t) await patchTerms([t.id], { data: { ...t.data, meeting_id: next?.id ?? null } }, { data: { ...t.data, meeting_id: next?.id ?? null } });
      }
    }
    // 5. A copy under the unit's documents, where the owner can read it.
    if (unit && typeof File !== 'undefined') {
      const owner = get().parties.find(p => p.disputeId === d.id && p.side === 'owner');
      const roster = get().roster;
      const html = agreementHtml({
        title: `What we agreed about ${whatOf(d.title)}`, unit, body: a.body, hash: a.bodyHash, signedOn: now.slice(0, 10),
        signatures: [
          ...(sig.owner ? [{ label: `${owner?.displayName || 'Owner'}, Unit ${unit}`, name: sig.owner.typedName, date: sig.owner.signedAt.slice(0, 10), onPaper: sig.owner.onPaper }] : []),
          ...sig.board.map(b => ({ label: roster.find(r => r.id === b.tenantUserId)?.board_title || 'Board member', name: b.typedName, date: b.signedAt.slice(0, 10) })),
        ],
      });
      const file = new File([html], `agreement-unit-${unit}-v${a.version}.html`, { type: 'text/html' });
      const filed = await fin.uploadDocument(unit, file, 'Agreement', true, actor.userId ?? '', actor.name);
      const ref = filed ? useFinancialStore.getState().unitDocuments.find(x => x.unitNumber === unit && x.filename === file.name)?.id ?? null : null;
      if (ref) await patchAgreement(a.id, { filedRef: ref }, { filed_ref: ref }, 'file dispute agreement error:');
    }
    // 6. The dispute closes, resolved.
    await patchDispute(d.id, plan.dispute, 'close dispute by agreement error:');
    await get().addEvent(d.id, { kind: 'signed', body: 'Everyone has signed.', createdBy: actor.id });
    await get().addEvent(d.id, { kind: 'closed', body: 'Closed by agreement.', createdBy: actor.id });
    // 7. The action comes off hold when the hold is this dispute's own. The board closes the action the usual way.
    const issues = useIssuesStore.getState();
    const c = issues.cases.find(x => x.id === d.caseId);
    if (c) {
      if (c.status === 'on-hold' && c.holdReason === HOLD_REASON(d.id)) issues.resumeCase(c.id);
      issues.addComm(c.id, { type: 'note', subject: 'Dispute resolved by agreement.', date: now.slice(0, 10), method: 'note', recipient: 'Board record', sentBy: actor.name, notes: '', status: 'logged' });
    }
    return true;
  },

  markTermDone: async (termId, proof, actor) => {
    const t = get().terms.find(x => x.id === termId);
    if (!t || t.kind !== 'agreed' || t.status === 'done') return;
    const d = get().disputes.find(x => x.id === t.disputeId);
    let ref: string | null = null;
    if (proof && d?.unitNumber) {
      const fin = useFinancialStore.getState();
      if (await fin.uploadDocument(d.unitNumber, proof, 'Proof', false, actor.userId ?? '', actor.name)) {
        ref = useFinancialStore.getState().unitDocuments.find(x => x.unitNumber === d.unitNumber && x.filename === proof.name)?.id ?? null;
      }
    }
    const at = new Date().toISOString();
    await patchTerms([termId], { status: 'done', doneAt: at, proofRef: ref }, { status: 'done', done_at: at, proof_ref: ref });
  },

  reopenAtTrade: async (disputeId, actorId) => {
    const before = get().disputes.find(x => x.id === disputeId);
    if (!before || before.status === 'open') return;
    const ok = await patchDispute(disputeId, { status: 'open', step: 'trade', closedAt: null, feesPaused: true, checkinOn: null, checkin: {} }, 'reopen dispute error:');
    if (!ok) return;
    await get().addEvent(disputeId, { kind: 'reopened', body: 'Reopened at trading terms.', createdBy: actorId });
    // The signed agreement stays as history. Its plan stops; the pause on fees is the dispute's again.
    const stop = get().plans.filter(p => p.disputeId === disputeId && p.status === 'active');
    if (stop.length) {
      set(s => ({ plans: s.plans.map(p => (stop.some(x => x.id === p.id) ? { ...p, status: 'cancelled' } : p)) }));
      const live = stop.filter(p => !isLocal(p.id)).map(p => p.id);
      if (supabase && live.length) {
        const { error } = await supabase.from('payment_plans').update({ status: 'cancelled' }).in('id', live);
        if (error) logDbError('cancel payment plan error:', error);
      }
    }
    const issues = useIssuesStore.getState();
    const c = issues.cases.find(x => x.id === before.caseId);
    if (c && c.status === 'open') issues.putOnHold(c.id, HOLD_REASON(disputeId));
  },

  recordCheckin: async (disputeId, side, holding, note) => {
    const d = get().disputes.find(x => x.id === disputeId);
    if (!d) return;
    await patchDispute(disputeId, { checkin: { ...(d.checkin ?? {}), [side]: { holding, note: note.trim(), at: new Date().toISOString() } } }, 'record dispute check-in error:');
  },
}));

/** A notice to one unit, logged the way the Outbox logs a letter it has sent. It links into the app and carries nothing else. */
function logNotice(d: Dispute | undefined, owner: DisputeParty | undefined, sender: string, subject: string, body: string) {
  const unit = d?.unitNumber || owner?.unitNumber || '';
  useLetterStore.getState().addLetter({
    templateId: '', templateName: 'Dispute notice', recipient: owner?.displayName || (unit ? `Unit ${unit}` : 'Owner'), unitNumber: unit, subject, body,
    status: 'sent', sentDate: new Date().toISOString().slice(0, 10), sentVia: 'In-app and email', createdBy: sender, caseId: d?.caseId ?? null,
  });
}

async function patchParty(partyId: string, patch: Partial<Pick<DisputeParty, 'summaryText' | 'summarySentAt' | 'confirmedAt' | 'correctionText'>>, label: string): Promise<boolean> {
  const { getState: get, setState: set } = useDisputesStore;
  const before = get().parties.find(p => p.id === partyId);
  if (!before) return false;
  set(s => ({ parties: s.parties.map(p => (p.id === partyId ? { ...p, ...patch } : p)), saveError: null }));
  if (supabase && !isLocal(partyId)) {
    const row: Row = {};
    if (patch.summaryText !== undefined) row.summary_text = patch.summaryText;
    if (patch.summarySentAt !== undefined) row.summary_sent_at = patch.summarySentAt;
    if (patch.confirmedAt !== undefined) row.confirmed_at = patch.confirmedAt;
    if (patch.correctionText !== undefined) row.correction_text = patch.correctionText;
    const { error } = await supabase.from('dispute_parties').update(row).eq('id', partyId);
    if (error) {
      logDbError(label, error);
      set(s => ({ parties: s.parties.map(p => (p.id === partyId ? before : p)), saveError: SAVE_FAILED }));
      return false;
    }
  }
  return true;
}

async function patchTerms(ids: string[], patch: Partial<DisputeTerm>, row: Row): Promise<void> {
  if (!ids.length) return;
  const { setState: set } = useDisputesStore;
  set(s => ({ terms: s.terms.map(t => (ids.includes(t.id) ? { ...t, ...patch } : t)) }));
  const live = ids.filter(id => !isLocal(id));
  if (supabase && live.length) {
    const { error } = await supabase.from('dispute_terms').update(row).in('id', live);
    if (error) { logDbError('update dispute terms error:', error); set({ saveError: SAVE_FAILED }); }
  }
}

async function patchAgreement(id: string, patch: Partial<DisputeAgreement>, row: Row, label: string): Promise<boolean> {
  const { getState: get, setState: set } = useDisputesStore;
  const before = get().agreements.find(a => a.id === id);
  if (!before) return false;
  set(s => ({ agreements: s.agreements.map(a => (a.id === id ? { ...a, ...patch } : a)), saveError: null }));
  if (supabase && !isLocal(id)) {
    const { error } = await supabase.from('dispute_agreements').update(row).eq('id', id);
    if (error) {
      logDbError(label, error);
      set(s => ({ agreements: s.agreements.map(a => (a.id === id ? before : a)), saveError: SAVE_FAILED }));
      return false;
    }
  }
  return true;
}

async function addSignature(a: DisputeAgreement, sig: Pick<DisputeSignature, 'signerKind' | 'partyId' | 'tenantUserId' | 'typedName' | 'onPaper'>): Promise<boolean> {
  const { setState: set } = useDisputesStore;
  const tid = getActiveTenantId();
  if (!supabase || !tid || isLocal(a.id)) {
    set(s => ({ signatures: [...s.signatures, { ...sig, id: generateLocalId('dsp-'), agreementId: a.id, disputeId: a.disputeId, bodyHash: a.bodyHash, signedAt: new Date().toISOString() }], saveError: null }));
    return true;
  }
  const { data, error } = await supabase.from('dispute_signatures').insert({
    tenant_id: tid, agreement_id: a.id, dispute_id: a.disputeId, signer_kind: sig.signerKind, party_id: sig.partyId, tenant_user_id: sig.tenantUserId,
    typed_name: sig.typedName, body_hash: a.bodyHash, on_paper: sig.onPaper,
  }).select().single();
  if (error || !data) { logDbError('add dispute signature error:', error); set({ saveError: SAVE_FAILED }); return false; }
  set(s => ({ signatures: [...s.signatures, rowToSignature(data)], saveError: null }));
  return true;
}

/** Change a dispute in place: on screen first, then the database, and back again if the save fails. */
async function patchDispute(disputeId: string, patch: Partial<Dispute>, label: string): Promise<boolean> {
  const { getState: get, setState: set } = useDisputesStore;
  const before = get().disputes.find(x => x.id === disputeId);
  if (!before) return false;
  set(s => ({ disputes: s.disputes.map(x => (x.id === disputeId ? { ...x, ...patch } : x)), saveError: null }));
  if (supabase && !isLocal(disputeId)) {
    const { error } = await supabase.from('disputes').update(disputePatchToRow(patch)).eq('id', disputeId);
    if (error) {
      logDbError(label, error);
      set(s => ({ disputes: s.disputes.map(x => (x.id === disputeId ? before : x)), saveError: SAVE_FAILED }));
      return false;
    }
  }
  return true;
}
