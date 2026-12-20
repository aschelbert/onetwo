// "Continue with Google": signing in, or starting a building, with a Google
// account instead of a password.
//
// Google is switched on per Supabase project (Authentication → Sign In /
// Providers). The button shows only where it is on, so it can be enabled on
// staging before production without a release in between.

import { supabase, isBackendEnabled } from '@/lib/supabase';

/** Why the visitor went to Google, kept across the trip there and back. */
export type GoogleIntent = 'signin' | 'signup';

const INTENT_KEY = 'onetwo_google_intent';

let enabled: Promise<boolean> | null = null;

/** What the auth server's public settings say about Google. */
export const googleOnIn = (settings: unknown): boolean =>
  !!settings && typeof settings === 'object'
  && (settings as { external?: { google?: unknown } }).external?.google === true;

/** True when this project accepts Google sign-in. Asked once per page load. */
export function googleEnabled(): Promise<boolean> {
  if (!isBackendEnabled || !supabase) return Promise.resolve(false);
  if (!enabled) {
    const url = import.meta.env.VITE_SUPABASE_URL as string;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
    enabled = fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      .then(r => (r.ok ? r.json() : null))
      .then(googleOnIn)
      .catch(() => false);
  }
  return enabled;
}

/** Where Google sends the visitor back to: this host's login page. */
export const googleReturnUrl = (origin: string, intent: GoogleIntent): string =>
  `${origin}/login${intent === 'signup' ? '?create=1&add=1' : ''}`;

/**
 * Leaves for Google. Resolves to a sentence to show when that could not
 * start; otherwise the page navigates away.
 */
export async function continueWithGoogle(intent: GoogleIntent): Promise<string | null> {
  if (!supabase) return 'Google sign-in is not available here.';
  try { sessionStorage.setItem(INTENT_KEY, intent); } catch { /* the return is then treated as a plain visit */ }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: googleReturnUrl(window.location.origin, intent),
      // Always ask which Google account, so a shared computer does not sign
      // the next person in as the last one.
      queryParams: { prompt: 'select_account' },
    },
  });
  return error ? 'Google sign-in could not start. Try again, or use your email and password.' : null;
}

/** Why this page load came back from Google, if it did. Read once. */
export function takeGoogleIntent(): GoogleIntent | null {
  try {
    const v = sessionStorage.getItem(INTENT_KEY);
    sessionStorage.removeItem(INTENT_KEY);
    return v === 'signin' || v === 'signup' ? v : null;
  } catch {
    return null;
  }
}

/** Google's own words when the visitor backed out or it refused, from the return address. */
export function googleReturnError(search: string, hash: string): string | null {
  const from = (s: string) => new URLSearchParams(s.replace(/^[?#]/, ''));
  const q = from(search), h = from(hash);
  const code = q.get('error') || h.get('error');
  if (!code) return null;
  if (code === 'access_denied') return 'Google sign-in was cancelled.';
  return q.get('error_description') || h.get('error_description') || 'Google sign-in did not finish. Try again, or use your email and password.';
}
