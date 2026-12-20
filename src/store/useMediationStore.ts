import { create } from 'zustand';
import { supabase, isBackendEnabled, getActiveTenantId, logDbError } from '@/lib/supabase';
import { generateLocalId } from '@/lib/generateId';
import type {
  BoardStatus, Checkin, Decision, DecisionLine, MediationIssue, MediationParty, PartyResponse, PartyView, Ranking,
  ResponseKind, Submission, SubmitRanking,
} from '@/types/mediation';
import type { Dispute } from '@/types/disputes';
import type { CaseTrackerCase } from '@/types/issues';
import { releaseBlockers, type DraftDecision } from '@/lib/mediation/draftDecision';
import { nextVersion, responseState, type LineEdit } from '@/lib/mediation/responses';
import { addDays, defaultSubmitBy, extendSubmitBy, checkinOn, WITHDRAWN_NOTE } from '@/lib/mediation/deadlines';
import { HOLD_REASON, firstName } from '@/ux2/boardroom/disputes/defaults';
import { theTitle, type LeadMember } from '@/ux2/boardroom/disputes/leads';
import { rowToDispute, useDisputesStore } from './useDisputesStore';
import { useIssuesStore } from './useIssuesStore';
import { useLetterStore } from './useLetterStore';
import { useBuildingStore } from './useBuildingStore';
import { partyViewFrom } from '@/lib/mediation/partyView';

/** The mediator has this many days after both answers are due. */
export const DECIDE_DAYS = 3;
/** Outbox drafts this store writes carry these names, so the mediation view can tell when the invitations have gone. */
export const INVITE_TEMPLATE = 'Mediation invitation';
export const NOTICE_TEMPLATE = 'Mediation notice';

/** One of the two owners, as the opening form knows them. */
export interface OwnerPick { unitNumber: string; name: string; /** tenant_users.id; needed on a live building. */ tenantUserId: string | null }

export interface OpenMediationInput {
  c: CaseTrackerCase;
  a: OwnerPick;
  b: OwnerPick;
  issues: string[];
  mediator: LeadMember;
  disputeType: string;
  /** tenant_users.id of the board member opening it. */
  openedBy: string | null;
  openerName: string;
  today: string;
}

export const mediationTitle = (a: string, b: string, actionTitle: string) => `Between Unit ${a} and Unit ${b}: ${actionTitle}`;

/** The invitation. The same words to both, apart from the name. No one is told the other's name or unit. */
export function invitationBody(o: { ownerName: string; actionTitle: string; mediatorName: string; submitBy: string; dateLabel: string }): string {
  return `${firstName(o.ownerName)}, the board would like to help you and a neighbor sort out ${o.actionTitle} without fines or a hearing. You will each answer the same three questions, on your own, under My Unit. Only ${firstName(o.mediatorName)}, who is acting as mediator, will read what you write. Your neighbor will not see it. Please answer by ${o.dateLabel}.`;
}

/** Everything the mediator sees for one mediation. Only the mediator's session gets rows back. */
export interface MediatorRoom {
  parties: MediationParty[];
  issues: MediationIssue[];
  submissions: Submission[];
  decisions: Decision[];
  lines: DecisionLine[];
  responses: PartyResponse[];
  /** A month on: whether it is holding, from each owner. */
  checkins?: Checkin[];
}

interface MediationState {
  /** Mediator side, by dispute id. */
  rooms: Record<string, MediatorRoom>;
  /** Owner side, by dispute id: only what mediation_party_view hands back. */
  partyViews: Record<string, PartyView>;
  /** Board members who are not the mediator: status only. */
  boardStatus: Record<string, BoardStatus>;
  /** Why the last call did not go through, in words the screen can show. */
  error: string | null;

  // Board
  open: (input: { title: string; leadUserId: string; partyUserIds: [string, string]; issues: string[]; submitBy?: string }) => Promise<string | null>;
  /** Everything the opening form sets in motion: the mediation, the hold on the action, the note and the two invitation drafts. */
  openMediation: (input: OpenMediationInput) => Promise<string | null>;
  loadBoardStatus: (disputeId: string) => Promise<BoardStatus | null>;

  // Mediator
  loadRoom: (disputeId: string) => Promise<MediatorRoom | null>;
  /** Both invitations have gone out. */
  markInvited: (disputeId: string) => Promise<boolean>;
  /** The mediator enters one owner's answers for them. */
  enterSubmission: (disputeId: string, partyId: string, input: { rankings: Ranking[]; words: string; goodOutcome: string; keepWordsPrivate: boolean }, enteredBy: string | null) => Promise<boolean>;
  /** Saves the template draft as the next version. Returns the decision id. */
  saveDraft: (disputeId: string, draft: DraftDecision, createdBy: string | null) => Promise<string | null>;
  updateDecision: (decisionId: string, patch: Partial<Pick<Decision, 'reasonNote' | 'commonGround' | 'shareCommonGround' | 'shareRankings' | 'shareWords'>>) => Promise<boolean>;
  /** Adds a line to a draft, or changes one that is there. */
  saveLine: (line: Omit<DecisionLine, 'id'> & { id?: string }) => Promise<boolean>;
  removeLine: (lineId: string) => Promise<boolean>;
  /** Both owners receive it at the same moment. With `sentBy`, each is also told, in the same words, that it is ready. */
  release: (decisionId: string, sentBy?: string) => Promise<boolean>;
  /** Issues the decision again as the next version with one line edited. */
  revise: (decisionId: string, edit: LineEdit, sentBy?: string) => Promise<boolean>;
  /** The mediator's final word on a line an owner asked to have reconsidered. The note is sealed with the request. */
  keepAsWritten: (disputeId: string, responseId: string, note: string) => Promise<boolean>;
  close: (disputeId: string, outcome?: 'resolved' | 'withdrawn' | 'escalated') => Promise<boolean>;
  /** Closes it and tidies the action: off hold when the hold is this mediation's, one plain note, and a neutral draft to both when there was no decision. */
  finish: (disputeId: string, outcome: 'resolved' | 'withdrawn', actorName: string) => Promise<boolean>;
  /** Five more days for a side that has not submitted. */
  extendDeadline: (disputeId: string, submitBy: string, today: string) => Promise<boolean>;
  /** An Outbox draft to one owner alone. The wording is the app's; nothing either owner wrote goes in. */
  draftNote: (disputeId: string, partyId: string, kind: 'reminder' | 'question' | 'kept', actorName: string) => void;

