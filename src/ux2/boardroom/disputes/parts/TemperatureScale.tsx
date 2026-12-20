import type { ReactNode } from 'react';
import { TEMPERATURES, type DisputeEvent, type Temperature } from '@/types/disputes';
import { Button, SectionLabel } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import { TEMPERATURE_LABEL } from '../defaults';

/**
 * How heated things are. Position and the word carry the level; the fill is
 * always teal, never red or amber.
 */
export default function TemperatureScale({ level, events, updating, onUpdate, children }: { level: Temperature; events: DisputeEvent[]; updating: boolean; onUpdate?: () => void; children?: ReactNode }) {
  const at = TEMPERATURES.indexOf(level);
  const last = [...events].reverse().find(e => e.kind === 'temperature' && e.tempBefore && e.tempAfter);
  const moved = last?.tempBefore ? `${TEMPERATURES.indexOf(last.tempAfter!) < TEMPERATURES.indexOf(last.tempBefore) ? 'Down' : 'Up'} from ${TEMPERATURE_LABEL[last.tempBefore]} on ${dayLabel(last.createdAt.slice(0, 10))}.` : '';
  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <SectionLabel>Temperature</SectionLabel>
      <div role="img" aria-label={`Temperature: ${TEMPERATURE_LABEL[level]}, level ${at + 1} of 4`} className="flex flex-col gap-1.5">
        <div className="grid grid-cols-4 gap-1.5">
          {TEMPERATURES.map((t, i) => <span key={t} className={`h-2 rounded-full ${i <= at ? 'bg-ux2-teal' : 'bg-ux2-line-strong'}`} />)}
        </div>
        <div className="grid grid-cols-4 gap-1.5 text-xs">
          {TEMPERATURES.map(t => <span key={t} className={t === level ? 'font-semibold text-ux2-ink' : 'text-ux2-muted'}>{TEMPERATURE_LABEL[t]}</span>)}
        </div>
      </div>
      {moved && <p className="m-0 text-sm text-ux2-muted">{moved}</p>}
      {(level === 'heated' || level === 'hostile') && <p className="m-0 text-sm text-ux2-ink">Nothing gets decided until this reads Tense or lower.</p>}
      {onUpdate && !updating && <Button size="sm" variant="ghost" className="self-start" onClick={onUpdate}>Update</Button>}
      {children}
    </div>
  );
}
