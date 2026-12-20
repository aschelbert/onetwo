import { useEffect, useState } from 'react';
import { continueWithGoogle, googleEnabled, type GoogleIntent } from '@/lib/googleSignIn';

/**
 * "Continue with Google", with a divider beneath it. Renders nothing where
 * Google sign-in is not switched on. `before` runs first and can save what
 * the visitor has typed, since the page is about to leave for Google.
 */
export default function GoogleButton({ intent, label, before }: { intent: GoogleIntent; label: string; before?: () => void }) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void googleEnabled().then(v => { if (live) setOn(v); });
    return () => { live = false; };
  }, []);
  if (!on) return null;
  const go = async () => {
    setBusy(true);
    setError(null);
    before?.();
    const problem = await continueWithGoogle(intent);
    if (problem) { setError(problem); setBusy(false); }
  };
  return (
    <div>
      <button type="button" onClick={() => void go()} disabled={busy}
        className="flex w-full items-center justify-center gap-3 rounded-xl border border-ink-200 bg-white py-3 text-sm font-semibold text-ink-900 hover:bg-ink-50 disabled:opacity-50">
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
          <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
          <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
          <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
        </svg>
        {busy ? 'Opening Google…' : label}
      </button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="my-4 flex items-center gap-3 text-xs text-ink-400"><span className="h-px flex-1 bg-ink-100" />or<span className="h-px flex-1 bg-ink-100" /></div>
    </div>
  );
}
