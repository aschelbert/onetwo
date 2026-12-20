// The building's record of sensitive actions (see the sensitive_action_log
// migration). The app reports what only it can see: a download, or someone
// turning their own two-step sign-in on or off. Refunds, payout changes, role
// changes and removals are recorded by the server, where they happen.

import { supabase, isBackendEnabled } from '@/lib/supabase';

export type SensitiveAction = 'data.exported' | 'security.two_step_on' | 'security.two_step_off' | 'security.signed_out_idle';

/** Notes the action. Never throws and never holds up what the person is doing. */
export function recordSensitive(action: SensitiveAction, target: string, details?: string): void {
  if (!isBackendEnabled || !supabase) return;
  void Promise.resolve(supabase.rpc('log_sensitive_action', { p_action: action, p_target: target, p_details: details ?? null }))
    .then(({ error }) => { if (error) console.warn('audit note not saved:', action, error.message); })
    .catch(() => { /* offline: the download itself still happened */ });
}
