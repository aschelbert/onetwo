import { describe, it, expect } from 'vitest';
import { canEnterStep, openingStep } from '@/lib/disputes/gates';
import type { DisputeParty, DisputeTerm, Temperature } from '@/types/disputes';

const party = (side: DisputeParty['side'], confirmedAt: string | null, displayName = 'Dana Ruiz') => ({ side, confirmedAt, displayName });
const term = (kind: DisputeTerm['kind'], status: DisputeTerm['status'] = 'proposed') => ({ kind, status });
const at = (temperature: Temperature) => ({ temperature });
const NOW = '2026-12-19T15:00:00Z';

describe('openingStep', () => {
  it('starts heated and hostile disputes at cool down', () => {
    expect(openingStep('hostile')).toBe('cool_down');
    expect(openingStep('heated')).toBe('cool_down');
  });
  it('starts tense and calm disputes at hear', () => {
    expect(openingStep('tense')).toBe('hear');
    expect(openingStep('calm')).toBe('hear');
  });
});

describe('canEnterStep', () => {
  it('always allows the early steps', () => {
    for (const step of ['cool_down', 'hear', 'confirm'] as const) {
      expect(canEnterStep(at('hostile'), [], step)).toEqual({ ok: true, reason: '' });
    }
  });

  describe('trade', () => {
    it('allows it once every owner has confirmed and things are calm or tense', () => {
      expect(canEnterStep(at('calm'), [party('owner', NOW), party('board', null)], 'trade').ok).toBe(true);
      expect(canEnterStep(at('tense'), [party('owner', NOW)], 'trade').ok).toBe(true);
    });

    it('does not need the board side or others to confirm', () => {
      expect(canEnterStep(at('calm'), [party('owner', NOW), party('board', null), party('other', null)], 'trade').ok).toBe(true);
    });

    it('blocks it while any owner has not confirmed, and names them', () => {
      const r = canEnterStep(at('calm'), [party('owner', NOW, 'Dana Ruiz'), party('owner', null, 'Sam Ortiz')], 'trade');
      expect(r.ok).toBe(false);
      expect(r.reason).toContain('Sam Ortiz');
      expect(r.reason).not.toContain('Dana Ruiz');
    });

    it('blocks it while heated or hostile, even when confirmed', () => {
      for (const t of ['heated', 'hostile'] as const) {
        const r = canEnterStep(at(t), [party('owner', NOW)], 'trade');
        expect(r.ok).toBe(false);
        expect(r.reason).toMatch(/heated/i);
      }
    });

    it('blocks it when there is no owner on the dispute at all', () => {
      const r = canEnterStep(at('calm'), [party('board', NOW)], 'trade');
      expect(r.ok).toBe(false);
      expect(r.reason).toBeTruthy();
    });
  });

  describe('agreement', () => {
    it('needs at least one agreed term', () => {
      expect(canEnterStep(at('calm'), [], 'agreement', [term('agreed')]).ok).toBe(true);
      expect(canEnterStep(at('calm'), [], 'agreement', [term('fixed'), term('flexible')]).ok).toBe(false);
      expect(canEnterStep(at('calm'), [], 'agreement').ok).toBe(false);
    });
  });

  describe('closed', () => {
    it('needs every agreed term accepted', () => {
      expect(canEnterStep(at('calm'), [], 'closed', [term('agreed', 'accepted'), term('agreed', 'done'), term('flexible')]).ok).toBe(true);
      const r = canEnterStep(at('calm'), [], 'closed', [term('agreed', 'accepted'), term('agreed', 'proposed')]);
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/One agreed term/);
    });

    it('ignores fixed and flexible terms that were never accepted', () => {
      expect(canEnterStep(at('calm'), [], 'closed', [term('agreed', 'accepted'), term('fixed', 'proposed')]).ok).toBe(true);
    });

    it('cannot close on nothing', () => {
      expect(canEnterStep(at('calm'), [], 'closed', []).ok).toBe(false);
    });
  });

  it('always gives a plain sentence when the answer is no', () => {
    const blocked = [
      canEnterStep(at('hostile'), [party('owner', null)], 'trade'),
      canEnterStep(at('calm'), [], 'agreement'),
      canEnterStep(at('calm'), [], 'closed', [term('agreed'), term('agreed')]),
    ];
    for (const r of blocked) {
      expect(r.ok).toBe(false);
      expect(r.reason).toMatch(/^[A-Z0-9].*\.$/);
    }
  });
});
