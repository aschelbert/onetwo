import { useEffect, useMemo } from 'react';
import { useTenantContext } from '@/components/TenantProvider';
import { useAuthStore } from '@/store/useAuthStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import type { AgendaDispute } from '../../home/agenda';
import { useFinancialStore } from '@/store/useFinancialStore';
import { disputeAsks } from './rows';
import { useLeadRoster } from './useLeadRoster';

/**
 * What the disputes ask of the viewer, as dated items for the calendar. Empty
 * for owners and for buildings without disputes. Loads the disputes when the
 * calendar is the first thing a board member opens.
 */
export function useMyDisputeDeadlines(): AgendaDispute[] {
  const tenant = useTenantContext();
  const user = useAuthStore(s => s.currentUser);
  const role = useAuthStore(s => s.currentRole);
  const on = tenant?.features?.disputes === true && role !== 'RESIDENT';
  const tenantId = tenant?.id;
  useEffect(() => { if (on && tenantId) void useDisputesStore.getState().loadFromDb(tenantId); }, [on, tenantId]);
  const store = useDisputesStore();
  const invoices = useFinancialStore(s => s.unitInvoices);
  const viewer = useMemo(() => ({ id: user.id, email: user.email, name: user.name }), [user.id, user.email, user.name]);
  const { me } = useLeadRoster(viewer);
  return useMemo(() => {
    if (!on || !me) return [];
    return disputeAsks(me, { disputes: store.disputes, parties: store.parties, events: store.events, terms: store.terms, plans: store.plans, agreements: store.agreements, signatures: store.signatures, invoices }, new Date().toISOString().slice(0, 10));
  }, [on, me, store.disputes, store.parties, store.events, store.terms, store.plans, store.agreements, store.signatures, invoices]);
}
