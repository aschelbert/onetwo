import { useCallback, useEffect, useState } from 'react';
import { supabase, isBackendEnabled } from '@/lib/supabase';
import { useAuthStore } from '@/store/useAuthStore';
import { mfaStatus, mfaStep, type MfaStatus } from '@/lib/mfa';
import { recordSensitive } from '@/lib/auditTrail';
import { MfaChallenge, MfaSetup } from './MfaScreens';

/**
 * Stands in front of the app.
 *
 * Someone who has an authenticator and has only given their password sees
 * the code screen and nothing else: the app is not mounted, because the
 * database would refuse everything it asked for. Once the code is right the
 * page loads again and the usual session restore signs them in.
 *
 * A board member or platform admin without an authenticator sets one up
 * before going further. That screen sits over the app rather than replacing
 * it, so whatever they were in the middle of is still there afterwards.
 */
export default function MfaGate({ children }: { children: React.ReactNode }) {
  const live = isBackendEnabled && !!supabase;
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const currentRole = useAuthStore((s) => s.currentRole);
  const signOut = useAuthStore((s) => s.signOut);
  const [status, setStatus] = useState<MfaStatus | null>(null);

  const refresh = useCallback(() => {
    mfaStatus().then(setStatus).catch(() => setStatus({ hasSession: false, currentLevel: null, nextLevel: null, factorId: null }));
  }, []);

  useEffect(() => {
    if (!live || !supabase) return;
    refresh();
    // Deferred: supabase-js holds its auth lock while this callback runs, and
    // reading the session needs that lock.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => { setTimeout(refresh, 0); });
    return () => subscription.unsubscribe();
  }, [live, refresh]);

  useEffect(() => { if (live) refresh(); }, [live, isAuthenticated, currentRole, refresh]);

  if (!live) return <>{children}</>;
  if (!status) {
    return <div className="min-h-screen flex items-center justify-center bg-mist-50"><div className="animate-pulse text-accent-600 font-display text-lg font-bold">Loading...</div></div>;
  }

  const step = mfaStep({
    hasSession: status.hasSession,
    currentLevel: status.currentLevel,
    nextLevel: status.nextLevel,
    signedIn: isAuthenticated,
    role: currentRole,
    hasAuthenticator: !!status.factorId,
  });

  if (step === 'challenge' && status.factorId) {
    return <MfaChallenge factorId={status.factorId} onDone={() => window.location.reload()} onSignOut={signOut} />;
  }
  return (
    <>
      {children}
      {step === 'enroll' && <MfaSetup required onDone={() => { refresh(); recordSensitive('security.two_step_on', 'Two-step sign-in', 'Set up an authenticator app'); }} onCancel={signOut} cancelLabel="Sign out" />}
    </>
  );
}
