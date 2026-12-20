import { describe, expect, it } from 'vitest';
import {
  actorNote, coolingNote, defaultTitle, HOLD_REASON, interestSuggestions, nextMove, originGuess, ownerStatusLine, recentHardTalk,
  stepDue, stepNumber, termSuggestions, unknownSuggestions,
} from '@/ux2/boardroom/disputes/defaults';
import type { CaseComm } from '@/types/issues';
import type { DisputeEvent, DisputeParty } from '@/types/disputes';

const comm = (over: Partial<CaseComm>): CaseComm => ({ id: 'cm1', type: 'notice', subject: 'S', date: '2026-12-01', method: 'email', recipient: '', sentBy: '', notes: '', status: 'sent', ...over });
const event = (over: Partial<DisputeEvent>): DisputeEvent => ({ id: 'e1', disputeId: 'd1', kind: 'note', body: '', tempBefore: null, tempAfter: null, playId: null, moment: null, createdBy: null, createdAt: '2026-12-10T09:00:00Z', ...over });
const party = (side: 'owner' | 'board', positionText = ''): DisputeParty => ({ id: side, disputeId: 'd1', side, tenantUserId: null, unitNumber: null, displayName: side === 'owner' ? 'Dana Reyes' : 'The board', positionText, interests: [], summaryText: null, summarySentAt: null, confirmedAt: null, correctionText: null });

describe('originGuess', () => {
  it('takes the newest communication when it was a call or an email', () => {
    expect(originGuess({ comms: [comm({ id: 'a', date: '2026-12-01', method: 'email' }), comm({ id: 'b', date: '2026-12-05', method: 'phone' })] })).toEqual({ origin: 'call', commId: 'b', date: '2026-12-05' });
    expect(originGuess({ comms: [comm({ id: 'a', method: 'email' })] })?.origin).toBe('email');
  });
  it('guesses nothing when the newest entry is a posted notice, or there is none', () => {
    expect(originGuess({ comms: [comm({ id: 'a', date: '2026-12-01', method: 'phone' }), comm({ id: 'b', date: '2026-12-02', method: 'certified mail' })] })).toBeNull();
    expect(originGuess({ comms: [] })).toBeNull();
  });
  it('counts as a recent hard talk only today or yesterday', () => {
    const c = { comms: [comm({ date: '2026-12-09', method: 'phone' })] };
    expect(recentHardTalk(c, '2026-12-10')?.origin).toBe('call');
    expect(recentHardTalk(c, '2026-12-11')).toBeNull();
  });
});

describe('defaultTitle and the words around it', () => {
  it('names the linked charge, lower-cased, else the action title', () => {
    const c = { title: 'Late fee question', unit: '4B', linkedInvoiceIds: ['i1'] };
    expect(defaultTitle(c, [{ id: 'i1', description: 'Late fee · November 2026' }])).toBe('Unit 4B disputes late fee · november 2026');
    expect(defaultTitle({ ...c, linkedInvoiceIds: [] }, [])).toBe('Unit 4B disputes Late fee question');
  });
  it('holds the action under a reason only this dispute owns', () => {
    expect(HOLD_REASON('d1')).toBe('Dispute open · d1');
  });
  it('says the viewer is assigned, by name or by seat, and nothing otherwise', () => {
    expect(actorNote({ assignedTo: 'Robert Mitchell', assignedRole: 'President' }, { name: 'Robert Mitchell', role: 'President' })).toBe('You are assigned this action');
    expect(actorNote({ assignedRole: 'Treasurer' }, { name: 'David Chen', role: 'Treasurer' })).toBe('You are assigned this action');
    expect(actorNote({ assignedTo: 'Robert Mitchell', assignedRole: 'President' }, { name: 'Jennifer Adams', role: 'Vice President' })).toBe('');
  });
  it('tells the owner only that it is under review, and about fees when they are paused', () => {
    expect(ownerStatusLine({ feesPaused: true }, 'the late fee')).toBe('The board is reviewing your concern about the late fee. Late fees on it are paused while this is open.');
    expect(ownerStatusLine({ feesPaused: false }, 'the late fee')).toBe('The board is reviewing your concern about the late fee.');
  });
  it('writes the cooling-off note with first names, and mentions fees only when they are paused', () => {
    const n = coolingNote({ ownerName: 'Dana Reyes', what: 'the late fee', leadName: 'Jennifer Adams', feesPaused: true });
    expect(n.subject).toBe('About our conversation on the late fee');
    expect(n.body).toContain('Hello Dana,');
    expect(n.body).toContain('and late fees on it are paused while we sort this out');
    expect(n.body).toContain('Jennifer, who was not part of the original decision');
    expect(coolingNote({ ownerName: 'Dana', what: 'x', leadName: 'J', feesPaused: false }).body).not.toContain('late fees');
  });
});

