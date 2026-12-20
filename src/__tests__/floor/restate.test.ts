import { describe, it, expect } from 'vitest';
import { CONCERN_CHIPS, MOTIVE_WORDS, flagWords, restate, subjectOf } from '@/ux2/community/floor/restate';

const title = 'Roof contract';

describe('restate', () => {
  it('more_bids', () => expect(restate({ title, concern: 'more_bids' })).toBe('Should the board get another bid before it decides on roof contract?'));
  it('more_time', () => expect(restate({ title, concern: 'more_time' })).toBe('Should the board wait until the next meeting to decide on roof contract?'));
  it('more_information', () => expect(restate({ title, concern: 'more_information' })).toBe('What does the board need to see before it decides on roof contract?'));
  it('who_decides', () => expect(restate({ title, concern: 'who_decides' })).toBe('Is roof contract for the board to decide, or for the owners?'));
  it('cost', () => expect(restate({ title, concern: 'cost' })).toBe('Is roof contract worth what it costs?'));
  it('fairness', () => expect(restate({ title, concern: 'fairness' })).toBe('Is roof contract being applied the same way to everyone?'));

  it("without a concern, the item's own vote question", () => {
    expect(restate({ title, voteQuestion: 'Approve the roof contract?' })).toBe('Approve the roof contract?');
    expect(restate({ title, voteQuestion: 'Approve the roof contract?', concern: 'other' })).toBe('Approve the roof contract?');
  });
  it('without a concern or a vote, a plain question', () => {
    expect(restate({ title })).toBe('What should the board do about roof contract?');
    expect(restate({ title, voteQuestion: '  ' })).toBe('What should the board do about roof contract?');
  });
  it('a concern wins over the vote question', () => {
    expect(restate({ title, voteQuestion: 'Approve the roof contract?', concern: 'cost' })).toBe('Is roof contract worth what it costs?');
  });
  it('has a chip for every concern with a pattern, and each is a clean question', () => {
    expect(CONCERN_CHIPS.map(c => c.id)).toEqual(['more_bids', 'more_time', 'more_information', 'who_decides', 'cost', 'fairness']);
    for (const c of CONCERN_CHIPS) {
      const q = restate({ title: 'The 2027 budget', concern: c.id });
      expect(q.endsWith('?')).toBe(true);
      expect(q).toContain('the 2027 budget');
      expect(flagWords(q)).toEqual([]);
    }
  });
});

describe('subjectOf', () => {
  it('lowers the first letter, keeps an acronym, drops end punctuation', () => {
    expect(subjectOf('Pet policy.')).toBe('pet policy');
    expect(subjectOf('HVAC replacement')).toBe('HVAC replacement');
    expect(subjectOf('2027 budget')).toBe('2027 budget');
    expect(subjectOf('  ')).toBe('this item');
  });
});

describe('flagWords', () => {
  it('flags each motive word', () => {
    expect(MOTIVE_WORDS).toEqual(['hiding', 'hid', 'buddy', 'friend', 'lying', 'lied', 'liar', 'scam', 'corrupt', 'crooked', 'incompetent', 'stupid']);
    for (const w of MOTIVE_WORDS) expect(flagWords(`Is this ${w} or not?`)).toEqual([w]);
  });
  it('reports words as written, once, in the order they appear', () => {
    expect(flagWords('Is the board HIDING bids for a buddy? A scam is a scam.')).toEqual(['HIDING', 'buddy', 'scam']);
  });
  it('flags the names of people in the room and on the board, by any part of the name', () => {
    const names = ['Dana Ruiz', 'David Chen'];
    expect(flagWords('Should the board accept the bid from Chen?', names)).toEqual(['Chen']);
    expect(flagWords("Is Dana's request in order?", names)).toEqual(['Dana']);
    expect(flagWords('Should DAVID CHEN step aside?', names)).toEqual(['DAVID', 'CHEN']);
  });
  it('matches whole words only', () => {
    expect(flagWords('The scampi order, the friendly reminder and the hidden valve')).toEqual([]);
    expect(flagWords('Chenille curtains for the lobby', ['David Chen'])).toEqual([]);
  });
  it('leaves a clean question alone', () => {
    expect(flagWords('Should the board get another bid before it decides on roof contract?', ['Dana Ruiz', 'The Board', 'Unit 4B'])).toEqual([]);
    expect(flagWords('', ['Dana Ruiz'])).toEqual([]);
  });
});