  // Owner
  /** The signed-in owner's own mediations. On the demo building, the ones for the units given. */
  loadMine: (demoUnits?: string[]) => Promise<PartyView[]>;
  /** A month on: is it holding? Goes to the mediator alone. */
  checkin: (disputeId: string, holding: boolean, note?: string) => Promise<boolean>;
  loadPartyView: (disputeId: string) => Promise<PartyView | null>;
  submit: (disputeId: string, input: { rankings: SubmitRanking[]; words: string; goodOutcome: string; keepWordsPrivate: boolean; ownIssue?: string | null }) => Promise<boolean>;
  respond: (disputeId: string, decisionId: string, response: ResponseKind, lineId?: string | null, reason?: string) => Promise<boolean>;

  reset: () => void;
}

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const toParty = (r: Row): MediationParty => ({ id: r.id, tenantUserId: r.tenant_user_id ?? null, unitNumber: r.unit_number ?? null, displayName: r.display_name ?? '' });
const toIssue = (r: Row): MediationIssue => ({ id: r.id, disputeId: r.dispute_id, label: r.label, addedByPartyId: r.added_by_party_id ?? null, sortOrder: r.sort_order ?? 0 });
const toRankings = (v: unknown) => (Array.isArray(v) ? v : []).map((x: Row) => ({ issueId: x.issue_id as string, rank: Number(x.rank) }));
const toSubmission = (r: Row): Submission => ({
  id: r.id, disputeId: r.dispute_id, partyId: r.party_id, rankings: toRankings(r.rankings), words: r.words ?? '',
  goodOutcome: r.good_outcome ?? '', keepWordsPrivate: r.keep_words_private !== false, submittedAt: r.submitted_at ?? null, enteredBy: r.entered_by ?? null,
});
const toDecision = (r: Row): Decision => ({
  id: r.id, disputeId: r.dispute_id, version: r.version, status: r.status, reasonNote: r.reason_note ?? '',
  commonGround: Array.isArray(r.common_ground) ? r.common_ground : [], shareCommonGround: !!r.share_common_ground,
  shareRankings: !!r.share_rankings, shareWords: !!r.share_words, releasedAt: r.released_at ?? null, createdBy: r.created_by ?? null,
});
const toLine = (r: Row): DecisionLine => ({
  id: r.id, decisionId: r.decision_id, disputeId: r.dispute_id, body: r.body, asksPartyId: r.asks_party_id ?? null,
  dueOn: r.due_on ?? null, basis: r.basis ?? '', issueId: r.issue_id ?? null, sortOrder: r.sort_order ?? 0,
});
const toResponse = (r: Row): PartyResponse => ({
  id: r.id, decisionId: r.decision_id, partyId: r.party_id, response: r.response, lineId: r.line_id ?? null, reason: r.reason ?? '', createdAt: r.created_at,
  keptAt: r.kept_at ?? null, keptNote: r.kept_note ?? '',
});

/** mediation_party_view's reply, in the app's casing. */
export function toPartyView(v: Row): PartyView {
  const d = v.decision as Row | null;
  return {
    dispute: {
      id: v.dispute.id, title: v.dispute.title, step: v.dispute.step, status: v.dispute.status,
      submitBy: v.dispute.submit_by ?? null, decideBy: v.dispute.decide_by ?? null, checkinOn: v.dispute.checkin_on ?? null,
      closedAt: v.dispute.closed_at ?? null,
    },
    mediatorName: v.mediator_name ?? '',
    partyId: v.party_id,
    yourUnit: v.your_unit ?? null,
    otherUnit: v.other_unit ?? null,
    issues: (v.issues ?? []).map((i: Row) => ({ id: i.id, label: i.label, sortOrder: i.sort_order ?? 0, own: !!i.own })),
    submission: v.submission ? {
      rankings: toRankings(v.submission.rankings), words: v.submission.words ?? '', goodOutcome: v.submission.good_outcome ?? '',
      keepWordsPrivate: v.submission.keep_words_private !== false, submittedAt: v.submission.submitted_at ?? null,
    } : null,
    canSubmit: !!v.can_submit,
    otherSubmitted: !!v.other_submitted,
    otherSubmittedAt: v.other_submitted_at ?? null,
    decision: d ? {
      id: d.id, version: d.version, status: d.status, releasedAt: d.released_at ?? null, reasonNote: d.reason_note ?? '',
      lines: (d.lines ?? []).map((l: Row) => ({ id: l.id, body: l.body, asks: l.asks, dueOn: l.due_on ?? null, revised: !!l.revised })),
      commonGround: d.common_ground ?? null,
      otherRankings: d.other_rankings ? d.other_rankings.map((r: Row) => ({ issueId: r.issue_id, label: r.label, rank: Number(r.rank) })) : null,
      otherWords: d.other_words ?? null,
      yourResponse: d.your_response ? {
        response: d.your_response.response, lineId: d.your_response.line_id ?? null, reason: d.your_response.reason ?? '', createdAt: d.your_response.created_at,
        keptAt: d.your_response.kept_at ?? null, keptNote: d.your_response.kept_note ?? null,
      } : null,
      otherResponse: d.other_response ? { response: d.other_response.response, createdAt: d.other_response.created_at } : null,
    } : null,
    checkin: { due: !!v.checkin?.due, answeredAt: v.checkin?.answered_at ?? null, holding: v.checkin?.holding ?? null },
  };
}

