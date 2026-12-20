import type { Channel, CoachPlay, DisputeStep, Temperature } from '@/types/disputes';

export interface PlayContext {
  moment: string;
  temperature: Temperature;
  disputeType: string;
  step: DisputeStep;
  channel: Channel;
}

/** How much each matching field counts. A play that says 'any' scores nothing for that field. */
const WEIGHT = { disputeType: 4, temperature: 3, step: 2, channel: 1 } as const;

/** A cooled rate is only trusted once a play has been shown this many times. */
const MIN_SHOWN = 5;

const fits = (playValue: string, ctxValue: string) => playValue === 'any' || playValue === ctxValue;

function score(p: CoachPlay, ctx: PlayContext): number {
  return (p.disputeType === ctx.disputeType ? WEIGHT.disputeType : 0)
    + (p.temperature === ctx.temperature ? WEIGHT.temperature : 0)
    + (p.step === ctx.step ? WEIGHT.step : 0)
    + (p.channel === ctx.channel ? WEIGHT.channel : 0);
}

/** Share of the times a play was shown that the conversation cooled; -1 while there is too little to go on. */
function cooledRate(p: CoachPlay): number {
  return p.shownCount >= MIN_SHOWN ? p.cooledCount / p.shownCount : -1;
}

/**
 * The plays that fit this moment, best first. The coach is a lookup: nothing
 * here calls a service. A play is eligible when its moment is this moment and
 * each other field either equals the context or is 'any'; a specific value
 * that does not match rules the play out. Ties go to the play that has cooled
 * more conversations, then to the building's own play, then by id.
 *
 * The screen shows the first and lets the person page to the next. It does not
 * look at a play's status: pass in the plays the person is allowed to see.
 */
export function selectPlays(plays: CoachPlay[], ctx: PlayContext): CoachPlay[] {
  return plays
    .filter(p => p.moment === ctx.moment
      && fits(p.temperature, ctx.temperature)
      && fits(p.disputeType, ctx.disputeType)
      && fits(p.step, ctx.step)
      && fits(p.channel, ctx.channel))
    .map(p => ({ p, s: score(p, ctx), r: cooledRate(p) }))
    .sort((a, b) =>
      b.s - a.s
      || b.r - a.r
      || Number(b.p.tenantId !== null) - Number(a.p.tenantId !== null)
      || (a.p.id < b.p.id ? -1 : a.p.id > b.p.id ? 1 : 0))
    .map(x => x.p);
}
