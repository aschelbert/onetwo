import { describe, it, expect } from 'vitest';
import { fillSlots, slotPrompt, KNOWN_SLOTS, SPOKEN_SLOT_PROMPTS } from '@/lib/disputes/fillSlots';

describe('fillSlots', () => {
  it('fills known slots', () => {
    expect(fillSlots('{first_name}, the {amount} charge on unit {unit} is for the {item}.', {
      first_name: 'Dana', amount: '$480', unit: '4B', item: 'ceiling repair',
    })).toBe('Dana, the $480 charge on unit 4B is for the ceiling repair.');
  });

  it('fills every known slot when given a value', () => {
    for (const slot of KNOWN_SLOTS) {
      expect(fillSlots(`a {${slot}} b`, { [slot]: 'VALUE' })).toBe('a VALUE b');
    }
  });

  it('accepts numbers and fills a slot each time it appears', () => {
    expect(fillSlots('{count} of {unit_count} units; {count} again', { count: 3, unit_count: 50 })).toBe('3 of 50 units; 3 again');
    expect(fillSlots('{days} days', { days: 0 })).toBe('0 days');
  });

  it('shows a bracketed prompt for a known slot with no value, never an empty string', () => {
    expect(fillSlots('Hi {first_name}.', {})).toBe('Hi [their first name].');
    expect(fillSlots('Hi {first_name}.')).toBe('Hi [their first name].');
    expect(fillSlots('Due {date}.', { date: '' })).toBe('Due [date].');
    expect(fillSlots('Due {date}.', { date: '   ' })).toBe('Due [date].');
    expect(fillSlots('Due {date}.', { date: null })).toBe('Due [date].');
    expect(fillSlots('Due {date}.', { date: undefined })).toBe('Due [date].');
    for (const slot of KNOWN_SLOTS) {
      const out = fillSlots(`{${slot}}`, {});
      expect(out).toMatch(/^\[.+\]$/);
      expect(out).not.toContain('_');
    }
  });

  it('shows spoken slots as prompts, since the app cannot know what was just said', () => {
    expect(fillSlots('"{mirror_last_words}?"', {})).toBe('"[their last few words]?"');
    for (const slot of ['mirror_last_words', 'their_point', 'their_side_summary', 'point_1', 'point_2', 'point_3', 'room_concern']) {
      expect(SPOKEN_SLOT_PROMPTS[slot]).toBeTruthy();
      expect(fillSlots(`{${slot}}`, {})).toBe(`[${SPOKEN_SLOT_PROMPTS[slot]}]`);
    }
  });

  it('keeps a spoken slot as a prompt even if a value is passed for it', () => {
    expect(fillSlots('{their_point}', { their_point: 'something stale' })).toBe('[their point, in their words]');
  });

  it('shows an unknown slot as a bracketed prompt made from its name', () => {
    expect(fillSlots('About the {parking_spot}.', {})).toBe('About the [parking spot].');
    expect(slotPrompt('whatever_this_is')).toBe('[whatever this is]');
  });

  it('fills an unknown slot when a value happens to be given', () => {
    expect(fillSlots('About the {parking_spot}.', { parking_spot: 'P-12' })).toBe('About the P-12.');
  });

  it('is not fooled by slot names that match built-in object properties', () => {
    expect(fillSlots('{constructor} {toString}', {})).toBe('[constructor] [toString]');
  });

  it('leaves text without slots alone', () => {
    expect(fillSlots('Take a breath. Say nothing for three seconds.', { first_name: 'Dana' })).toBe('Take a breath. Say nothing for three seconds.');
    expect(fillSlots('', {})).toBe('');
    expect(fillSlots('Braces { like this } with spaces inside words stay.', {})).toBe('Braces { like this } with spaces inside words stay.');
  });
});
