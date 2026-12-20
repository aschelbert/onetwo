import { create } from 'zustand';
import { supabase, isBackendEnabled, getActiveTenantId, logDbError } from '@/lib/supabase';
import { generateLocalId } from '@/lib/generateId';
import { canEnterStep, openingStep, type GateResult } from '@/lib/disputes/gates';
import { useIssuesStore } from './useIssuesStore';
import { useLetterStore } from './useLetterStore';
import { isFeePaused } from '@/ux2/boardroom/disputes/feePause';
import { coolingNote, DEFAULT_GROUND_RULES, HOLD_REASON } from '@/ux2/boardroom/disputes/defaults';
import { theTitle, type LeadMember, type TenantUserRow } from '@/ux2/boardroom/disputes/leads';
import type { CaseTrackerCase } from '@/types/issues';
import type {
  Dispute, DisputeEvent, DisputeEventKind, DisputeOrigin, DisputeParty, DisputeSide, DisputeStep, DisputeTerm,
  DisputeTrack, DisputeUnknown, Temperature,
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

interface DisputesState {
  /** The board as `tenant_users` has it, on a live building. Who can lead is worked out from this. */
  roster: TenantUserRow[];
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
  return row;
}

/**
 * Whether a late fee on this invoice waits for an open dispute. The billing
 * and collections runs ask this; they never read the dispute screens.
 */
export function feePausedFor(unitNumber: string, invoiceId: string): boolean {
  const { disputes } = useDisputesStore.getState();
  if (!disputes.some(d => d.status === 'open' && d.feesPaused)) return false;
  return isFeePaused(unitNumber, invoiceId, disputes, useIssuesStore.getState().cases);
}
const SAVE_FAILED = 'That could not be saved. Check the connection and try again.';

export const useDisputesStore = create<DisputesState>()((set, get) => ({
  disputes: [],
  parties: [],
  terms: [],
  events: [],
  roster: [],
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
    if (tu.error) logDbError('load board for disputes error:', tu.error);
    else set({ roster: (tu.data || []) as TenantUserRow[] });
    const failed = d.error || p.error || t.error || e.error;
    if (failed) { logDbError('load disputes error:', failed); return; }
    set({
      disputes: (d.data || []).map(rowToDispute),
      parties: (p.data || []).map(rowToParty),
      terms: (t.data || []).map(rowToTerm),
      events: (e.data || []).map(rowToEvent),
    });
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
      const local: DisputeTerm = { id: generateLocalId('dsp-'), disputeId, kind: term.kind, body, ownerSide: null, ownerUserId: null, ownerRole: null, dueOn: null, status: 'proposed', sortOrder };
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
}));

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
