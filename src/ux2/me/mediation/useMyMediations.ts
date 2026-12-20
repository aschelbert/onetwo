import { useEffect, useMemo } from 'react';
import { useTenantContext } from '@/components/TenantProvider';
import { useAuthStore } from '@/store/useAuthStore';
import { useMediationStore } from '@/store/useMediationStore';
import type { PartyView } from '@/types/mediation';

/**
 * The signed-in owner's own mediations, each as the sealed view the database
 * hands that owner. Empty where mediation is off. Nothing else is read.
 */
export function useMyMediations(): PartyView[] {
  const on = useTenantContext()?.features?.mediation === true;
  const linked = useAuthStore(s => s.currentUser.linkedUnits);
  const unit = useAuthStore(s => s.currentUser.unitNumber);
  const userId = useAuthStore(s => s.currentUser.id);
  const units = useMemo(() => [...new Set([...(linked ?? []), unit].filter((u): u is string => !!u))], [linked, unit]);
  const key = units.join('|');
  useEffect(() => { if (on) void useMediationStore.getState().loadMine(units); }, [on, userId, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const views = useMediationStore(s => s.partyViews);
  return useMemo(() => (on ? Object.values(views) : []), [on, views]);
}
