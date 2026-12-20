import { describe, it, expect } from 'vitest';
import libraryCsv from '../../../supabase/seed/coach_plays.csv?raw';
import { parseLibrary } from '@/lib/disputes/parseLibrary';
import { fillSlots } from '@/lib/disputes/fillSlots';
import { selectPlays } from '@/lib/disputes/selectPlay';
import { DISPUTE_STEPS, MOMENTS, SAFETY_MOMENT, type Channel, type Dispute } from '@/types/disputes';
import { MOMENT_GROUPS, MOMENT_LABEL, momentsFor, moreMoments } from '@/ux2/boardroom/disputes/coach/moments';
import { channelOf, playContext, slotValues } from '@/ux2/boardroom/disputes/coach/context';
import { firstWords, noteShown, resultsFor, TECHNIQUE_LABEL, techniqueFor, type ShownPlay } from '@/ux2/boardroom/disputes/coach/talk';

const CHANNELS: Channel[] = ['call', 'in_person', 'email'];
const NOT_PICKED = ['crowd_piles_on', 'board_vs_board', SAFETY_MOMENT];

describe('moments', () => {
  it('labels every moment except the two meeting ones and the safety one', () => {
    const labelled = Object.keys(MOMENT_LABEL).sort();
    expect(labelled).toEqual(MOMENTS.filter(m => !NOT_PICKED.includes(m)).slice().sort());
    for (const m of NOT_PICKED) expect(MOMENT_LABEL).not.toHaveProperty(m);
  });

  it('puts every labelled moment in exactly one group', () => {
    const grouped = MOMENT_GROUPS.flatMap(g => g.moments);
    expect(grouped.slice().sort()).toEqual(Object.keys(MOMENT_LABEL).sort());
  });

  it('gives a short list of six to eight labelled moments for every step and channel', () => {
    for (const step of DISPUTE_STEPS) for (const ch of CHANNELS) {
      const list = momentsFor(step, ch);
      expect(list.length, `${step} ${ch}`).toBeGreaterThanOrEqual(6);
      expect(list.length, `${step} ${ch}`).toBeLessThanOrEqual(8);
      expect(new Set(list).size).toBe(list.length);
      for (const m of list) expect(MOMENT_LABEL[m], m).toBeTruthy();
    }
  });

  it('favors the right moments at each step', () => {
    expect(momentsFor('cool_down', 'call')).toEqual(expect.arrayContaining(['open_talk', 'first_contact', 'hung_up_or_walked_out']));
    expect(momentsFor('hear', 'call')).toEqual(expect.arrayContaining(['raised_voice', 'personal_attack', 'interrupting', 'same_point_again']));
    expect(momentsFor('confirm', 'call').slice(0, 2)).toEqual(['get_to_thats_right', 'same_point_again']);
    expect(momentsFor('trade', 'call')).toEqual(expect.arrayContaining(['propose_trade', 'stuck_on_amount', 'deliver_firm_no']));
  });

  it('offers "Angry email" only by email, in the short list and behind More', () => {
    expect(momentsFor('hear', 'email')).toContain('written_hostile');
    for (const ch of ['call', 'in_person'] as Channel[]) {
      expect(momentsFor('hear', ch)).not.toContain('written_hostile');
      expect(moreMoments('hear', ch).flatMap(g => g.moments)).not.toContain('written_hostile');
    }
  });

  it('shows everything else behind More, once', () => {
    const all = [...momentsFor('hear', 'email'), ...moreMoments('hear', 'email').flatMap(g => g.moments)];
    expect(all.slice().sort()).toEqual(Object.keys(MOMENT_LABEL).sort());
  });
});

const dispute = {
  id: 'd1', title: 'Unit 4B disputes the November late fee', unitNumber: '4B', legalRef: null, step: 'hear', openedAt: '2026-12-10T10:00:00Z', disputeType: 'delinquent_accounts',
} as unknown as Dispute;
const action = { title: 'Late fee on November dues', linkedInvoiceIds: [] as string[], unit: '4B' };

