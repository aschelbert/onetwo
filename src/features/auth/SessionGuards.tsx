import { useEffect, useRef, useState } from 'react';
import { supabase, isBackendEnabled } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { mfaStatus } from '@/lib/mfa';
import { setStepUpAsker } from '@/lib/stepUp';
import { forgetActive, idleLimitFor, isIdle, readLastActive, stampActive } from '@/lib/idle';
import { recordSensitive } from '@/lib/auditTrail';
import { hasSessionHandoff } from '@/lib/tenantHost';
import { MfaConfirm } from './MfaScreens';

/**
 * Signs out someone who runs a building after half an hour away. Residents
 * are left alone. Mounted once, under the sign-in gate.
 */
export function IdleSignOut() {
  const live = isBackendEnabled && !!supabase;
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const role = useAuthStore((s) => s.currentRole);
  const signOut = useAuthStore((s) => s.signOut);
  const limit = live && isAuthenticated ? idleLimitFor(role) : null;
  const wasAuthenticated = useRef(isAuthenticated);

  // Someone who has just signed in (here, or on the host that handed the
  // session over) starts a fresh clock, whatever an old visit left behind.
  useEffect(() => {
    if (hasSessionHandoff(window.location.search)) stampActive();
  }, []);
  useEffect(() => {
    if (isAuthenticated && !wasAuthenticated.current) stampActive();
    if (!isAuthenticated && wasAuthenticated.current) forgetActive();
    wasAuthenticated.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(() => {
    if (limit === null) return;
    const check = () => {
      if (!isIdle(readLastActive(), Date.now(), limit)) return false;
      recordSensitive('security.signed_out_idle', 'Session', 'Signed out after 30 minutes without activity');
      forgetActive();
      // Let the note leave before the session it is written with is ended.
      setTimeout(signOut, 300);
      return true;
    };
    if (check()) return;
    if (readLastActive() === null) stampActive();

    let lastStamp = 0;
    const touch = () => {
      const now = Date.now();
      if (now - lastStamp < 15_000) return;
      // Coming back to a tab that sat past the limit is not activity.
      if (check()) return;
      lastStamp = now;
      stampActive(now);
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'focus'] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', touch);
    const timer = window.setInterval(check, 30_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      document.removeEventListener('visibilitychange', touch);
      window.clearInterval(timer);
    };
  }, [limit, signOut]);

  return null;
}

/**
 * The "enter your code again" prompt for high-risk actions. It appears when
 * an edge function refuses a request for want of a fresh code; the request is
 * sent again once the code is right (see stepUp.ts).
 */
export function StepUpPrompt() {
  const [ask, setAsk] = useState<{ factorId: string; done: (ok: boolean) => void } | null>(null);

  useEffect(() => {
    setStepUpAsker(async () => {
      const { factorId } = await mfaStatus().catch(() => ({ factorId: null }));
      if (!factorId) return false;
      return new Promise<boolean>((resolve) => setAsk({ factorId, done: resolve }));
    });
    return () => setStepUpAsker(null);
  }, []);

  if (!ask) return null;
  const finish = (ok: boolean) => { ask.done(ok); setAsk(null); };
  return <MfaConfirm factorId={ask.factorId} onDone={() => finish(true)} onCancel={() => finish(false)} />;
}

export default function SessionGuards() {
  return <><IdleSignOut /><StepUpPrompt /></>;
}
