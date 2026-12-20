/**
 * What the room may look at, for a laptop on a projector or a shared screen:
 * the item, the question, who is speaking and their time, or the recess
 * timer. No line for the chair, no queue beyond who is next, no notes.
 * A view on this same device; a second device is not kept in step.
 */
import { useEffect, useRef } from 'react';
import { clockLeft, spokenLeft } from './hooks';
import { currentSpeaker, nextSpeaker, secondsLeft } from './queue';
import type { ItemFloor } from './types';

export default function RoomScreen({ title, floor, now, onClose }: { title: string; floor: ItemFloor; now: number; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const el = ref.current;
    let wentFull = false;
    try { void el?.requestFullscreen?.().then(() => { wentFull = true; }).catch(() => {}); } catch { /* fills the page instead */ }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    // Leaving full screen with the browser's own control closes the view too.
    const onFull = () => { if (wentFull && !document.fullscreenElement) close.current(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFull);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFull);
      try { if (document.fullscreenElement === el) void document.exitFullscreen?.().catch(() => {}); } catch { /* already out */ }
    };
  }, []);

  const inRecess = !!floor.recessUntil;
  const recessLeft = inRecess ? Math.max(0, Math.ceil((new Date(floor.recessUntil!).getTime() - now) / 1000)) : 0;
  const speaking = currentSpeaker(floor.queue);
  const next = nextSpeaker(floor.queue);
  const left = speaking ? secondsLeft(speaking, floor.speakerSeconds, now) : 0;

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label="The question, for the room" className="fixed inset-0 z-50 flex flex-col gap-6 overflow-auto bg-ux2-navy p-6 text-white md:p-12">
      <div className="flex items-start justify-between gap-4">
        <div className="text-xl font-semibold text-white">{title}</div>
        <button type="button" onClick={onClose} className="min-h-[44px] shrink-0 rounded-full border border-white/60 px-5 text-sm font-semibold text-white hover:bg-white/10">Close</button>
      </div>
      <div className="flex flex-1 flex-col justify-center gap-10">
        <p className="m-0 font-display text-[44px] font-semibold leading-[1.15] text-white md:text-[64px]">{floor.question}</p>
        {inRecess ? (
          <div className="flex flex-col gap-2">
            <div className="text-[40px] font-semibold leading-tight text-white">Recess</div>
            <div role="timer" aria-label={`${spokenLeft(recessLeft)} left in the recess`} className="font-display text-[96px] font-semibold leading-none text-white">{clockLeft(recessLeft)}</div>
          </div>
        ) : speaking ? (
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="flex flex-col gap-1">
              <div className="text-[40px] font-semibold leading-tight text-white">{speaking.name}</div>
              {next && <div className="text-[40px] leading-tight text-white">Next: {next.name}</div>}
            </div>
            <div role="timer" aria-label={`${spokenLeft(left)} left for ${speaking.name}`} className="font-display text-[96px] font-semibold leading-none text-white">{clockLeft(left)}</div>
          </div>
        ) : next ? (
          <div className="text-[40px] leading-tight text-white">Next: {next.name}</div>
        ) : null}
      </div>
    </div>
  );
}
