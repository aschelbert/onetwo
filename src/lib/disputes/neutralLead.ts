/** A board member who could lead a dispute. `id` is their tenant_users.id. */
export interface BoardMember {
  id: string;
  name: string;
  /** president, vice_president, treasurer, secretary, member_at_large; none for a director without a seat. */
  roleKey?: string | null;
  unit?: string | null;
}

export interface LeadContext {
  /** Units on any side of the dispute. */
  partyUnits: string[];
  /** tenant_users.id of everyone who is a party. */
  partyUserIds: string[];
  /** Whoever posted the charge, sent the notice, or holds the case step in dispute. */
  actorUserIds: string[];
}

export interface LeadChoice {
  /** Who can lead, most suitable first. */
  eligible: BoardMember[];
  /** Who was left out, with a one-line reason each. */
  notOffered: { member: BoardMember; reason: string }[];
  /** Nobody on the board is neutral: suggest someone from outside. */
  suggestOutside: boolean;
}

/** The order leads are offered in. Anyone without one of these seats comes after. */
export const LEAD_ROLE_ORDER = ['vice_president', 'secretary', 'member_at_large', 'president', 'treasurer'];

const unitKey = (u?: string | null) => (u ?? '').trim().toLowerCase();

function roleRank(roleKey?: string | null): number {
  const i = LEAD_ROLE_ORDER.indexOf(roleKey ?? '');
  return i === -1 ? LEAD_ROLE_ORDER.length : i;
}

/** Board members who can lead a dispute without being part of it. */
export function eligibleLeads(boardMembers: BoardMember[], ctx: LeadContext): LeadChoice {
  const partyUsers = new Set(ctx.partyUserIds);
  const actors = new Set(ctx.actorUserIds);
  const units = new Set(ctx.partyUnits.map(unitKey).filter(Boolean));

  const eligible: BoardMember[] = [];
  const notOffered: LeadChoice['notOffered'] = [];

  for (const m of boardMembers) {
    if (partyUsers.has(m.id)) {
      notOffered.push({ member: m, reason: 'Is one of the people in this dispute.' });
    } else if (unitKey(m.unit) && units.has(unitKey(m.unit))) {
      notOffered.push({ member: m, reason: `Lives in unit ${(m.unit ?? '').trim()}, which is part of this dispute.` });
    } else if (actors.has(m.id)) {
      notOffered.push({ member: m, reason: 'Took the action this dispute is about.' });
    } else {
      eligible.push(m);
    }
  }

  // Array.prototype.sort is stable: members in the same seat keep the order they came in.
  eligible.sort((a, b) => roleRank(a.roleKey) - roleRank(b.roleKey));

  return { eligible, notOffered, suggestOutside: eligible.length === 0 };
}
