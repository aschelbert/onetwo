/**
 * The words an owner reads about a matter between them and a neighbor (pure).
 * Built only from the view the database hands that owner. The other owner is
 * "your neighbor" throughout.
 */
import type { PartyView, PartyViewLine, ResponseKind } from '@/types/mediation';
import { dayLabel } from '../../home/calendar';

const first = (name?: string | null) => (name ?? '').trim().split(/\s+/)[0] ?? '';
export const mediatorFirstName = (view: Pick<PartyView, 'mediatorName'>) => first(view.mediatorName) || 'The mediator';
const day = (iso?: string | null) => (iso ? dayLabel(iso.slice(0, 10)) : '');

/** The title without the unit numbers, so a glance at the screen does not name the neighbor's unit. */
export function ownerTitle(title: string): string {
  return title.replace(/^Between Unit .+? and Unit .+?:\s*/i, '').trim() || 'A matter between you and a neighbor';
}

/** What is waiting on this owner, if anything. */
export type OwnerTask = 'answer' | 'decision' | 'checkin' | null;

export function ownerTask(view: PartyView): OwnerTask {
  if (view.checkin?.due) return 'checkin';
  if (view.dispute.status !== 'open') return null;
  if (view.decision) return view.decision.status === 'released' && !view.decision.yourResponse ? 'decision' : null;
  return !view.submission && view.canSubmit ? 'answer' : null;
}

export const TASK_BUTTON: Record<Exclude<OwnerTask, null>, string> = {
  answer: 'Answer the three questions', decision: 'Read the decision', checkin: 'Tell the mediator',
};

export function statusLine(view: PartyView): string {
  const { dispute: d, decision } = view;
  if (view.checkin?.due) return 'It has been a month. Is it holding?';
  if (d.status === 'resolved') return `Resolved${d.closedAt ? ` on ${day(d.closedAt)}` : ''}. The agreement is under Documents for this unit.`;
  if (d.status !== 'open') return `Closed without a decision${d.closedAt ? ` on ${day(d.closedAt)}` : ''}. Nothing you wrote was shared.`;
  if (decision) {
    const mine = decision.yourResponse;
    if (!mine) return "The mediator's decision is ready.";
    if (mine.response === 'accept') return 'You accepted. Waiting for the mediator.';
    if (mine.keptAt) return 'The mediator looked again and kept it as written.';
    return 'You asked for one line to be looked at again. Waiting for the mediator.';
  }
  if (!view.submission) {
    return `${mediatorFirstName(view)} is acting as mediator and has three questions for you.${d.submitBy ? ` Please answer by ${day(d.submitBy)}.` : ''}`;
  }
  return `Your answers are in. ${view.otherSubmitted ? 'Your neighbor has' : 'Your neighbor has not yet'} answered.${d.decideBy ? ` The decision is expected by ${day(d.decideBy)}.` : ''}`;
}

export function asksLabel(asks: PartyViewLine['asks']): string {
  return asks === 'you' ? 'Asks of you' : asks === 'them' ? 'Asks of your neighbor' : 'Asks of you both';
}

/** The neighbor's answer, as much as an owner may know: that they accepted or asked. Never which line, never why. */
export function neighborAnswerLine(response: { response: ResponseKind } | null | undefined): string {
  if (!response) return '';
  return response.response === 'accept' ? 'Your neighbor accepted.' : 'Your neighbor asked for one line to be looked at again.';
}

/** The one chip Home shows an owner with something waiting. No title, no unit numbers. */
export function homeChip(views: PartyView[]): string | null {
  const tasks = views.map(ownerTask);
  if (tasks.includes('decision')) return "The mediator's decision is ready";
  if (tasks.includes('answer') || tasks.includes('checkin')) return 'A question from the mediator';
  return null;
}
