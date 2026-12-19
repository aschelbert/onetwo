import { describe, it, expect } from 'vitest';
import { disputeTypeForSituation, SITUATION_DISPUTE_TYPE } from '@/lib/disputes/typeMap';
import { DISPUTE_TYPES } from '@/types/disputes';
import { CATS } from '@/store/useIssuesStore';

describe('disputeTypeForSituation', () => {
  it('maps situations to the library keys', () => {
    expect(disputeTypeForSituation('delinquent-accounts')).toBe('delinquent_accounts');
    expect(disputeTypeForSituation('damage-responsibility')).toBe('damage_responsibility');
    expect(disputeTypeForSituation('pet-issues')).toBe('pet_animal');
    expect(disputeTypeForSituation('runbook-collections')).toBe('delinquent_accounts');
  });

  it('falls back to any for situations the library does not speak to', () => {
    expect(disputeTypeForSituation('annual-budgeting')).toBe('any');
    expect(disputeTypeForSituation('custom-123')).toBe('any');
    expect(disputeTypeForSituation('')).toBe('any');
    expect(disputeTypeForSituation(null)).toBe('any');
    expect(disputeTypeForSituation(undefined)).toBe('any');
  });

  it('only maps to keys the library uses', () => {
    for (const key of Object.values(SITUATION_DISPUTE_TYPE)) expect(DISPUTE_TYPES).toContain(key);
  });

  it('only names situations that exist (CATS ids, or runbook ids)', () => {
    const real = new Set(CATS.flatMap(c => c.sits.map(s => s.id)));
    for (const sitId of Object.keys(SITUATION_DISPUTE_TYPE)) {
      if (!sitId.startsWith('runbook-')) expect(real, sitId).toContain(sitId);
    }
  });

  it('reaches every specific library key from at least one situation', () => {
    const reached = new Set(Object.values(SITUATION_DISPUTE_TYPE));
    for (const key of DISPUTE_TYPES) if (key !== 'any') expect(reached, key).toContain(key);
  });
});
