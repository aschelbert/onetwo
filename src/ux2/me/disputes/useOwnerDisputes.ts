import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTenantContext } from '@/components/TenantProvider';
import { supabase, isBackendEnabled } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { useFinancialStore } from '@/store/useFinancialStore';
import { boardForLeads } from '../../boardroom/disputes/leads';
import { concernFromRpc, ownerConcerns, type OwnerConcern } from './ownerView';

export type OwnerResult = { ok: true } | { ok: false; error: string };
const fail = (error: string): OwnerResult => ({ ok: false, error });

export interface OwnerDisputes {
  rows: OwnerConcern[];
  answer: (id: string, ok: boolean, correction: string) => Promise<OwnerResult>;
  sign: (c: OwnerConcern, typedName: string) => Promise<OwnerResult>;
  termDone: (termId: string) => Promise<OwnerResult>;
  checkin: (id: string, holding: boolean, note: string) => Promise<OwnerResult>;
}

/**
 * An owner's concerns for their units. On a live building everything goes
 * through the owner functions, because owners cannot read the dispute tables.
 * The demo building keeps disputes in memory, so it reads them directly.
 */
export function useOwnerDisputes(units: string[], today: string): OwnerDisputes {
  const tenant = useTenantContext();
  const on = tenant?.features?.disputesOwner === true;
  const live = isBackendEnabled && !!supabase;
  const [remote, setRemote] = useState<OwnerConcern[]>([]);

  const load = useCallback(async () => {
    if (!on || !live || !supabase) return;
    const { data, error } = await supabase.rpc('owner_disputes');
    if (error || !Array.isArray(data)) { setRemote([]); return; }
    const full = await Promise.all((data as { id: string }[]).map(r => supabase!.rpc('owner_dispute', { p_dispute_id: r.id })));
    setRemote(full.map(r => r.data).filter(Boolean).map(j => concernFromRpc(j as Record<string, unknown>)));
  }, [on, live]);
  useEffect(() => { void load(); }, [load]);

  const store = useDisputesStore();
  const invoices = useFinancialStore(s => s.unitInvoices);
  const board = useBuildingStore(s => s.board);
  const members = useAuthStore(s => s.buildingMembers);
  const user = useAuthStore(s => s.currentUser);
  const unitsKey = units.join('|');
  const local = useMemo(() => {
    if (!on || live) return [];
    const roster = boardForLeads({ live: false, board, members });
    return ownerConcerns(unitsKey.split('|'), {
      disputes: store.disputes, parties: store.parties, terms: store.terms, agreements: store.agreements, signatures: store.signatures, plans: store.plans,
      invoices, today, leadOf: d => roster.find(m => m.id === d.leadUserId),
    });
  }, [on, live, unitsKey, store.disputes, store.parties, store.terms, store.agreements, store.signatures, store.plans, invoices, board, members, today]);

  const call = async (fn: string, args: Record<string, unknown>): Promise<OwnerResult> => {
    if (!supabase) return fail('failed');
    const { data, error } = await supabase.rpc(fn, args);
    const r = data as { success?: boolean; error?: string } | null;
    await load();
    return error || !r?.success ? fail(r?.error ?? 'failed') : { ok: true };
  };

  return {
    rows: live ? remote : local,
    answer: async (id, ok, correction) => {
      if (live) return call('owner_dispute_confirm', { p_dispute_id: id, p_ok: ok, p_correction: ok ? null : correction });
      const p = store.parties.find(x => x.disputeId === id && x.side === 'owner');
      if (!p) return fail('not_found');
      await store.recordAnswerByHand(p.id, [], ok, correction, null, 'owner');
      return { ok: true };
    },
    sign: async (c, typedName) => {
      if (!c.agreement) return fail('not_found');
      if (live) return call('owner_dispute_sign', { p_agreement_id: c.agreement.id, p_typed_name: typedName, p_body_hash: c.agreement.bodyHash });
      const r = await store.signAsOwner(c.agreement.id, typedName, c.agreement.bodyHash);
      return r.ok ? { ok: true } : fail(r.error);
    },
    termDone: async termId => {
      if (live) return call('owner_term_done', { p_term_id: termId });
      await store.markTermDone(termId, null, { id: null, userId: user.id, name: user.name });
      return { ok: true };
    },
    checkin: async (id, holding, note) => {
      if (live) return call('owner_dispute_checkin', { p_dispute_id: id, p_holding: holding, p_note: note });
      await store.recordCheckin(id, 'owner', holding, note);
      return { ok: true };
    },
  };
}
