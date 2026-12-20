/**
 * Late fees stop on a disputed charge while its dispute is open (pure).
 */
import type { Dispute } from '@/types/disputes';
import type { CaseTrackerCase } from '@/types/issues';

const unitKey = (u?: string | null) => (u ?? '').trim().toLowerCase();

/**
 * True when an open dispute with fees paused is on that unit and its action
 * links this invoice. An action with no linked invoices pauses every invoice
 * on the unit, because nothing says which charge is in dispute.
 */
export function isFeePaused(
  unitNumber: string,
  invoiceId: string,
  disputes: Pick<Dispute, 'status' | 'feesPaused' | 'unitNumber' | 'caseId'>[],
  cases: Pick<CaseTrackerCase, 'id' | 'linkedInvoiceIds'>[],
): boolean {
  const unit = unitKey(unitNumber);
  if (!unit) return false;
  return disputes.some(d => {
    if (d.status !== 'open' || !d.feesPaused || unitKey(d.unitNumber) !== unit) return false;
    const linked = cases.find(c => c.id === d.caseId)?.linkedInvoiceIds ?? [];
    return linked.length === 0 || linked.includes(invoiceId);
  });
}
