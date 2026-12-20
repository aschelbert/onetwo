import { create } from 'zustand';
import { supabase, logDbError } from '@/lib/supabase';
import type {
  BoardStatus, Decision, DecisionLine, MediationIssue, MediationParty, PartyResponse, PartyView,
  ResponseKind, Submission, SubmitRanking,
} from '@/types/mediation';
import type { DraftDecision } from '@/lib/mediation/draftDecision';
import { nextVersion, type LineEdit } from '@/lib/mediation/responses';
import { extendSubmitBy } from '@/lib/mediation/deadlines';

/** Everything the mediator sees for one mediation. Only the mediator's session gets rows back. */
export interface MediatorRoom {
  parties: MediationParty[];
  issues: MediationIssue[];
  submissions: Submission[];
  decisions: Decision[];
  lines: DecisionLine[];
  responses: PartyResponse[];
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
  loadBoardStatus: (disputeId: string) => Promise<BoardStatus | null>;

  // Mediator
  loadRoom: (disputeId: string) => Promise<MediatorRoom | null>;
  /** Saves the template draft as the next version. Returns the decision id. */
  saveDraft: (disputeId: string, draft: DraftDecision, createdBy: string | null) => Promise<string | null>;
  updateDecision: (decisionId: string, patch: Partial<Pick<Decision, 'reasonNote' | 'commonGround' | 'shareCommonGround' | 'shareRankings' | 'shareWords'>>) => Promise<boolean>;
  /** Adds a line to a draft, or changes one that is there. */
  saveLine: (line: Omit<DecisionLine, 'id'> & { id?: string }) => Promise<boolean>;
  removeLine: (lineId: string) => Promise<boolean>;
  /** Both owners receive it at the same moment. */
  release: (decisionId: string) => Promise<boolean>;
  /** Issues the decision again as the next version with one line edited. */
  revise: (decisionId: string, edit: LineEdit) => Promise<boolean>;
  close: (disputeId: string, outcome?: 'resolved' | 'withdrawn' | 'escalated') => Promise<boolean>;
  /** Five more days for a side that has not submitted. */
  extendDeadline: (disputeId: string, submitBy: string, today: string) => Promise<boolean>;

  // Owner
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
  goodOutcome: r.good_outcome ?? '', keepWordsPrivate: r.keep_words_private !== false, submittedAt: r.submitted_at ?? null,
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
});

/** mediation_party_view's reply, in the app's casing. */
export function toPartyView(v: Row): PartyView {
  const d = v.decision as Row | null;
  return {
    dispute: {
      id: v.dispute.id, title: v.dispute.title, step: v.dispute.step, status: v.dispute.status,
      submitBy: v.dispute.submit_by ?? null, decideBy: v.dispute.decide_by ?? null, checkinOn: v.dispute.checkin_on ?? null,
    },
    mediatorName: v.mediator_name ?? '',
    partyId: v.party_id,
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
      lines: (d.lines ?? []).map((l: Row) => ({ id: l.id, body: l.body, asks: l.asks, dueOn: l.due_on ?? null })),
      commonGround: d.common_ground ?? null,
      otherRankings: d.other_rankings ? d.other_rankings.map((r: Row) => ({ issueId: r.issue_id, label: r.label, rank: Number(r.rank) })) : null,
      otherWords: d.other_words ?? null,
      yourResponse: d.your_response ? { response: d.your_response.response, lineId: d.your_response.line_id ?? null, reason: d.your_response.reason ?? '', createdAt: d.your_response.created_at } : null,
      otherResponse: d.other_response ? { response: d.other_response.response, createdAt: d.other_response.created_at } : null,
    } : null,
  };
}

const lineRow = (l: Omit<DecisionLine, 'id'>, tenantId: string): Row => ({
  tenant_id: tenantId, decision_id: l.decisionId, dispute_id: l.disputeId, body: l.body, asks_party_id: l.asksPartyId,
  due_on: l.dueOn, basis: l.basis, issue_id: l.issueId, sort_order: l.sortOrder,
});

