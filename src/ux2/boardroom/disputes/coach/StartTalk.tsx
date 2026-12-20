import { useState } from 'react';
import { cn } from '@/lib/formatters';
import { Button } from '../../../components';
import { TALK_CHANNELS, type TalkChannel } from './context';
import Pills from './Pills';

/** "Start a talk", then the one thing it asks: how the talk is happening. */
export default function StartTalk({ initial, onStart, onDark, className }: { initial: TalkChannel; onStart: (c: TalkChannel) => void; onDark?: boolean; className?: string }) {
  const [asking, setAsking] = useState(false);
  const [channel, setChannel] = useState<TalkChannel>(initial);
  if (!asking) return <Button variant="ghost" size="sm" className={cn('self-start', className)} onClick={() => setAsking(true)}>Start a talk</Button>;
  return (
    <div role="group" aria-label="Start a talk" className={cn('flex flex-wrap items-center gap-2', className)}>
      <Pills label="How are you talking?" options={TALK_CHANNELS} value={channel} onChange={setChannel} onTeal={onDark} className="contents" />
      <Button variant="ghost" size="sm" onClick={() => onStart(channel)}>Start</Button>
      <button type="button" onClick={() => setAsking(false)} className={cn('min-h-[44px] text-sm font-semibold underline', onDark ? 'text-white' : 'text-ux2-teal')}>Cancel</button>
    </div>
  );
}
