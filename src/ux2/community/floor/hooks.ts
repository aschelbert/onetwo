import { useEffect, useState } from 'react';
import { useTenantContext } from '@/components/TenantProvider';
import type { CoachPlay } from '@/types/disputes';
import { playsFromCsv } from './chairLine';

/** Whether this building has Recess. On the demo building it can be switched on in the browser, to try it. */
export function useRecessOn(): boolean {
  const tenant = useTenantContext();
  if (tenant.features?.recess === true) return true;
  try { return !!tenant.isDemo && localStorage.getItem('onetwo-recess') === 'on'; } catch { return false; }
}

/** The clock, once a second while something is being timed. */
export function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);
  return now;
}

let seedPlays: Promise<CoachPlay[]> | null = null;

/**
 * The coach's play library, where there is one to read. The demo building
 * reads the seeded library file. A live building has no reader for its plays
 * yet, so it gets none and the built-in lines are used.
 */
export function useCoachPlays(): CoachPlay[] {
  const { isDemo } = useTenantContext();
  const [plays, setPlays] = useState<CoachPlay[]>([]);
  useEffect(() => {
    if (!isDemo) return;
    let on = true;
    seedPlays ??= import('../../../../supabase/seed/coach_plays.csv?raw').then(m => playsFromCsv(m.default)).catch(() => []);
    void seedPlays.then(p => { if (on) setPlays(p); });
    return () => { on = false; };
  }, [isDemo]);
  return plays;
}

/** "1:45" */
export function clockLeft(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "1 minute 45 seconds", for a screen reader. */
export function spokenLeft(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60), r = s % 60;
  const parts = [m ? `${m} minute${m === 1 ? '' : 's'}` : '', r || !m ? `${r} second${r === 1 ? '' : 's'}` : ''].filter(Boolean);
  return parts.join(' ');
}
