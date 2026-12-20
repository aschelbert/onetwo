// Two-step sign-in: a 6-digit code from an authenticator app, after the
// password. Board members and platform admins must have one. Once someone has
// set one up, the database refuses a session that has only given the password
// (see the mfa_enforcement migration), so the app asks for the code before it
// reads anything.

import { supabase, isBackendEnabled } from '@/lib/supabase';

/** The roles that may not use the app without an authenticator. */
export const mfaRequiredForRole = (role: string | null | undefined): boolean =>
  role === 'BOARD_MEMBER' || role === 'PLATFORM_ADMIN';

export type MfaStep = 'none' | 'challenge' | 'enroll';

export interface MfaFacts {
  hasSession: boolean;
  currentLevel: string | null;
  nextLevel: string | null;
  /** The app knows who this is and what they are in the building. */
  signedIn: boolean;
  role: string | null;
  hasAuthenticator: boolean;
}

/** What stands between this person and the app, if anything. */
export function mfaStep(f: MfaFacts): MfaStep {
  if (!f.hasSession) return 'none';
  if (f.nextLevel === 'aal2' && f.currentLevel !== 'aal2') return 'challenge';
  if (f.signedIn && mfaRequiredForRole(f.role) && !f.hasAuthenticator) return 'enroll';
  return 'none';
}

/** A code is always six digits; people paste them with spaces. */
export const cleanCode = (raw: string): string => raw.replace(/\D/g, '').slice(0, 6);

/** The setup key in groups of four, the way authenticator apps show it. */
export const groupSecret = (secret: string): string => (secret.match(/.{1,4}/g) || []).join(' ');

/** True when this session has an authenticator it has not yet used. */
export async function needsMfaCode(): Promise<boolean> {
  if (!isBackendEnabled || !supabase) return false;
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return !!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2';
}

export interface MfaStatus { hasSession: boolean; currentLevel: string | null; nextLevel: string | null; factorId: string | null }

export async function mfaStatus(): Promise<MfaStatus> {
  const none = { hasSession: false, currentLevel: null, nextLevel: null, factorId: null };
  if (!isBackendEnabled || !supabase) return none;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return none;
  const [{ data: level }, { data: factors }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.auth.mfa.listFactors(),
  ]);
  return {
    hasSession: true,
    currentLevel: level?.currentLevel ?? null,
    nextLevel: level?.nextLevel ?? null,
    factorId: factors?.totp?.[0]?.id ?? null,
  };
}

export interface Enrollment { factorId: string; qr: string; secret: string }

/** Starts setting up an authenticator. Earlier attempts that were never finished are cleared first. */
export async function startEnrollment(): Promise<Enrollment> {
  if (!supabase) throw new Error('Not available');
  const { data: existing } = await supabase.auth.mfa.listFactors();
  for (const f of existing?.all ?? []) {
    if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}` });
  if (error || !data) throw new Error(error?.message || 'Could not start setup');
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Checks a code. Resolves to null when it is right, or to a sentence to show. */
export async function verifyCode(factorId: string, code: string): Promise<string | null> {
  if (!supabase) return 'Not available';
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (!error) return null;
  if (/expired|invalid|incorrect/i.test(error.message)) return 'That code is not right. Codes change every 30 seconds; enter the one showing now.';
  return error.message;
}

export async function removeAuthenticator(factorId: string): Promise<string | null> {
  if (!supabase) return 'Not available';
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  return error ? error.message : null;
}