const lineRow = (l: Omit<DecisionLine, 'id'>, tenantId: string): Row => ({
  tenant_id: tenantId, decision_id: l.decisionId, dispute_id: l.disputeId, body: l.body, asks_party_id: l.asksPartyId,
  due_on: l.dueOn, basis: l.basis, issue_id: l.issueId, sort_order: l.sortOrder,
});

const NO_BACKEND = 'Mediation needs the building to be online.';
const NOT_OPEN = 'Open the mediation first.';
const today = () => new Date().toISOString().slice(0, 10);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const longDate = (d: string) => { const [, m, day] = d.split('-').map(Number); return `${MONTHS[m - 1]} ${day}`; };

/**
 * A mediation held in memory only: the demo building, which has no database.
 * The sealing there is the screen's alone, as with everything else in the demo.
 */
const isLocal = (disputeId: string) => !supabase || disputeId.startsWith('dsp-');

const patchDispute = (disputeId: string, patch: Partial<Dispute>) =>
  useDisputesStore.setState(s => ({ disputes: s.disputes.map(d => (d.id === disputeId ? { ...d, ...patch } : d)) }));

/** Reads the dispute row again after the database moved it on. The row holds no owner's words. */
async function refreshDispute(disputeId: string) {
  if (!supabase) return;
  const { data } = await supabase.from('disputes').select('*').eq('id', disputeId).maybeSingle();
  if (!data) return;
  const d = rowToDispute(data);
  useDisputesStore.setState(s => ({ disputes: s.disputes.some(x => x.id === d.id) ? s.disputes.map(x => (x.id === d.id ? d : x)) : [d, ...s.disputes] }));
}

/**
 * Mediation between two owners. Nothing here is kept in the browser between
 * visits: what an owner wrote is sealed, so it lives in memory only and is
 * read again from the database each time.
 */