describe('suggestions', () => {
  it('offers both kinds of term, and counts the units for a money dispute', () => {
    const t = termSuggestions('delinquent_accounts', { unit: '4B' }, 24);
    expect(t.some(x => x.kind === 'fixed')).toBe(true);
    expect(t.some(x => x.kind === 'flexible')).toBe(true);
    expect(t[0].body).toContain('all 24 units');
    expect(termSuggestions('any', undefined, 0).length).toBeGreaterThan(0);
  });
  it('never suggests cutting the amount', () => {
    for (const type of ['delinquent_accounts', 'covenant_violations', 'damage_responsibility', 'any']) {
      for (const s of termSuggestions(type, { unit: '1A' }, 10)) expect(s.body).not.toMatch(/\b(half|split|reduce|knock off|waive half)\b/i);
    }
  });
  it('suggests interests for each side and questions with someone to ask', () => {
    expect(interestSuggestions('delinquent_accounts', 'owner')).toContain('Time to pay');
    expect(interestSuggestions('delinquent_accounts', 'board')).toContain('Treating every unit the same');
    expect(interestSuggestions('delinquent_accounts', 'owner')).not.toEqual(interestSuggestions('delinquent_accounts', 'board'));
    for (const u of unknownSuggestions('covenant_violations')) { expect(u.question.endsWith('?')).toBe(true); expect(u.askWhom).not.toBe(''); }
  });
  it('uses none of the words the app avoids', () => {
    const all = ['delinquent_accounts', 'covenant_violations', 'damage_responsibility', 'any'].flatMap(t => [
      ...termSuggestions(t, { unit: '1A' }, 10).map(x => x.body), ...interestSuggestions(t, 'owner'), ...interestSuggestions(t, 'board'), ...unknownSuggestions(t).map(x => x.question),
    ]).join(' ');
    expect(all).not.toMatch(/—|complaint|offender|\bcase\b/i);
  });
});

describe('stepDue', () => {
  const d = { id: 'd1', openedAt: '2026-12-10T15:00:00Z' };
  it('gives a day to cool down and three days from opening to hear both sides', () => {
    expect(stepDue({ ...d, step: 'cool_down' })).toBe('2026-12-11');
    expect(stepDue({ ...d, step: 'hear' })).toBe('2026-12-13');
  });
  it('gives two days after the second side was written down to confirm', () => {
    const events = [
      event({ id: 'a', kind: 'talk', body: 'Heard Dana Reyes.', createdAt: '2026-12-12T10:00:00Z' }), event({ id: 'b', kind: 'talk', body: 'Heard the board.', createdAt: '2026-12-14T10:00:00Z' }),
      event({ id: 'c', disputeId: 'other', kind: 'talk', body: 'Heard the board.', createdAt: '2026-12-20T10:00:00Z' }),
      // A coached talk afterwards does not restart the clock.
      event({ id: 'e', kind: 'talk', body: 'Talked with Dana on a call.', createdAt: '2026-12-15T10:00:00Z' }),
    ];
    expect(stepDue({ ...d, step: 'confirm' }, events)).toBe('2026-12-16');
  });
  it('sets no date for the later steps', () => {
    expect(stepDue({ ...d, step: 'trade' })).toBeNull();
  });
});

describe('nextMove', () => {
  const d = { id: 'd1', status: 'open' as const };
  it('walks the first two steps in order', () => {
    expect(nextMove({ ...d, step: 'cool_down' }, [party('owner'), party('board')]).sentence).toBe('Send Dana the cooling-off note.');
    expect(nextMove({ ...d, step: 'hear' }, [party('owner'), party('board')]).sentence).toBe("Hear Dana's side.");
    expect(nextMove({ ...d, step: 'hear' }, [party('owner', 'I never got the notice'), party('board')]).sentence).toBe("Write down the board's side.");
    expect(nextMove({ ...d, step: 'confirm' }, [party('owner', 'x'), party('board', 'y')]).sentence).toBe('Send Dana what you heard, to confirm.');
  });
  it('numbers the steps one to five', () => {
    expect(stepNumber('cool_down')).toBe(1);
    expect(stepNumber('confirm')).toBe(3);
    expect(stepNumber('closed')).toBe(5);
  });
});
