import { useState } from 'react';
import type { Channel, DisputeStep } from '@/types/disputes';
import { cn } from '@/lib/formatters';
import { MOMENT_LABEL, momentsFor, moreMoments, type PickerMoment } from './moments';
import Pills from './Pills';

/** What is happening right now: a short list for this step, and the rest behind "More". */
export default function MomentPicker({ step, channel, value, onChange, onTeal }: {
  step: DisputeStep; channel: Channel; value: PickerMoment | null; onChange: (m: PickerMoment) => void; onTeal?: boolean;
}) {
  const [more, setMore] = useState(false);
  const short = momentsFor(step, channel);
  const rest = moreMoments(step, channel);
  // A moment picked from "More" stays in view after "More" is closed.
  const top = value && !short.includes(value) ? [...short, value] : short;
  const opt = (m: PickerMoment) => ({ id: m, label: MOMENT_LABEL[m] });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Pills label="What is happening" options={top.map(opt)} value={value} onChange={onChange} onTeal={onTeal} className="contents" />
        <button
          type="button" aria-expanded={more} onClick={() => setMore(v => !v)}
          className={cn('min-h-[44px] rounded-full px-3.5 text-[13px] font-semibold underline', onTeal ? 'text-white' : 'text-ux2-teal')}
        >
          {more ? 'Less' : 'More'}
        </button>
      </div>
      {more && rest.map(g => (
        <div key={g.label} className="flex flex-col gap-1">
          <span className={cn('text-xs font-semibold', onTeal ? 'text-white' : 'text-ux2-muted')}>{g.label}</span>
          <Pills label={g.label} options={g.moments.map(opt)} value={value} onChange={onChange} onTeal={onTeal} />
        </div>
      ))}
    </div>
  );
}
