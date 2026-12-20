import { useMemo } from 'react';
import { isBackendEnabled } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { boardForLeads, memberFor, type LeadMember } from './leads';

/** The board as people who could lead a dispute, and which of them is the viewer. */
export function useLeadRoster(viewer: { id: string; email: string; name: string }): { roster: LeadMember[]; me: LeadMember | undefined } {
  const tenantUsers = useDisputesStore(s => s.roster);
  const board = useBuildingStore(s => s.board);
  const members = useAuthStore(s => s.buildingMembers);
  const roster = useMemo(() => boardForLeads({ live: isBackendEnabled, tenantUsers, board, members }), [tenantUsers, board, members]);
  const me = useMemo(() => memberFor(roster, viewer), [roster, viewer]);
  return { roster, me };
}
