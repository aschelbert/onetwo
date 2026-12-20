import { describe, it, expect } from 'vitest';
import { addDays, checkinOn, defaultSubmitBy, extendSubmitBy, reminderOn, submissionWindow, WITHDRAWN_NOTE } from '@/lib/mediation/deadlines';

describe('mediation dates', () => {
  it('gives 5 days to submit, one reminder the day before, a check-in 30 days after close', () => {
    expect(defaultSubmitBy('2026-12-28')).toBe('2027-01-02');
    expect(reminderOn('2027-01-02')).toBe('2027-01-01');
    expect(checkinOn('2027-01-31')).toBe('2027-03-02');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('extends 5 days from the old date or today, whichever is later', () => {
    expect(extendSubmitBy('2027-01-02', '2027-01-04')).toBe('2027-01-09');
    expect(extendSubmitBy('2027-01-02', '2027-01-01')).toBe('2027-01-07');
  });

  it('follows the window: open, remind, overdue, complete', () => {
    const w = (today: string, submitted: number) => submissionWindow({ submitBy: '2027-01-02', today, submitted, parties: 2 });
    expect(w('2026-12-29', 0)).toBe('open');
    expect(w('2027-01-01', 1)).toBe('remind');
    expect(w('2027-01-02', 1)).toBe('open');
    expect(w('2027-01-03', 1)).toBe('overdue');
    expect(w('2027-01-03', 2)).toBe('complete');
  });

  it('closes with a note that names neither owner', () => {
    expect(WITHDRAWN_NOTE).not.toMatch(/\b(you did not|unit|your neighbou?r did not)\b/i);
  });
});
