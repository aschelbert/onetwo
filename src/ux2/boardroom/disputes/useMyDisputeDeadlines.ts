import { useEffect, useMemo } from 'react';
import { useTenantContext } from '@/components/TenantProvider';
import { useAuthStore } from '@/store/useAuthStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import type { AgendaDispute } from '../../home/agenda';
import { nextMove, stepDue } from './defaults';
import { useLeadRoster } from './useLeadRoster';
import { mediatorDeadline } from '../mediation/stage';

/**
 * The open disputes the viewer leads, as dated items for the calendar. Empty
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
  const disputes = useDisputesStore(s => s.disputes);
  const parties = useDisputesStore(s => s.parties);
  const events = useDisputesStore(s => s.events);
  const viewer = useMemo(() => ({ id: user.id, email: user.email, name: user.name }), [user.id, user.email, user.name]);
  const { me } = useLeadRoster(viewer);
  return useMemo(() => {
    if (!on || !me) return [];
    return disputes.filter(d => d.status === 'open' && d.leadUserId === me.id).flatMap(d => {
      if (d.track === 'mediation') {
        // The mediator's own next step, from the dispute row alone.
        const step = mediatorDeadline(d);
        return step ? [{ id: d.id, title: d.title, next: step.next, due: step.due, label: 'Mediation' }] : [];
      }
      const due = stepDue(d, events);
      return due ? [{ id: d.id, title: d.title, next: nextMove(d, parties).short, due }] : [];
    });
  }, [on, me, disputes, parties, events]);
}