describe('context', () => {
  it('builds the question for the library from the dispute and the moment', () => {
    expect(playContext(dispute, 'raised_voice', 'call', 'heated')).toEqual({ moment: 'raised_voice', temperature: 'heated', disputeType: 'delinquent_accounts', step: 'hear', channel: 'call' });
  });

  it('picks the likely channel from how the dispute started', () => {
    expect(channelOf('email')).toBe('email');
    expect(channelOf('hallway')).toBe('in_person');
    expect(channelOf('meeting')).toBe('in_person');
    expect(channelOf('call')).toBe('call');
    expect(channelOf('case_step')).toBe('call');
  });

  it('fills what the app knows', () => {
    const v = slotValues(dispute, action, { displayName: 'Dana Reyes' }, { name: 'Jennifer Adams' }, { unitCount: 14 });
    expect(v).toMatchObject({ first_name: 'Dana', unit: '4B', issue: 'Late fee on November dues', neutral_lead: 'Jennifer Adams', unit_count: '14' });
    expect(v.date).toBeTruthy();
    expect(fillSlots('{first_name}, about {issue} at Unit {unit}.', v)).toBe('Dana, about Late fee on November dues at Unit 4B.');
  });

  it('shows the amount as its prompt, not as $0, when no invoice is linked', () => {
    const v = slotValues(dispute, action, { displayName: 'Dana Reyes' }, undefined, { invoices: [{ id: 'i9', description: 'Other', amount: 500, paidAmount: 0 }] });
    const line = fillSlots('The balance is {amount}.', v);
    expect(line).toBe('The balance is [amount].');
    expect(line).not.toContain('$0');
  });

  it('uses the linked invoice balance for the amount', () => {
    const v = slotValues(dispute, { ...action, linkedInvoiceIds: ['i1'] }, undefined, undefined, { invoices: [{ id: 'i1', description: 'November dues', amount: 1850, paidAmount: 350 }] });
    expect(v.amount).toBe('$1,500');
    expect(fillSlots('{first_name}', v)).toBe('[their first name]');
  });

  it('leaves the rule to its prompt when no rule is on record', () => {
    expect(fillSlots('{rule}', slotValues(dispute, action, undefined, undefined))).toBe('[rule]');
    expect(fillSlots('{rule}', slotValues({ ...dispute, legalRef: 'Bylaws 7.2' }, action, undefined, undefined))).toBe('Bylaws 7.2');
  });
});

const shown = (playId: string, tempBefore: ShownPlay['tempBefore']): ShownPlay => ({ playId, moment: 'raised_voice', tempBefore, say: 'A line' });

describe('talk', () => {
  it('remembers a shown play once', () => {
    let list = noteShown([], shown('P1', 'heated'));
    list = noteShown(list, shown('P2', 'heated'));
    list = noteShown(list, shown('P1', 'tense'));
    expect(list.map(x => [x.playId, x.tempBefore])).toEqual([['P1', 'heated'], ['P2', 'heated']]);
  });

  it('marks a play shown at Heated as cooled when the talk ends at Tense', () => {
    expect(resultsFor([shown('P1', 'heated')], 'tense')).toEqual([{ playId: 'P1', moment: 'raised_voice', tempBefore: 'heated', tempAfter: 'tense', cooled: true }]);
  });

  it('does not mark it cooled when the talk ends as hot or hotter', () => {
    expect(resultsFor([shown('P1', 'heated')], 'heated')[0].cooled).toBe(false);
    expect(resultsFor([shown('P1', 'tense')], 'hostile')[0].cooled).toBe(false);
  });

  it('lets the checkbox override either way', () => {
    expect(resultsFor([shown('P1', 'heated')], 'tense', { P1: false })[0].cooled).toBe(false);
    expect(resultsFor([shown('P1', 'heated')], 'heated', { P1: true })[0].cooled).toBe(true);
  });

  it('shortens a line to its first eight words', () => {
    expect(firstWords('one two three four five six seven eight nine ten')).toBe('one two three four five six seven eight…');
    expect(firstWords('short line')).toBe('short line');
  });

  it('names a written play by how it ends', () => {
    expect(techniqueFor('How would you like to handle this? ')).toBe('calibrated_question');
    expect(techniqueFor('That sounds frustrating.')).toBe('label');
  });
});

describe('coach copy', () => {
  it('uses plain technique names, never the book terms', () => {
    const text = Object.values(TECHNIQUE_LABEL).join(' ').toLowerCase();
    for (const term of ['mirror', 'calibrated', 'accusation', 'audit', 'label']) expect(text).not.toContain(term);
  });

  it('finds a play in the seeded library for every picker moment', () => {
    const library = parseLibrary(libraryCsv);
    expect(library).toHaveLength(181);
    for (const m of Object.keys(MOMENT_LABEL)) expect(library.some(p => p.moment === m), m).toBe(true);
    expect(selectPlays(library, { moment: 'raised_voice', temperature: 'heated', disputeType: 'any', step: 'hear', channel: 'call' }).length).toBeGreaterThan(0);
  });
});
