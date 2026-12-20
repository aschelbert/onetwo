/**
 * Who can lead a dispute (pure). Builds the board list `eligibleLeads` reads
 * and works out who is already part of the action.
 */
import { eligibleLeads, type BoardMember, type LeadChoice } from '@/lib/disputes/neutralLead';
import type { CaseTrackerCase } from '@/types/issues';

/** A board member as the dispute screens name them. `id` is tenant_users.id on a live building. */
export interface LeadMember extends BoardMember {
  /** "Vice President"; empty for a director without a seat. */
  title: string;
  email?: string;
  /** The sign-in account behind the row, on a live building. */
  userId?: string | null;
}

/** A `tenant_users` row, as the board can read it. */
export interface TenantUserRow {
  id: string; user_id?: string | null; role?: string | null; role_key?: string | null; board_title?: string | null;
  unit?: string | null; name?: string | null; email?: string | null; status?: string | null;
}

const SEAT_TITLE: Record<string, string> = {
  president: 'President', vice_president: 'Vice President', treasurer: 'Treasurer', secretary: 'Secretary', member_at_large: 'Member at Large',
};
/** "Vice President" to vice_president. */
export const roleKeyOf = (title?: string | null) => (title ?? '').trim().toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '') || null;

export interface LeadSources {
  /** True on a live building, where the list comes from `tenant_users`. */
  live: boolean;
  tenantUsers?: TenantUserRow[];
  /** The demo building's board (useBuildingStore.board). */
  board?: { id: string; name: string; role: string; email?: string }[];
  /** The demo building's members, for each board member's unit. */
  members?: { name: string; email: string; unit: string }[];
}

/** The board, as people who could lead. */
export function boardForLeads(src: LeadSources): LeadMember[] {
  if (src.live) {
    return (src.tenantUsers ?? [])
      .filter(u => u.role === 'board_member' && (u.status ?? 'active') !== 'inactive' && (u.role_key || u.board_title))
      .map(u => {
        const roleKey = u.role_key || roleKeyOf(u.board_title);
        return { id: u.id, name: u.name || u.email || 'Board member', roleKey, unit: u.unit ?? null, title: u.board_title || SEAT_TITLE[roleKey ?? ''] || '', email: u.email ?? undefined, userId: u.user_id ?? null };
      });
  }
  return (src.board ?? []).map(b => {
    const m = (src.members ?? []).find(x => (!!b.email && x.email === b.email) || x.name === b.name);
    return { id: b.id, name: b.name, roleKey: roleKeyOf(b.role), unit: m?.unit || null, title: b.role, email: b.email };
  });
}

/** The roster row for the signed-in person, if they are on it. */
export function memberFor(roster: LeadMember[], who: { id?: string; email?: string; name?: string }): LeadMember | undefined {
  return roster.find(m => !!who.id && (m.id === who.id || m.userId === who.id))
    ?? roster.find(m => !!who.email && !!m.email && m.email.toLowerCase() === who.email.toLowerCase())
    ?? roster.find(m => !!who.name && m.name === who.name);
}

/** The action's assignee, when it resolves to someone on the board: by name, else by the seat it is assigned to. */
export function assigneeOf(c: Pick<CaseTrackerCase, 'assignedTo' | 'assignedRole'>, roster: LeadMember[]): LeadMember | undefined {
  if (c.assignedTo) { const byName = roster.find(m => m.name === c.assignedTo); if (byName) return byName; }
  const seat = roleKeyOf(c.assignedRole);
  const holders = seat ? roster.filter(m => m.roleKey === seat) : [];
  return holders.length === 1 ? holders[0] : undefined;
}

/**
 * Who can lead a dispute on this action. The assignee is a party to it, so
 * they are never offered; neither is a board member who lives in the unit.
 * Invoices do not record who posted them, so that person cannot be named.
 */
export interface LeadMemberChoice extends Omit<LeadChoice, 'eligible' | 'notOffered'> { eligible: LeadMember[]; notOffered: { member: LeadMember; reason: string }[] }

export function leadChoice(c: Pick<CaseTrackerCase, 'assignedTo' | 'assignedRole'>, unit: string, roster: LeadMember[]): LeadMemberChoice {
  const assignee = assigneeOf(c, roster);
  const choice = eligibleLeads(roster, { partyUnits: unit ? [unit] : [], partyUserIds: [], actorUserIds: assignee ? [assignee.id] : [] });
  // eligibleLeads hands back the same objects it was given, so they are still roster members.
  return choice as LeadMemberChoice;
}

/** "the Vice President", or the person's name when they hold no seat. */
export const theTitle = (m: Pick<LeadMember, 'title' | 'name'>) => (m.title ? `the ${m.title}` : m.name);
