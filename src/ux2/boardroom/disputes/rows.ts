/**
 * Open disputes as rows for Current Actions (pure).
 */
import type { CaseTrackerCase } from '@/types/issues';
import type { Dispute, DisputeEvent, DisputeParty } from '@/types/disputes';
import { daysBetween } from '../../runbook/model';
import { nextMove, stepDue, stepNumber, STEP_NAME, TEMPERATURE_LABEL } from './defaults';

export interface DisputeRow {
  d: Dispute;
  /** The action it sits beside, when it is loaded. */
  c?: CaseTrackerCase;
  title: string;
  /** "{action id} · Unit {unit}" */
  note: string;
  /** "Step 2 of 5 · Hear both sides" */
  where: string;
  temperature: string;
  next: string;
  /** tenant_users.id of the lead; the view turns it into a name. */
  leadUserId: string | null;
  leadRole: string | null;
  due: string | null;
  overdue: boolean;
  priority: 'High' | 'Medium';
}

export function disputeRows(disputes: Dispute[], parties: DisputeParty[], cases: CaseTrackerCase[], today: string, events: DisputeEvent[] = []): DisputeRow[] {
  return disputes
    .filter(d => d.status === 'open')
    .map(d => {
      const c = cases.find(x => x.id === d.caseId);
      const due = stepDue(d, events);
      const unit = d.unitNumber || c?.unit || '';
      return {
        d, c,
        title: d.title,
        note: [d.caseId, unit ? `Unit ${unit}` : ''].filter(Boolean).join(' · '),
        where: `Step ${stepNumber(d.step)} of 5 · ${STEP_NAME[d.step]}`,
        temperature: TEMPERATURE_LABEL[d.temperature],
        next: nextMove(d, parties).short,
        leadUserId: d.leadUserId,
        leadRole: d.leadRole,
        due,
        overdue: !!due && daysBetween(today, due) < 0,
        priority: d.temperature === 'heated' || d.temperature === 'hostile' ? 'High' as const : 'Medium' as const,
      };
    })
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.priority === b.priority ? 0 : a.priority === 'High' ? -1 : 1) || (a.due ?? '9999').localeCompare(b.due ?? '9999'));
}
