/**
 * The check-in a month after an agreement (pure).
 */
import type { Dispute } from '@/types/disputes';

export type CheckinState = 'waiting' | 'holding' | 'not_holding';

/** Whether it is time to ask: the dispute ended in an agreement and the day has come. */
export function checkinDue(d: Pick<Dispute, 'status' | 'checkinOn'>, today: string): boolean {
  return d.status === 'resolved' && !!d.checkinOn && d.checkinOn <= today;
}

/** One side's answer, or that it has not come yet. */
export function checkinState(d: Pick<Dispute, 'checkin'>, side: 'owner' | 'board'): CheckinState {
  const a = d.checkin?.[side];
  return !a ? 'waiting' : a.holding ? 'holding' : 'not_holding';
}

/** Either side said it is not holding. */
export const notHolding = (d: Pick<Dispute, 'checkin'>) => checkinState(d, 'owner') === 'not_holding' || checkinState(d, 'board') === 'not_holding';
