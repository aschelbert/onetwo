import { selectPlays, type PlayContext } from '@/lib/disputes/selectPlay';
import { momentsFor, type PickerMoment } from './moments';
import type { SlotValues } from '@/lib/disputes/fillSlots';
import type { Channel, CoachPlay, Dispute, DisputeEvent, DisputeOrigin, DisputeParty, Temperature } from '@/types/disputes';
import type { CaseTrackerCase } from '@/types/issues';
import type { UnitInvoice } from '@/types/financial';
import { dayLabel } from '../../../home/calendar';
import { disputedWhat, stepDue, whatOf } from '../defaults';

/** The three ways a talk happens here. A meeting has its own coach, elsewhere. */
export type TalkChannel = Exclude<Channel, 'meeting'>;
export const TALK_CHANNELS: { id: TalkChannel; label: string }[] = [
  { id: 'call', label: 'On a call' }, { id: 'in_person', label: 'In person' }, { id: 'email', label: 'By email' },
];

/** The channel a talk most likely uses, from how the dispute started. */
export function channelOf(origin: DisputeOrigin): TalkChannel {
  if (origin === 'email') return 'email';
  if (origin === 'meeting' || origin === 'one_on_one' || origin === 'hallway') return 'in_person';
  return 'call';
}

/** What the library is asked: this moment, on this dispute, at this temperature. */
export function playContext(dispute: Pick<Dispute, 'disputeType' | 'step'>, moment: string, channel: Channel, temperature: Temperature): PlayContext {
  return { moment, temperature, disputeType: dispute.disputeType, step: dispute.step, channel };
}

/** The moment the picker opens on: the first of the short list the library has a play for. */
export function firstWithPlay(plays: CoachPlay[], dispute: Pick<Dispute, 'disputeType' | 'step' | 'temperature'>, channel: Channel): PickerMoment {
  const short = momentsFor(dispute.step, channel);
  return short.find(m => selectPlays(plays, playContext(dispute, m, channel, dispute.temperature)).length > 0) ?? short[0];
}

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export interface SlotBuilding {
  unitCount?: number;
  invoices?: Pick<UnitInvoice, 'id' | 'description' | 'amount' | 'paidAmount'>[];
  events?: Pick<DisputeEvent, 'disputeId' | 'kind' | 'body' | 'createdAt'>[];
}

/**
 * What the app knows for the blanks in a play. Anything missing is left out,
 * so fillSlots shows it as a bracketed prompt instead of a wrong value.
 */
export function slotValues(
  dispute: Pick<Dispute, 'id' | 'title' | 'unitNumber' | 'legalRef' | 'step' | 'openedAt'>,
  action: Pick<CaseTrackerCase, 'title' | 'linkedInvoiceIds' | 'unit'> | undefined,
  owner: Pick<DisputeParty, 'displayName'> | undefined,
  lead: { name: string } | undefined,
  building: SlotBuilding = {},
): SlotValues {
  const invoices = building.invoices ?? [];
  const linked = invoices.filter(i => (action?.linkedInvoiceIds ?? []).includes(i.id));
  const balance = Math.round(linked.reduce((sum, i) => sum + (i.amount - (i.paidAmount ?? 0)), 0) * 100) / 100;
  const due = stepDue(dispute, building.events ?? []);
  return {
    first_name: (owner?.displayName ?? '').trim().split(/\s+/)[0] || undefined,
    unit: dispute.unitNumber || action?.unit || undefined,
    item: (action ? disputedWhat(action, invoices) : whatOf(dispute.title)) || undefined,
    amount: balance > 0 ? money(balance) : undefined,
    rule: dispute.legalRef || undefined,
    issue: action?.title || undefined,
    neutral_lead: lead?.name || undefined,
    unit_count: building.unitCount ? String(building.unitCount) : undefined,
    date: due ? dayLabel(due) : undefined,
  };
}