export const useMediationStore = create<MediationState>()((set, get) => {
  /** Reports a refusal in the database's own words (they are written to be shown) and returns false. */
  const fail = (label: string, error: { message?: string; code?: string } | null): false => {
    // Code and message only: a database error's details can quote the row, and the row can be an owner's words.
    logDbError(`mediation ${label}:`, { code: error?.code, message: error?.message });
    set({ error: error?.message || 'That did not go through. Try again.' });
    return false;
  };
  /** A refusal the app worked out for itself. Nothing to log. */
  const refuse = (message: string): false => { set({ error: message }); return false; };

  const tenantOf = async (disputeId: string): Promise<string | null> => {
    const { data } = await supabase!.from('disputes').select('tenant_id').eq('id', disputeId).maybeSingle();
    return (data?.tenant_id as string) ?? null;
  };

  const roomOfDecision = (decisionId: string) =>
    Object.entries(get().rooms).find(([, room]) => room.decisions.some(d => d.id === decisionId));
  const roomOfLine = (lineId: string) =>
    Object.entries(get().rooms).find(([, room]) => room.lines.some(l => l.id === lineId));

  const patchRoom = (disputeId: string, fn: (room: MediatorRoom) => MediatorRoom) =>
    set(s => (s.rooms[disputeId] ? { rooms: { ...s.rooms, [disputeId]: fn(s.rooms[disputeId]) }, error: null } : { error: null }));

  const acceptPartyView = (disputeId: string, data: unknown): true => {
    set(s => ({ partyViews: { ...s.partyViews, [disputeId]: toPartyView(data as Row) }, error: null }));
    return true;
  };

  const disputeOf = (disputeId: string) => useDisputesStore.getState().disputes.find(d => d.id === disputeId);

  /** The demo building's version of mediation_view_for: one owner's view, with everything of the other's left out. */
  const localView = (disputeId: string, partyId: string): PartyView | null => {
    const room = get().rooms[disputeId];
    const d = disputeOf(disputeId);
    if (!room || !d) return null;
    const mediator = useBuildingStore.getState().board.find(b => b.id === d.leadUserId)?.name ?? 'A board member';
    return partyViewFrom(room, d, partyId, mediator, today());
  };
  const refreshLocalView = (disputeId: string, partyId: string): boolean => {
    const view = localView(disputeId, partyId);
    if (!view) return refuse(NOT_OPEN);
    set(s => ({ partyViews: { ...s.partyViews, [disputeId]: view }, error: null }));
    return true;
  };

  /** A letter to one owner. `status: 'sent'` logs it as sent; the Outbox does not email a single unit. */
  const letterTo = (d: Pick<Dispute, 'caseId'>, p: Pick<MediationParty, 'displayName' | 'unitNumber'>, o: { template: string; subject: string; body: string; status: 'draft' | 'sent'; by: string }) => {
    useLetterStore.getState().addLetter({
      templateId: '', templateName: o.template, recipient: p.displayName || `Unit ${p.unitNumber ?? ''}`.trim(), unitNumber: p.unitNumber ?? '',
      subject: o.subject, body: o.body, status: o.status, sentDate: o.status === 'sent' ? today() : '', sentVia: 'In-app and email', createdBy: o.by, caseId: d.caseId ?? null,
    });
  };

  /** Tells both owners, in the same words and at the same moment, that a decision is waiting. Carries none of it. */
  const announce = (disputeId: string, sentBy: string) => {
    const d = disputeOf(disputeId);
    const room = get().rooms[disputeId];
    if (!d || !room) return;
    const what = d.title.replace(/^Between Unit .+? and Unit .+?: /, '');
    for (const p of room.parties) {
      letterTo(d, p, { template: NOTICE_TEMPLATE, status: 'sent', by: sentBy, subject: "The mediator's decision is ready", body: `${firstName(p.displayName)}, the mediator's decision on ${what} is ready for you under My Unit.` });
    }
  };

  return {
    rooms: {},
    partyViews: {},
    boardStatus: {},
    error: null,

    open: async ({ title, leadUserId, partyUserIds, issues, submitBy }) => {
      if (!supabase) { set({ error: NO_BACKEND }); return null; }
      const { data, error } = await supabase.rpc('mediation_open', {
        p_title: title, p_lead_user_id: leadUserId, p_party_user_ids: partyUserIds, p_issues: issues, p_submit_by: submitBy ?? null,
      });
      if (error) { fail('open', error); return null; }
      set({ error: null });
      return data as string;
    },

    openMediation: async ({ c, a, b, issues, mediator, disputeType, openedBy, openerName, today: day }) => {
      const title = mediationTitle(a.unitNumber, b.unitNumber, c.title);
      const submitBy = defaultSubmitBy(day);
      const decideBy = addDays(submitBy, DECIDE_DAYS);
      let id: string | null = null;

      if (supabase && isBackendEnabled && getActiveTenantId()) {
        if (!a.tenantUserId || !b.tenantUserId) { refuse('Both owners need an account in the building before a mediation can open.'); return null; }
        id = await get().open({ title, leadUserId: mediator.id, partyUserIds: [a.tenantUserId, b.tenantUserId], issues, submitBy });
        if (!id) return null;
        // The decision date and the kind of matter, then the action it sits beside.
        const { error } = await supabase.from('disputes').update({ decide_by: decideBy, dispute_type: disputeType }).eq('id', id);
        if (error) logDbError('mediation open dates:', { code: error.code, message: error.message });
        const { error: caseError } = await supabase.from('disputes').update({ case_id: c.id }).eq('id', id);
        if (caseError) logDbError('mediation open action link:', { code: caseError.code, message: caseError.message });
        await refreshDispute(id);
      } else {
        const d = await useDisputesStore.getState().createDispute({
          title, temperature: 'tense', track: 'mediation', caseId: c.id, disputeType, leadUserId: mediator.id,
          leadRole: mediator.title || mediator.roleKey || null, openedBy,
          parties: [a, b].map(o => ({ side: 'owner' as const, displayName: o.name || `Unit ${o.unitNumber}`, unitNumber: o.unitNumber, tenantUserId: o.tenantUserId })),
        });
        if (!d) { refuse('That could not be opened. Try again.'); return null; }
        id = d.id;
        const disputeId = d.id;
        patchDispute(disputeId, { submitBy, decideBy, invitedAt: null, checkinOn: null });
        const parties = useDisputesStore.getState().parties.filter(p => p.disputeId === disputeId)
          .map(p => ({ id: p.id, tenantUserId: p.tenantUserId, unitNumber: p.unitNumber, displayName: p.displayName }));
        const list: MediationIssue[] = issues.map((label, i) => ({ id: generateLocalId('med-'), disputeId, label, addedByPartyId: null, sortOrder: i + 1 }));
        set(s => ({ rooms: { ...s.rooms, [disputeId]: { parties, issues: list, submissions: [], decisions: [], lines: [], responses: [] } }, error: null }));
      }

      // The existing hold. A hold someone else placed is left exactly as it is.
      const cases = useIssuesStore.getState();
      if (c.status !== 'on-hold') cases.putOnHold(c.id, HOLD_REASON(id));
      cases.addComm(c.id, {
        type: 'note', subject: `Mediation opened between Unit ${a.unitNumber} and Unit ${b.unitNumber}. Mediator: ${theTitle(mediator)}.`,
        date: day, method: 'note', recipient: 'Board record', sentBy: openerName, notes: '', status: 'logged',
      });

      // Two invitations, as drafts. The mediator sends them.
      for (const o of [a, b]) {
        letterTo({ caseId: c.id }, { displayName: o.name, unitNumber: o.unitNumber }, {
          template: INVITE_TEMPLATE, status: 'draft', by: openerName, subject: 'A way to sort this out with your neighbor',
          body: invitationBody({ ownerName: o.name, actionTitle: c.title, mediatorName: mediator.name, submitBy, dateLabel: longDate(submitBy) }),
        });
      }
      return id;
    },

    loadBoardStatus: async (disputeId) => {
      if (isLocal(disputeId)) return null;
      const { data, error } = await supabase!.rpc('mediation_board_status', { p_dispute_id: disputeId });
      if (error || !data) { fail('board status', error); return null; }
      const status: BoardStatus = { disputeId, units: data.units ?? [], step: data.step, status: data.status };
      set(s => ({ boardStatus: { ...s.boardStatus, [disputeId]: status } }));
      return status;
    },

    loadRoom: async (disputeId) => {
      if (isLocal(disputeId)) return get().rooms[disputeId] ?? null;
      const from = (table: string) => supabase!.from(table).select('*').eq('dispute_id', disputeId);
      const [parties, issues, submissions, decisions, lines, responses] = await Promise.all([
        from('dispute_parties').order('created_at'),
        from('mediation_issues').order('sort_order'),
        from('mediation_submissions'),
        from('mediation_decisions').order('version'),
        from('mediation_decision_lines').order('sort_order'),
        from('mediation_responses').order('created_at'),
      ]);
      // Read on its own: a building that has not had the owners' update yet has no such table, and the rest still loads.
      const checkins = await from('mediation_checkins').order('created_at');
      const failed = [parties, issues, submissions, decisions, lines, responses].find(r => r.error);
      if (failed) { fail('load', failed.error); return null; }
      const room: MediatorRoom = {
        parties: (parties.data ?? []).map(toParty),
        issues: (issues.data ?? []).map(toIssue),
        submissions: (submissions.data ?? []).map(toSubmission),
        decisions: (decisions.data ?? []).map(toDecision),
        lines: (lines.data ?? []).map(toLine),
        responses: (responses.data ?? []).map(toResponse),
        checkins: checkins.error ? [] : (checkins.data ?? []).map((r: Row) => ({ partyId: r.party_id, holding: !!r.holding, note: r.note ?? '', createdAt: r.created_at })),
      };
      set(s => ({ rooms: { ...s.rooms, [disputeId]: room }, error: null }));
      return room;
    },

    markInvited: async (disputeId) => {
      const invitedAt = new Date().toISOString();
      if (!isLocal(disputeId)) {
        const { error } = await supabase!.from('disputes').update({ invited_at: invitedAt }).eq('id', disputeId);
        if (error) return fail('invited', error);
      }
      patchDispute(disputeId, { invitedAt });
      set({ error: null });
      return true;
    },

    enterSubmission: async (disputeId, partyId, input, enteredBy) => {
      if (!isLocal(disputeId)) {
        const { error } = await supabase!.rpc('mediation_enter_submission', {
          p_dispute_id: disputeId, p_party_id: partyId, p_rankings: input.rankings.map(r => ({ issue_id: r.issueId, rank: r.rank })),
          p_words: input.words, p_good_outcome: input.goodOutcome, p_keep_private: input.keepWordsPrivate,
        });
        if (error) return fail('enter', error);
        await Promise.all([get().loadRoom(disputeId), refreshDispute(disputeId)]);
        return true;
      }
      const room = get().rooms[disputeId];
      if (!room) return refuse(NOT_OPEN);
      if (room.decisions.some(d => d.status !== 'draft')) return refuse('A decision has been released, so submissions are closed.');
      const mine = room.issues.filter(i => !i.addedByPartyId || i.addedByPartyId === partyId);
      const ranks = input.rankings.map(r => r.rank).sort((x, y) => x - y);
      if (input.rankings.length !== mine.length || new Set(input.rankings.map(r => r.issueId)).size !== mine.length
        || ranks.some((r, i) => r !== i + 1) || input.rankings.some(r => !mine.some(i => i.id === r.issueId))) {
        return refuse(`Rank every issue once, from 1 (matters most) to ${mine.length}.`);
      }
      const row: Submission = {
        id: room.submissions.find(x => x.partyId === partyId)?.id ?? generateLocalId('med-'), disputeId, partyId,
        rankings: [...input.rankings].sort((x, y) => x.rank - y.rank), words: input.words, goodOutcome: input.goodOutcome,
        keepWordsPrivate: input.keepWordsPrivate, submittedAt: new Date().toISOString(), enteredBy,
      };
      patchRoom(disputeId, r => ({ ...r, submissions: [...r.submissions.filter(x => x.partyId !== partyId), row] }));
      const after = get().rooms[disputeId];
      if (after.parties.every(p => after.submissions.some(x => x.partyId === p.id && x.submittedAt)) && disputeOf(disputeId)?.step === 'hear') {
        patchDispute(disputeId, { step: 'trade' });
      }
      return true;
    },

    saveDraft: async (disputeId, draft, createdBy) => {
      const version = Math.max(0, ...(get().rooms[disputeId]?.decisions ?? []).map(d => d.version)) + 1;
      if (isLocal(disputeId)) {
        if (!get().rooms[disputeId]) { refuse(NOT_OPEN); return null; }
        const id = generateLocalId('med-');
        const decision: Decision = {
          id, disputeId, version, status: 'draft', reasonNote: '', commonGround: draft.commonGround, shareCommonGround: true,
          shareRankings: false, shareWords: false, releasedAt: null, createdBy,
        };
        const lines: DecisionLine[] = draft.lines.map(l => ({ ...l, id: generateLocalId('med-'), decisionId: id, disputeId, dueOn: null }));
        patchRoom(disputeId, r => ({ ...r, decisions: [...r.decisions, decision], lines: [...r.lines, ...lines] }));
        return id;
      }
      const tenantId = await tenantOf(disputeId);
      if (!tenantId) { fail('draft', { message: 'That mediation could not be found.' }); return null; }
      const { data, error } = await supabase!.from('mediation_decisions')
        .insert({ tenant_id: tenantId, dispute_id: disputeId, version, common_ground: draft.commonGround, created_by: createdBy })
        .select('id').single();
      if (error || !data) { fail('draft', error); return null; }
      const decisionId = data.id as string;
      if (draft.lines.length > 0) {
        const { error: lineError } = await supabase!.from('mediation_decision_lines')
          .insert(draft.lines.map(l => lineRow({ ...l, decisionId, disputeId, dueOn: null }, tenantId)));
        if (lineError) { fail('draft lines', lineError); return null; }
      }
      await get().loadRoom(disputeId);
      return decisionId;
    },

    updateDecision: async (decisionId, patch) => {
      const found = roomOfDecision(decisionId);
      if (!found || !isLocal(found[0])) {
        if (!supabase) { set({ error: NO_BACKEND }); return false; }
        const row: Row = {};
        if (patch.reasonNote !== undefined) row.reason_note = patch.reasonNote;
        if (patch.commonGround !== undefined) row.common_ground = patch.commonGround;
        if (patch.shareCommonGround !== undefined) row.share_common_ground = patch.shareCommonGround;
        if (patch.shareRankings !== undefined) row.share_rankings = patch.shareRankings;
        if (patch.shareWords !== undefined) row.share_words = patch.shareWords;
        const { error } = await supabase.from('mediation_decisions').update(row).eq('id', decisionId);
        if (error) return fail('decision', error);
      }
      set(s => ({
        error: null,
        rooms: Object.fromEntries(Object.entries(s.rooms).map(([id, room]) => [id, {
          ...room, decisions: room.decisions.map(d => (d.id === decisionId ? { ...d, ...patch } : d)),
        }])),
      }));
      return true;
    },

    saveLine: async (line) => {
      if (isLocal(line.disputeId)) {
        if (!get().rooms[line.disputeId]) return refuse(NOT_OPEN);
        const { id, ...rest } = line;
        patchRoom(line.disputeId, r => ({
          ...r, lines: id ? r.lines.map(l => (l.id === id ? { ...l, ...rest } : l)) : [...r.lines, { ...rest, id: generateLocalId('med-') }],
        }));
        return true;
      }
      const tenantId = await tenantOf(line.disputeId);
      if (!tenantId) return fail('line', { message: 'That mediation could not be found.' });
      const { error } = line.id
        ? await supabase!.from('mediation_decision_lines').update(lineRow(line, tenantId)).eq('id', line.id)
        : await supabase!.from('mediation_decision_lines').insert(lineRow(line, tenantId));
      if (error) return fail('line', error);
      await get().loadRoom(line.disputeId);
      return true;
    },

    removeLine: async (lineId) => {
      const found = roomOfLine(lineId);
      if (!found || !isLocal(found[0])) {
        if (!supabase) { set({ error: NO_BACKEND }); return false; }
        const { error } = await supabase.from('mediation_decision_lines').delete().eq('id', lineId);
        if (error) return fail('line', error);
      }
      set(s => ({
        error: null,
        rooms: Object.fromEntries(Object.entries(s.rooms).map(([id, room]) => [id, { ...room, lines: room.lines.filter(l => l.id !== lineId) }])),
      }));
      return true;
    },

    release: async (decisionId, sentBy) => {
      const found = roomOfDecision(decisionId);
      if (found && isLocal(found[0])) {
        const [disputeId, room] = found;
        const dec = room.decisions.find(d => d.id === decisionId)!;
        if (dec.status !== 'draft') return refuse('This decision has already been released.');
        if (!room.parties.every(p => room.submissions.some(x => x.partyId === p.id && x.submittedAt))) return refuse('A decision needs both submissions.');
        const blockers = releaseBlockers(dec, room.lines.filter(l => l.decisionId === decisionId));
        if (blockers.length > 0) return refuse(blockers[0]);
        const releasedAt = new Date().toISOString();
        patchRoom(disputeId, r => ({
          ...r, decisions: r.decisions.map(d => (d.id === decisionId ? { ...d, status: 'released', releasedAt } : d.status === 'released' ? { ...d, status: 'superseded' } : d)),
        }));
        patchDispute(disputeId, { step: 'agreement' });
        if (sentBy) announce(disputeId, sentBy);
        return true;
      }
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
      const { error } = await supabase.rpc('mediation_release', { p_decision_id: decisionId });
      if (error) return fail('release', error);
      if (found) {
        await Promise.all([get().loadRoom(found[0]), refreshDispute(found[0])]);
        if (sentBy) announce(found[0], sentBy);
      }
      return true;
    },

    revise: async (decisionId, edit, sentBy) => {
      const found = roomOfDecision(decisionId);
      const current = found?.[1].decisions.find(d => d.id === decisionId);
      if (!found || !current) return fail('revise', { message: 'Open the mediation before revising its decision.' });
      const [disputeId, room] = found;
      let next;
      try { next = nextVersion(current, room.lines, edit); } catch (e) { return fail('revise', e as Error); }

      if (isLocal(disputeId)) {
        patchRoom(disputeId, r => ({
          ...r, decisions: [...r.decisions.map(d => (d.id === decisionId ? next.superseded : d)), next.decision], lines: [...r.lines, ...next.lines],
        }));
        if (sentBy) announce(disputeId, sentBy);
        return true;
      }
      const tenantId = await tenantOf(disputeId);
      if (!tenantId) return fail('revise', { message: 'That mediation could not be found.' });

      // Written as a draft, then released by the database in one step: that
      // is what supersedes the old version and puts the new one in front of
      // both owners together.
      const d = next.decision;
      const { error } = await supabase!.from('mediation_decisions').insert({
        id: d.id, tenant_id: tenantId, dispute_id: disputeId, version: d.version, reason_note: d.reasonNote, common_ground: d.commonGround,
        share_common_ground: d.shareCommonGround, share_rankings: d.shareRankings, share_words: d.shareWords, created_by: d.createdBy,
      });
      if (error) return fail('revise', error);
      const { error: lineError } = await supabase!.from('mediation_decision_lines')
        .insert(next.lines.map(l => ({ id: l.id, ...lineRow(l, tenantId) })));
      if (lineError) { await get().loadRoom(disputeId); return fail('revise lines', lineError); }
      const { error: releaseError } = await supabase!.rpc('mediation_release', { p_decision_id: d.id });
      await get().loadRoom(disputeId);
      if (releaseError) return fail('revise release', releaseError);
      if (sentBy) announce(disputeId, sentBy);
      return true;
    },

    keepAsWritten: async (disputeId, responseId, note) => {
      const text = note.trim();
      if (!text) return refuse('Say why the line stays as written.');
      if (!isLocal(disputeId)) {
        const { error } = await supabase!.rpc('mediation_keep_as_written', { p_response_id: responseId, p_note: text });
        if (error) return fail('keep', error);
        await get().loadRoom(disputeId);
        return true;
      }
      if (!get().rooms[disputeId]) return refuse(NOT_OPEN);
      const keptAt = new Date().toISOString();
      patchRoom(disputeId, r => ({ ...r, responses: r.responses.map(x => (x.id === responseId ? { ...x, keptAt, keptNote: text } : x)) }));
      return true;
    },

    close: async (disputeId, outcome = 'resolved') => {
      if (isLocal(disputeId)) {
        const room = get().rooms[disputeId];
        const d = disputeOf(disputeId);
        if (!room || !d) return refuse(NOT_OPEN);
        if (d.status !== 'open') return refuse('This mediation is already closed.');
        if (outcome === 'resolved') {
          const dec = room.decisions.find(x => x.status === 'released');
          if (!dec || responseState(dec, room.responses, room.parties).state !== 'ready_to_close') return refuse('Both owners need to accept the decision first.');
          patchRoom(disputeId, r => ({ ...r, decisions: r.decisions.map(x => (x.id === dec.id ? { ...x, status: 'final' } : x)) }));
        }
        patchDispute(disputeId, { status: outcome, step: 'closed', closedAt: new Date().toISOString(), checkinOn: outcome === 'resolved' ? checkinOn(today()) : null });
        set({ error: null });
        return true;
      }
      const { error } = await supabase!.rpc('mediation_close', { p_dispute_id: disputeId, p_outcome: outcome });
      if (error) return fail('close', error);
      await Promise.all([get().loadRoom(disputeId), refreshDispute(disputeId)]);
      return true;
    },

    finish: async (disputeId, outcome, actorName) => {
      const before = disputeOf(disputeId);
      const parties = get().rooms[disputeId]?.parties ?? [];
      if (!(await get().close(disputeId, outcome))) return false;
      if (!before) return true;

      // Lift the hold only when it is this mediation's own.
      const cases = useIssuesStore.getState();
      const c = cases.cases.find(x => x.id === before.caseId);
      if (c) {
        if (c.status === 'on-hold' && c.holdReason === HOLD_REASON(disputeId)) cases.resumeCase(c.id);
        cases.addComm(c.id, {
          type: 'note', subject: outcome === 'resolved' ? 'Resolved by mediation.' : 'Mediation closed without a decision.',
          date: today(), method: 'note', recipient: 'Board record', sentBy: actorName, notes: '', status: 'logged',
        });
      }
      if (outcome === 'withdrawn') {
        for (const p of parties) letterTo(before, p, { template: NOTICE_TEMPLATE, status: 'draft', by: actorName, subject: 'The mediation has been closed', body: WITHDRAWN_NOTE });
      }
      return true;
    },

    extendDeadline: async (disputeId, submitBy, day) => {
      const next = extendSubmitBy(submitBy, day);
      const decideBy = addDays(next, DECIDE_DAYS);
      if (!isLocal(disputeId)) {
        const { error } = await supabase!.from('disputes').update({ submit_by: next, decide_by: decideBy }).eq('id', disputeId);
        if (error) return fail('extend', error);
      }
      patchDispute(disputeId, { submitBy: next, decideBy });
      set({ error: null });
      return true;
    },

    draftNote: (disputeId, partyId, kind, actorName) => {
      const d = disputeOf(disputeId);
      const p = get().rooms[disputeId]?.parties.find(x => x.id === partyId);
      if (!d || !p) return;
      const name = firstName(p.displayName);
      const words = {
        reminder: {
          subject: 'A reminder from the mediator',
          body: `${name}, your answers to the mediator's three questions are due${d.submitBy ? ` by ${longDate(d.submitBy)}` : ' soon'}. They are under My Unit. Only the mediator reads what you write. Your neighbor will not see it.`,
        },
        question: {
          subject: 'A question from the mediator',
          body: `${name}, the mediator has a question for you before deciding. [Write your question. Do not quote what your neighbor wrote.] You can reply to the mediator directly. Your neighbor will not see your answer.`,
        },
        kept: {
          subject: 'The mediator has answered your request',
          body: `${name}, the mediator looked again at the line you asked about. Their answer is waiting for you under My Unit.`,
        },
      }[kind];
      letterTo(d, p, { template: NOTICE_TEMPLATE, status: 'draft', by: actorName, ...words });
    },

    loadMine: async (demoUnits = []) => {
      if (!supabase) {
        const mine = new Set(demoUnits.map(u => u.trim().toLowerCase()).filter(Boolean));
        const views: PartyView[] = [];
        for (const [disputeId, room] of Object.entries(get().rooms)) {
          const me = room.parties.find(p => !!p.unitNumber && mine.has(p.unitNumber.trim().toLowerCase()));
          const view = me ? localView(disputeId, me.id) : null;
          if (view) views.push(view);
        }
        set({ partyViews: Object.fromEntries(views.map(v => [v.dispute.id, v])), error: null });
        return views;
      }
      const { data, error } = await supabase.rpc('mediation_mine');
      if (error) { fail('mine', error); return []; }
      const views = (Array.isArray(data) ? data : []).map(v => toPartyView(v as Row));
      set({ partyViews: Object.fromEntries(views.map(v => [v.dispute.id, v])), error: null });
      return views;
    },

    loadPartyView: async (disputeId) => {
      if (!supabase) {
        const partyId = get().partyViews[disputeId]?.partyId;
        const view = partyId ? localView(disputeId, partyId) : null;
        if (view) set(s => ({ partyViews: { ...s.partyViews, [disputeId]: view } }));
        return view;
      }
      const { data, error } = await supabase.rpc('mediation_party_view', { p_dispute_id: disputeId });
      if (error || !data) { fail('view', error); return null; }
      acceptPartyView(disputeId, data);
      return get().partyViews[disputeId];
    },

    submit: async (disputeId, input) => {
      if (!supabase) {
        const partyId = get().partyViews[disputeId]?.partyId;
        const room = get().rooms[disputeId];
        if (!partyId || !room) { set({ error: NO_BACKEND }); return false; }
        if (disputeOf(disputeId)?.status !== 'open') return refuse('This mediation is closed.');
        if (room.decisions.some(d => d.status !== 'draft')) return refuse('A decision has been released, so submissions are closed.');
        // This owner's own added issue: kept, renamed or removed.
        const label = input.ownIssue?.trim() || null;
        const had = room.issues.find(i => i.addedByPartyId === partyId);
        const own: MediationIssue | null = label ? { id: had?.id ?? generateLocalId('med-'), disputeId, label, addedByPartyId: partyId, sortOrder: 1000 } : null;
        const issues = [...room.issues.filter(i => i.addedByPartyId !== partyId), ...(own ? [own] : [])];
        const mine = issues.filter(i => !i.addedByPartyId || i.addedByPartyId === partyId);
        const rankings = input.rankings.map(r => ({ issueId: r.issueId === 'own' ? own?.id ?? '' : r.issueId, rank: r.rank })).sort((x, y) => x.rank - y.rank);
        if (rankings.length !== mine.length || new Set(rankings.map(r => r.issueId)).size !== mine.length
          || rankings.some((r, i) => r.rank !== i + 1) || rankings.some(r => !mine.some(i => i.id === r.issueId))) {
          return refuse(`Rank every issue once, from 1 (matters most) to ${mine.length}.`);
        }
        const row: Submission = {
          id: room.submissions.find(x => x.partyId === partyId)?.id ?? generateLocalId('med-'), disputeId, partyId, rankings,
          words: input.words, goodOutcome: input.goodOutcome, keepWordsPrivate: input.keepWordsPrivate, submittedAt: new Date().toISOString(), enteredBy: null,
        };
        patchRoom(disputeId, r => ({ ...r, issues, submissions: [...r.submissions.filter(x => x.partyId !== partyId), row] }));
        const after = get().rooms[disputeId];
        if (after.parties.every(p => after.submissions.some(x => x.partyId === p.id && x.submittedAt)) && disputeOf(disputeId)?.step === 'hear') patchDispute(disputeId, { step: 'trade' });
        return refreshLocalView(disputeId, partyId);
      }
      const { data, error } = await supabase.rpc('mediation_submit', {
        p_dispute_id: disputeId,
        p_rankings: input.rankings.map(r => ({ issue_id: r.issueId, rank: r.rank })),
        p_words: input.words,
        p_good_outcome: input.goodOutcome,
        p_keep_private: input.keepWordsPrivate,
        p_own_issue: input.ownIssue?.trim() || null,
      });
      if (error || !data) return fail('submit', error);
      return acceptPartyView(disputeId, data);
    },

    respond: async (disputeId, decisionId, response, lineId = null, reason = '') => {
      if (!supabase) {
        const partyId = get().partyViews[disputeId]?.partyId;
        const room = get().rooms[disputeId];
        if (!partyId || !room) { set({ error: NO_BACKEND }); return false; }
        const dec = room.decisions.find(d => d.id === decisionId);
        if (dec?.status !== 'released') return refuse('This is not the current decision.');
        if (room.responses.some(r => r.decisionId === decisionId && r.partyId === partyId)) return refuse('You have already answered this decision.');
        if (response === 'reconsider' && !room.lines.some(l => l.id === lineId && l.decisionId === decisionId)) return refuse('Pick the one line you want reconsidered.');
        if (response === 'reconsider' && !reason.trim()) return refuse('Say why you want that line reconsidered.');
        const row: PartyResponse = {
          id: generateLocalId('med-'), decisionId, partyId, response, lineId: response === 'reconsider' ? lineId : null,
          reason: response === 'reconsider' ? reason.trim() : '', createdAt: new Date().toISOString(), keptAt: null, keptNote: '',
        };
        patchRoom(disputeId, r => ({ ...r, responses: [...r.responses, row] }));
        return refreshLocalView(disputeId, partyId);
      }
      const { data, error } = await supabase.rpc('mediation_respond', {
        p_decision_id: decisionId, p_response: response, p_line_id: lineId, p_reason: reason,
      });
      if (error || !data) return fail('respond', error);
      return acceptPartyView(disputeId, data);
    },

    checkin: async (disputeId, holding, note = '') => {
      if (!holding && !note.trim()) return refuse('Say what has not held.');
      if (!supabase) {
        const view = get().partyViews[disputeId];
        if (!view || !get().rooms[disputeId]) { set({ error: NO_BACKEND }); return false; }
        if (!view.checkin?.due) return refuse(view.checkin?.answeredAt ? 'You have already answered.' : 'There is nothing to answer yet.');
        const row: Checkin = { partyId: view.partyId, holding, note: holding ? '' : note.trim(), createdAt: new Date().toISOString() };
        patchRoom(disputeId, r => ({ ...r, checkins: [...(r.checkins ?? []), row] }));
        return refreshLocalView(disputeId, view.partyId);
      }
      const { data, error } = await supabase.rpc('mediation_checkin', { p_dispute_id: disputeId, p_holding: holding, p_note: note.trim() });
      if (error || !data) return fail('checkin', error);
      return acceptPartyView(disputeId, data);
    },

    reset: () => set({ rooms: {}, partyViews: {}, boardStatus: {}, error: null }),
  };
});
