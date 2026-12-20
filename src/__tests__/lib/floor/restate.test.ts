import { describe, it, expect } from 'vitest';
import { CONCERNS, flagWords, motionInfinitive, motionSubject, restateQuestion, suggestConcern } from '@/lib/floor/restate';

const motionText = 'I move that the board approve the roof contract with Keystone Roofing.';
const remark = "You're hiding the other bids because the contractor is your buddy!";

describe('restateQuestion', () => {
  it('more_bids', () => {
    expect(restateQuestion({ motionText, concern: 'more_bids' })).toBe('Should the board get another bid before it votes on the roof contract with Keystone Roofing?');
  });
  it('more_time', () => {
    expect(restateQuestion({ motionText, concern: 'more_time' })).toBe('Should the board take more time before it votes on the roof contract with Keystone Roofing?');
  });
  it('more_information', () => {
    expect(restateQuestion({ motionText, concern: 'more_information' })).toBe('What does the board need to know before it votes on the roof contract with Keystone Roofing?');
  });
  it('who_decides', () => {
    expect(restateQuestion({ motionText, concern: 'who_decides' })).toBe('Is the roof contract with Keystone Roofing a decision for the board, or one for the owners?');
  });
  it('cost', () => {
    expect(restateQuestion({ motionText, concern: 'cost' })).toBe('Is the cost of the roof contract with Keystone Roofing one the building can carry?');
  });
  it('fairness', () => {
    expect(restateQuestion({ motionText, concern: 'fairness' })).toBe('Does the roof contract with Keystone Roofing treat every owner the same way?');
  });

  it('with no concern, asks the motion itself', () => {
    expect(restateQuestion({ motionText })).toBe('Should the board approve the roof contract with Keystone Roofing?');
    expect(restateQuestion({ motionText: 'Motion to raise dues by 4% in 2027' })).toBe('Should the board raise dues by 4% in 2027?');
  });

  it('with no motion, falls back to the item', () => {
    expect(restateQuestion({ title: 'Roof replacement' })).toBe('What should the board decide on "Roof replacement"?');
    expect(restateQuestion({ concern: 'more_time' })).toBe('Should the board take more time before it votes on this item?');
  });

  it('reads the remark only to pick a pattern, and never repeats it', () => {
    const q = restateQuestion({ motionText, remark });
    expect(q).toBe(restateQuestion({ motionText, concern: 'more_bids' }));
    for (const concern of [undefined, ...CONCERNS]) {
      const out = restateQuestion({ motionText, remark, concern });
      expect(out).not.toMatch(/hiding|buddy|contractor|you/i);
      expect(flagWords(out)).toEqual([]);
      expect(out.endsWith('?')).toBe(true);
    }
  });
});

describe('motion wording', () => {
  it('finds the infinitive under the usual openings', () => {
    expect(motionInfinitive('Move to table the pet policy')).toBe('table the pet policy');
    expect(motionInfinitive('Resolved, that the Board of Directors shall adopt the 2027 budget.')).toBe('adopt the 2027 budget');
    expect(motionInfinitive('Approve the minutes')).toBe('approve the minutes');
    expect(motionInfinitive('')).toBe('');
  });
  it('names the subject, or the motion when it cannot', () => {
    expect(motionSubject('Motion to adopt the 2027 budget')).toBe('the 2027 budget');
    expect(motionSubject('Motion to raise dues by 4%')).toBe('the motion to raise dues by 4%');
    expect(motionSubject('', 'Pet policy.')).toBe('"Pet policy"');
    expect(motionSubject(null)).toBe('this item');
  });
});

describe('suggestConcern', () => {
  it('guesses from what was said', () => {
    expect(suggestConcern('Why was there only one quote?')).toBe('more_bids');
    expect(suggestConcern('This is being rushed through')).toBe('more_time');
    expect(suggestConcern('We can not afford this')).toBe('cost');
    expect(suggestConcern('Why do some units get a pass?')).toBe('fairness');
    expect(suggestConcern('The owners should vote on this, it is not your call')).toBe('who_decides');
    expect(suggestConcern('Nobody has shown us the numbers')).toBe('more_information');
  });
  it('has no guess for an empty or unreadable remark', () => {
    expect(suggestConcern('')).toBeNull();
    expect(suggestConcern('Unbelievable.')).toBeNull();
  });
});

describe('flagWords', () => {
  it('flags motive words', () => {
    expect(flagWords('Is the board hiding bids for a buddy, or is this a scam?')).toEqual(['hiding', 'buddy', 'scam']);
    expect(flagWords('Who is LYING here?')).toEqual(['LYING']);
  });
  it('flags the names of people in the room, by any part of the name', () => {
    const names = ['Dana Ruiz', 'David Chen'];
    expect(flagWords('Should the board accept the bid from Chen?', names)).toEqual(['Chen']);
    expect(flagWords("Is Dana's request in order?", names)).toEqual(['Dana']);
    expect(flagWords('Should DAVID CHEN step aside?', names)).toEqual(['DAVID', 'CHEN']);
  });
  it('matches whole words only and reports each once', () => {
    expect(flagWords('The scampi order and the hidalgo tiles', ['Al Hid'])).toEqual([]);
    expect(flagWords('A scam is a scam', [])).toEqual(['scam']);
  });
  it('leaves a clean question alone', () => {
    expect(flagWords('Should the board get another bid before it votes on the roof contract?', ['Dana Ruiz', 'The Board'])).toEqual([]);
    expect(flagWords('', ['Dana Ruiz'])).toEqual([]);
  });
});
