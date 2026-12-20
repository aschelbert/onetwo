import type { DisputeType } from '@/types/disputes';

/**
 * CATS situation ids (the `sitId` on a case, from CATS in useIssuesStore and
 * the runbook ids) to the dispute types the play library is written for.
 * Situations with no entry are not something the library speaks to directly
 * (budgeting, elections, filings) and fall back to 'any'.
 */
export const SITUATION_DISPUTE_TYPE: Record<string, DisputeType> = {
  // Money
  'delinquent-accounts': 'delinquent_accounts',
  'runbook-collections': 'delinquent_accounts',
  'special-assessments': 'special_assessment',
  'runbook-special-assessment': 'special_assessment',
  // Rules
  'covenant-violations': 'covenant_violations',
  'fine-hearings': 'fine_hearing',
  'architectural-review': 'architectural_review',
  'pet-issues': 'pet_animal',
  'governing-docs': 'governing_docs',
  'bylaw-amendment': 'governing_docs',
  'policy-update': 'governing_docs',
  'conflict-interest': 'conflict_of_interest',
  // Between neighbors
  'neighbor-conflicts': 'neighbor_conflicts',
  'damage-responsibility': 'damage_responsibility',
  'security': 'security',
  // The building
  'common-area-repairs': 'common_area_repairs',
  'preventative-maintenance': 'common_area_repairs',
  'runbook-work-order': 'common_area_repairs',
  'insurance-claims': 'insurance_claims',
  'vendor-management': 'vendor_issue',
  'runbook-vendor-onboarding': 'vendor_issue',
  'runbook-vendor-bids': 'vendor_issue',
  'amenities': 'amenities',
  'runbook-amenity-booking': 'amenities',
  // Records and moves
  'record-requests': 'records_request',
  'move-disputes': 'move_in_out',
  'scheduled-move': 'move_in_out',
};

/** The dispute type for a case's situation; 'any' when the library has nothing specific for it. */
export function disputeTypeForSituation(sitId?: string | null): DisputeType {
  return (sitId && SITUATION_DISPUTE_TYPE[sitId]) || 'any';
}
