// Who on the board may be offered as the mediator between two owners.

import { eligibleLeads, type BoardMember, type LeadChoice } from '@/lib/disputes/neutralLead';

export type { BoardMember };

/** An open case or dispute, the units it involves and the board members in it. */
export interface OpenMatter {
  kind: 'case' | 'dispute';
  title?: string;
  units: string[];
  /** Board members involved in it: whoever leads it, is assigned to it or is a party. tenant_users.id */
  memberIds: string[];
}

export interface MediatorContext {
  /** The two owners' units. */
  partyUnits: string[];
  /** The two owners' tenant_users.id. */
  partyUserIds: string[];
  openMatters: OpenMatter[];
  /** Members the opener unticked, each with the reason they typed. */
  unticked?: { memberId: string; reason: string }[];
}

/** Same shape as a dispute lead choice: who is offered, who is not and why, and whether to look outside. */
export type MediatorChoice = LeadChoice;

const unitKey = (u?: string | null) => (u ?? '').trim().toLowerCase();

/**
 * Board members who can mediate between these two owners. Starts from the
 * rule every dispute lead must pass (not a party, not from a party's unit),
 * then also leaves out anyone who is in an open case or dispute involving
 * either unit. Neighbours are not ruled out automatically: the opener can
 * untick someone and say why.
 */
export function eligibleMediators(boardMembers: BoardMember[], ctx: MediatorContext): MediatorChoice {
  // The board is not a party in a mediation, so nobody "took the action".
  const base = eligibleLeads(boardMembers, { partyUnits: ctx.partyUnits, partyUserIds: ctx.partyUserIds, actorUserIds: [] });
  const partyUnits = new Set(ctx.partyUnits.map(unitKey).filter(Boolean));
  const unticked = new Map((ctx.unticked ?? []).map(u => [u.memberId, u.reason.trim()]));

  const eligible: BoardMember[] = [];
  const notOffered = [...base.notOffered];
  for (const m of base.eligible) {
    const matter = ctx.openMatters.find(x => x.memberIds.includes(m.id) && x.units.some(u => partyUnits.has(unitKey(u))));
    if (matter) {
      const unit = matter.units.find(u => partyUnits.has(unitKey(u)))!.trim();
      notOffered.push({ member: m, reason: `Is in an open ${matter.kind} involving unit ${unit}.` });
    } else if (unticked.has(m.id)) {
      notOffered.push({ member: m, reason: unticked.get(m.id) || 'Unticked by the person opening this.' });
    } else {
      eligible.push(m);
    }
  }

  return { eligible, notOffered, suggestOutside: eligible.length === 0 };
}
