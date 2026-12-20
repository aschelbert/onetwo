import type { Dispute, DisputeEvent, DisputeParty, DisputeTerm } from '@/types/disputes';
import { canEnterStep } from '@/lib/disputes/gates';
import { Chip, SectionLabel } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import { openedAtStep, stepEventTarget, STEP_NAME, TRACK_STEPS } from '../defaults';

/** The five steps: what is done, where this is now, and what holds the later ones back. */
export default function StepTrack({ dispute, parties, terms, events }: { dispute: Dispute; parties: DisputeParty[]; terms: DisputeTerm[]; events: DisputeEvent[] }) {
  const at = dispute.step === 'closed' ? TRACK_STEPS.length : TRACK_STEPS.indexOf(dispute.step);
  const skippedFirst = openedAtStep(dispute, events) !== 'cool_down';
  /** The day the dispute moved past a step: the first move to any later one. */
  const doneOn = (i: number) => events.find(e => e.kind === 'step' && TRACK_STEPS.indexOf(stepEventTarget(e) as typeof TRACK_STEPS[number]) > i)?.createdAt.slice(0, 10);
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <SectionLabel>Where this is</SectionLabel>
      <ol className="m-0 flex list-none flex-col gap-0 p-0">
        {TRACK_STEPS.map((step, i) => {
          const done = i < at;
          const now = i === at;
          const gate = !done && !now ? canEnterStep(dispute, parties, step, terms) : null;
          const day = done ? doneOn(i) : undefined;
          return (
            <li key={step} data-step={step} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-ux2-line py-2 text-sm last:border-b-0">
              <span className={now ? 'font-semibold text-ux2-ink' : done ? 'text-ux2-ink' : 'text-ux2-muted'}>{i + 1} {STEP_NAME[step]}</span>
              {done && (i === 0 && skippedFirst ? <span className="text-xs text-ux2-muted">Not needed</span> : <Chip tone="sage">{day ? `Done ${dayLabel(day)}` : 'Done'}</Chip>)}
              {now && <Chip tone="navy">Now</Chip>}
              {gate && !gate.ok && <span className="basis-full text-xs text-ux2-muted">{gate.reason}</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
