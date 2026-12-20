import type { Channel, DisputeStep, Moment } from '@/types/disputes';

/** The moments a person can tap. The two meeting moments and the safety moment are not here. */
export type PickerMoment = Exclude<Moment, 'crowd_piles_on' | 'board_vs_board' | 'threat_of_harm'>;

export const MOMENT_LABEL: Record<PickerMoment, string> = {
  open_talk: 'Opening the talk', first_contact: 'First contact',
  raised_voice: 'Raised voice', personal_attack: 'Getting personal', interrupting: 'Interrupting', you_are_heated: 'I am getting heated',
  threat_to_sue: 'Threat to sue', threat_to_stop_paying: 'Threat to stop paying',
  same_point_again: 'Same point again', gone_quiet: 'Gone quiet', stuck_on_amount: 'Stuck on the amount', singled_out: 'Says they are singled out',
  blames_past_board: 'Blames a past board', old_grievance: 'Old grievance', demands_answer_now: 'Wants an answer now',
  upset_or_crying: 'Upset', third_party_joins: 'Someone else joins', hung_up_or_walked_out: 'Hung up or walked out', written_hostile: 'Angry email',
  deliver_firm_no: 'Saying a firm no', get_to_thats_right: 'Getting to "that\'s right"', propose_trade: 'Proposing a trade',
  test_agreement: 'Testing the agreement', close_talk: 'Closing the talk',
};

export const MOMENT_GROUPS: { label: string; moments: PickerMoment[] }[] = [
  { label: 'Starting', moments: ['open_talk', 'first_contact'] },
  { label: 'It is getting hot', moments: ['raised_voice', 'personal_attack', 'interrupting', 'you_are_heated'] },
  { label: 'Threats', moments: ['threat_to_sue', 'threat_to_stop_paying'] },
  { label: 'Stuck', moments: ['same_point_again', 'gone_quiet', 'stuck_on_amount', 'singled_out', 'blames_past_board', 'old_grievance', 'demands_answer_now'] },
  { label: 'Hard moments', moments: ['upset_or_crying', 'third_party_joins', 'hung_up_or_walked_out', 'written_hostile'] },
  { label: 'Moving forward', moments: ['deliver_firm_no', 'get_to_thats_right', 'propose_trade', 'test_agreement', 'close_talk'] },
];

const SHORT: Record<DisputeStep, PickerMoment[]> = {
  cool_down: ['open_talk', 'first_contact', 'hung_up_or_walked_out', 'raised_voice', 'you_are_heated', 'gone_quiet'],
  hear: ['raised_voice', 'personal_attack', 'interrupting', 'you_are_heated', 'same_point_again', 'singled_out', 'old_grievance'],
  confirm: ['get_to_thats_right', 'same_point_again', 'raised_voice', 'gone_quiet', 'demands_answer_now', 'blames_past_board'],
  trade: ['propose_trade', 'stuck_on_amount', 'deliver_firm_no', 'test_agreement', 'close_talk', 'threat_to_stop_paying', 'demands_answer_now'],
  agreement: ['test_agreement', 'close_talk', 'deliver_firm_no', 'propose_trade', 'same_point_again', 'gone_quiet'],
  closed: ['test_agreement', 'close_talk', 'deliver_firm_no', 'propose_trade', 'same_point_again', 'gone_quiet'],
};

const fitsChannel = (m: PickerMoment, channel: Channel) => m !== 'written_hostile' || channel === 'email';

/** The picker's short list for where the dispute is: six to eight moments. "Angry email" is offered only by email. */
export function momentsFor(step: DisputeStep, channel: Channel): PickerMoment[] {
  const list = SHORT[step] ?? SHORT.hear;
  return channel === 'email' ? ['written_hostile', ...list] : list;
}

/** Everything behind "More", by group, without what the short list already shows. */
export function moreMoments(step: DisputeStep, channel: Channel): { label: string; moments: PickerMoment[] }[] {
  const shown = new Set<string>(momentsFor(step, channel));
  return MOMENT_GROUPS
    .map(g => ({ label: g.label, moments: g.moments.filter(m => !shown.has(m) && fitsChannel(m, channel)) }))
    .filter(g => g.moments.length > 0);
}
