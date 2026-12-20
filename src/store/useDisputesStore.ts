import { create } from 'zustand';
import { supabase, isBackendEnabled, getActiveTenantId, logDbError } from '@/lib/supabase';
import { generateLocalId } from '@/lib/generateId';
import { canEnterStep, openingStep, type GateResult } from '@/lib/disputes/gates';
import type {
  Dispute, DisputeEvent, DisputeEventKind, DisputeOrigin, DisputeParty, DisputeSide, DisputeStep, DisputeTerm,
  DisputeTrack, DisputeUnknown, Temperature,
} from '@/types/disputes';

// Disputes (Common Ground). Nothing on screen reads this yet: the Flag drawer
// and the Dispute room arrive in later work. Only board members can read or
// write these tables, so for anyone else loading simply comes back empty.
//
// Kept in memory only. What people said in a dispute should not sit in the
// browser's storage after they close the tab.

type Row = Record<string, unknown>;
const str = (v: unknown) => (v as string | null) ?? null;

function rowToDispute(r: Row): Dispute {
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

interface DisputesState {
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
const SAVE_FAILED = 'That could not be saved. Check the connection and try again.';

export const useDisputesStore = create<DisputesState>()((set, get) => ({
  disputes: [],
  parties: [],
  terms: [],
  events: [],
  saveError: null,

  loadFromDb: async (tenantId) => {
    if (!supabase) return;
    const [d, p, t, e] = await Promise.all([
      supabase.from('disputes').select('*').eq('tenant_id', tenantId).order('opened_at', { ascending: false }),
      supabase.from('dispute_parties').select('*').eq('tenant_id', tenantId),
      supabase.from('dispute_terms').select('*').eq('tenant_id', tenantId).order('sort_order'),
      supabase.from('dispute_events').select('*').eq('tenant_id', tenantId).order('created_at'),
    ]);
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
}));
