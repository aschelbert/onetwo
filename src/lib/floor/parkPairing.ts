/**
 * Park it: who takes a heated item away and brings it back. One board member
 * with no declared relationship on the item, and the owner who raised the
 * concern. Pure; this only suggests, the chair confirms.
 */
import type { BoardSeat, ConflictDeclared, FloorSpeaker, ParkedPerson } from '@/types/floor';

/** Who is asked first. The president chairs and the treasurer usually owns the numbers in question, so they come last. */
export const PARK_ROLE_ORDER = ['vice_president', 'secretary', 'member_at_large', 'president', 'treasurer'] as const;

const norm = (s?: string | null) => (s ?? '').trim().toLowerCase();
/** "Vice President" and "vice_president" are the same seat. */
export const roleKey = (role: string) => norm(role).replace(/[\s-]+/g, '_');

function rank(role: string): number {
  const i = (PARK_ROLE_ORDER as readonly string[]).indexOf(roleKey(role));
  return i === -1 ? PARK_ROLE_ORDER.length : i;
}

export interface ParkPairingInput {
  board: BoardSeat[];
  /** The item's speaking queue. */
  speakers: FloorSpeaker[];
  conflictsDeclared: ConflictDeclared[];
  /** The owner who raised the concern. Left out, it is the first owner in the queue. */
  raisedBy?: Pick<FloorSpeaker, 'name' | 'kind'> & Partial<Pick<FloorSpeaker, 'unit' | 'tenantUserId'>>;
  /** Who moved the motion. They have already taken a side. */
  movedBy?: string | null;
}

export interface ParkPairing {
  /** The suggested pair: the board member first. Shorter when there is nobody to offer. */
  pair: ParkedPerson[];
  /** Board members passed over, each with one line saying why. */
  notOffered: { name: string; reason: string }[];
}

const toParked = (b: BoardSeat): ParkedPerson => ({ name: b.name, kind: 'board', ...(b.tenantUserId ? { tenantUserId: b.tenantUserId } : {}) });

export function parkPairing({ board, speakers, conflictsDeclared, raisedBy, movedBy }: ParkPairingInput): ParkPairing {
  const conflicted = new Set(conflictsDeclared.map(c => norm(c.name)));
  const mover = norm(movedBy);
  const notOffered: ParkPairing['notOffered'] = [];
  const eligible: BoardSeat[] = [];
  // A stable sort: two members at large stay in the order the board list has them.
  for (const b of [...board].sort((x, y) => rank(x.role) - rank(y.role))) {
    if (conflicted.has(norm(b.name))) notOffered.push({ name: b.name, reason: 'Declared a relationship on this item.' });
    else if (mover && norm(b.name) === mover) notOffered.push({ name: b.name, reason: 'Moved the motion.' });
    else eligible.push(b);
  }

  const owner = raisedBy?.kind === 'owner' ? raisedBy : speakers.find(s => s.kind === 'owner');
  const pair: ParkedPerson[] = [];
  if (eligible[0]) pair.push(toParked(eligible[0]));
  if (owner) {
    pair.push({ name: owner.name, kind: 'owner', ...(owner.unit ? { unit: owner.unit } : {}), ...(owner.tenantUserId ? { tenantUserId: owner.tenantUserId } : {}) });
  } else if (eligible[1]) {
    pair.push(toParked(eligible[1]));
  }
  return { pair, notOffered };
}