const NO_BACKEND = 'Mediation needs the building to be online.';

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

  const tenantOf = async (disputeId: string): Promise<string | null> => {
    const { data } = await supabase!.from('disputes').select('tenant_id').eq('id', disputeId).maybeSingle();
    return (data?.tenant_id as string) ?? null;
  };

  const roomOfDecision = (decisionId: string) =>
    Object.entries(get().rooms).find(([, room]) => room.decisions.some(d => d.id === decisionId));

  const acceptPartyView = (disputeId: string, data: unknown): true => {
    set(s => ({ partyViews: { ...s.partyViews, [disputeId]: toPartyView(data as Row) }, error: null }));
    return true;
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

    loadBoardStatus: async (disputeId) => {
      if (!supabase) return null;
      const { data, error } = await supabase.rpc('mediation_board_status', { p_dispute_id: disputeId });
      if (error || !data) { fail('board status', error); return null; }
      const status: BoardStatus = { disputeId, units: data.units ?? [], step: data.step, status: data.status };
      set(s => ({ boardStatus: { ...s.boardStatus, [disputeId]: status } }));
      return status;
    },

    loadRoom: async (disputeId) => {
      if (!supabase) return null;
      const from = (table: string) => supabase!.from(table).select('*').eq('dispute_id', disputeId);
      const [parties, issues, submissions, decisions, lines, responses] = await Promise.all([
        from('dispute_parties').order('created_at'),
        from('mediation_issues').order('sort_order'),
        from('mediation_submissions'),
        from('mediation_decisions').order('version'),
        from('mediation_decision_lines').order('sort_order'),
        from('mediation_responses').order('created_at'),
      ]);
      const failed = [parties, issues, submissions, decisions, lines, responses].find(r => r.error);
      if (failed) { fail('load', failed.error); return null; }
      const room: MediatorRoom = {
        parties: (parties.data ?? []).map(toParty),
        issues: (issues.data ?? []).map(toIssue),
        submissions: (submissions.data ?? []).map(toSubmission),
        decisions: (decisions.data ?? []).map(toDecision),
        lines: (lines.data ?? []).map(toLine),
        responses: (responses.data ?? []).map(toResponse),
      };
      set(s => ({ rooms: { ...s.rooms, [disputeId]: room }, error: null }));
      return room;
    },

    saveDraft: async (disputeId, draft, createdBy) => {
      if (!supabase) { set({ error: NO_BACKEND }); return null; }
      const tenantId = await tenantOf(disputeId);
      if (!tenantId) { fail('draft', { message: 'That mediation could not be found.' }); return null; }
      const version = Math.max(0, ...(get().rooms[disputeId]?.decisions ?? []).map(d => d.version)) + 1;
      const { data, error } = await supabase.from('mediation_decisions')
        .insert({ tenant_id: tenantId, dispute_id: disputeId, version, common_ground: draft.commonGround, created_by: createdBy })
        .select('id').single();
      if (error || !data) { fail('draft', error); return null; }
      const decisionId = data.id as string;
      if (draft.lines.length > 0) {
        const { error: lineError } = await supabase.from('mediation_decision_lines')
          .insert(draft.lines.map(l => lineRow({ ...l, decisionId, disputeId, dueOn: null }, tenantId)));
        if (lineError) { fail('draft lines', lineError); return null; }
      }
      await get().loadRoom(disputeId);
      return decisionId;
    },

    updateDecision: async (decisionId, patch) => {
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
      const row: Row = {};
      if (patch.reasonNote !== undefined) row.reason_note = patch.reasonNote;
      if (patch.commonGround !== undefined) row.common_ground = patch.commonGround;
      if (patch.shareCommonGround !== undefined) row.share_common_ground = patch.shareCommonGround;
      if (patch.shareRankings !== undefined) row.share_rankings = patch.shareRankings;
      if (patch.shareWords !== undefined) row.share_words = patch.shareWords;
      const { error } = await supabase.from('mediation_decisions').update(row).eq('id', decisionId);
      if (error) return fail('decision', error);
      set(s => ({
        error: null,
        rooms: Object.fromEntries(Object.entries(s.rooms).map(([id, room]) => [id, {
          ...room, decisions: room.decisions.map(d => (d.id === decisionId ? { ...d, ...patch } : d)),
        }])),
      }));
      return true;
    },

    saveLine: async (line) => {
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
      const tenantId = await tenantOf(line.disputeId);
      if (!tenantId) return fail('line', { message: 'That mediation could not be found.' });
      const { error } = line.id
        ? await supabase.from('mediation_decision_lines').update(lineRow(line, tenantId)).eq('id', line.id)
        : await supabase.from('mediation_decision_lines').insert(lineRow(line, tenantId));
      if (error) return fail('line', error);
      await get().loadRoom(line.disputeId);
      return true;
    },

    removeLine: async (lineId) => {
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
      const { error } = await supabase.from('mediation_decision_lines').delete().eq('id', lineId);
      if (error) return fail('line', error);
      set(s => ({
        error: null,
        rooms: Object.fromEntries(Object.entries(s.rooms).map(([id, room]) => [id, { ...room, lines: room.lines.filter(l => l.id !== lineId) }])),
      }));
      return true;
    },

    release: async (decisionId) => {
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
      const { error } = await supabase.rpc('mediation_release', { p_decision_id: decisionId });
      if (error) return fail('release', error);
      const found = roomOfDecision(decisionId);
      if (found) await get().loadRoom(found[0]);
      return true;
    },

    revise: async (decisionId, edit) => {
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
      const found = roomOfDecision(decisionId);
      const current = found?.[1].decisions.find(d => d.id === decisionId);
      if (!found || !current) return fail('revise', { message: 'Open the mediation before revising its decision.' });
      const [disputeId, room] = found;
      let next;
      try { next = nextVersion(current, room.lines, edit); } catch (e) { return fail('revise', e as Error); }
      const tenantId = await tenantOf(disputeId);
      if (!tenantId) return fail('revise', { message: 'That mediation could not be found.' });

      // Written as a draft, then released by the database in one step: that
      // is what supersedes the old version and puts the new one in front of
      // both owners together.
      const d = next.decision;
      const { error } = await supabase.from('mediation_decisions').insert({
        id: d.id, tenant_id: tenantId, dispute_id: disputeId, version: d.version, reason_note: d.reasonNote, common_ground: d.commonGround,
        share_common_ground: d.shareCommonGround, share_rankings: d.shareRankings, share_words: d.shareWords, created_by: d.createdBy,
      });
      if (error) return fail('revise', error);
      const { error: lineError } = await supabase.from('mediation_decision_lines')
        .insert(next.lines.map(l => ({ id: l.id, ...lineRow(l, tenantId) })));
      if (lineError) { await get().loadRoom(disputeId); return fail('revise lines', lineError); }
      const { error: releaseError } = await supabase.rpc('mediation_release', { p_decision_id: d.id });
      await get().loadRoom(disputeId);
      if (releaseError) return fail('revise release', releaseError);
      return true;
    },

    close: async (disputeId, outcome = 'resolved') => {
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
      const { error } = await supabase.rpc('mediation_close', { p_dispute_id: disputeId, p_outcome: outcome });
      if (error) return fail('close', error);
      await get().loadRoom(disputeId);
      return true;
    },

    extendDeadline: async (disputeId, submitBy, today) => {
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
      const { error } = await supabase.from('disputes').update({ submit_by: extendSubmitBy(submitBy, today) }).eq('id', disputeId);
      if (error) return fail('extend', error);
      set({ error: null });
      return true;
    },

    loadPartyView: async (disputeId) => {
      if (!supabase) return null;
      const { data, error } = await supabase.rpc('mediation_party_view', { p_dispute_id: disputeId });
      if (error || !data) { fail('view', error); return null; }
      acceptPartyView(disputeId, data);
      return get().partyViews[disputeId];
    },

    submit: async (disputeId, input) => {
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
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
      if (!supabase) { set({ error: NO_BACKEND }); return false; }
      const { data, error } = await supabase.rpc('mediation_respond', {
        p_decision_id: decisionId, p_response: response, p_line_id: lineId, p_reason: reason,
      });
      if (error || !data) return fail('respond', error);
      return acceptPartyView(disputeId, data);
    },

    reset: () => set({ rooms: {}, partyViews: {}, boardStatus: {}, error: null }),
  };
});
