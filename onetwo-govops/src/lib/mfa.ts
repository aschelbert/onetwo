// Two-step sign-in for the Admin Console: a 6-digit code from an
// authenticator app after the password or magic link. Every /admin page and
// /api/admin route asks for it.

interface AssuranceClient {
  auth: { mfa: { getAuthenticatorAssuranceLevel: () => Promise<{ data: { currentLevel: string | null } | null }> } }
}

/** True once this session has given its authenticator code. */
export async function hasSecondStep(supabase: AssuranceClient): Promise<boolean> {
  try {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    return data?.currentLevel === 'aal2'
  } catch {
    return false
  }
}

/** Only ever send someone back to a page of this site. */
export function safeRedirect(target: string | null | undefined, fallback = '/admin/dashboard'): string {
  if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return fallback
  return target
}
