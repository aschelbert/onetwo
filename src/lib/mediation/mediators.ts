// Who on the board may be offered as the mediator between two owners.

export interface BoardMember {
  /** tenant_users.id */
  id: string;
  /** The sign-in behind the seat, when known. One person can hold more than one row. */
  userId?: string | null;
  name: string;
  unit?: string | null;
  roleKey?: string | null;
}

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
  /** The two owners' tenant_users.id or sign-in ids. Either works. */
  partyUserIds: string[];
  openMatters: OpenMatter[];
  /** Members the opener unticked, each with the reason they typed. */
  unticked?: { memberId: string; reason: string }[];
}

export interface MediatorChoice {
  eligible: BoardMember[];
  /** Each with one line saying why. */
  notOffered: { member: BoardMember; reason: string }[];
  /** Nobody on the board is clear of both owners: suggest an outside mediator. */
  suggestOutside: boolean;
}

const norm = (u: string | null | undefined) => (u ?? '').trim().toLowerCase();

/**
 * The rule every dispute lead must pass: not one of the parties and not from
 * one of their units. Returns the reason a member is out, or null.
 *
 * TODO(handoff 22): this stands in for `eligibleLeads` from the disputes
 * handoff, which was not in the repository when this was written. When 22
 * lands, call that instead so there is one rule for both tracks.
 */
function partyConflict(m: BoardMember, ctx: MediatorContext): string | null {
  const ids = new Set(ctx.partyUserIds);
  if (ids.has(m.id) || (m.userId && ids.has(m.userId))) return 'Is one of the two owners';
  const unit = norm(m.unit);
  const shared = unit ? ctx.partyUnits.find(u => norm(u) === unit) : undefined;
  if (shared) return `Lives in ${shared.trim()}`;
  return null;
}

/**
 * Board members who can mediate between these two owners. A member is not
 * offered when they are one of the owners, live in either unit, or are in an
 * open case or dispute involving either unit. Neighbours are not ruled out
 * automatically: the opener can untick someone and say why.
 */
export function eligibleMediators(boardMembers: BoardMember[], ctx: MediatorContext): MediatorChoice {
  const partyUnits = new Set(ctx.partyUnits.map(norm).filter(Boolean));
  const unticked = new Map((ctx.unticked ?? []).map(u => [u.memberId, u.reason.trim()]));
  const eligible: BoardMember[] = [];
  const notOffered: MediatorChoice['notOffered'] = [];

  for (const m of boardMembers) {
    let reason = partyConflict(m, ctx);
    if (!reason) {
      const matter = ctx.openMatters.find(x => x.memberIds.includes(m.id) && x.units.some(u => partyUnits.has(norm(u))));
      if (matter) {
        const unit = matter.units.find(u => partyUnits.has(norm(u)))!.trim();
        reason = `Is in an open ${matter.kind} involving ${unit}`;
      }
    }
    if (!reason && unticked.has(m.id)) reason = unticked.get(m.id) || 'Unticked by the person opening this';
    if (reason) notOffered.push({ member: m, reason });
    else eligible.push(m);
  }

  return { eligible, notOffered, suggestOutside: eligible.length === 0 };
}
