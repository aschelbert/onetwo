import { useEffect, useRef, useState } from 'react';
import { cleanCode, groupSecret, startEnrollment, verifyCode, type Enrollment } from '@/lib/mfa';

const BOX = 'w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-ink-100';
const CODE = 'w-full rounded-lg border border-ink-200 px-3 py-2.5 text-center text-2xl tracking-[0.4em] font-mono focus:outline-none focus:ring-2 focus:ring-accent-500';
const PRIMARY = 'w-full rounded-lg bg-ink-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50';
const LINK = 'text-sm text-ink-500 underline';

function CodeForm({ label, busyLabel, onSubmit }: { label: string; busyLabel: string; onSubmit: (code: string) => Promise<string | null> }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    const problem = await onSubmit(code).catch((err) => (err instanceof Error ? err.message : 'Something went wrong'));
    if (problem) { setError(problem); setCode(''); setBusy(false); input.current?.focus(); }
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label className="text-sm font-medium text-ink-700" htmlFor="mfa-code">6-digit code</label>
      <input id="mfa-code" ref={input} className={CODE} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} aria-describedby={error ? 'mfa-error' : undefined} />
      {error && <p id="mfa-error" role="alert" className="text-sm text-red-700">{error}</p>}
      <button type="submit" className={PRIMARY} disabled={code.length !== 6 || busy}>{busy ? busyLabel : label}</button>
    </form>
  );
}

/** After the password, for someone who has an authenticator. */
export function MfaChallenge({ factorId, onDone, onSignOut }: { factorId: string; onDone: () => void; onSignOut: () => void }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-mist-50 p-4">
      <div className={BOX} role="dialog" aria-labelledby="mfa-title">
        <h1 id="mfa-title" className="font-display text-xl font-bold text-ink-900">Enter your code</h1>
        <p className="mt-1 mb-4 text-sm text-ink-600">Open your authenticator app and enter the code it shows for ONE two.</p>
        <CodeForm label="Continue" busyLabel="Checking…" onSubmit={async (code) => { const problem = await verifyCode(factorId, code); if (!problem) onDone(); return problem; }} />
        <div className="mt-4 flex items-center justify-between">
          <button type="button" className={LINK} onClick={onSignOut}>Sign out</button>
          <span className="text-xs text-ink-500">Lost your phone? Email support@getonetwo.com.</span>
        </div>
      </div>
    </div>
  );
}

/** Before a high-risk action (a refund, a payout change), for someone already signed in. */
export function MfaConfirm({ factorId, onDone, onCancel }: { factorId: string; onDone: () => void; onCancel: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink-900/50 p-4">
      <div className={BOX} role="dialog" aria-modal="true" aria-labelledby="mfa-confirm-title">
        <h1 id="mfa-confirm-title" className="font-display text-xl font-bold text-ink-900">Confirm it's you</h1>
        <p className="mt-1 mb-4 text-sm text-ink-600">This moves money or changes where it goes. Enter the code your authenticator app shows for ONE two.</p>
        <CodeForm label="Confirm" busyLabel="Checking…" onSubmit={async (code) => { const problem = await verifyCode(factorId, code); if (!problem) onDone(); return problem; }} />
        <div className="mt-4"><button type="button" className={LINK} onClick={onCancel}>Cancel</button></div>
      </div>
    </div>
  );
}

/** Setting an authenticator up: scan, then prove it works. */
export function MfaSetup({ required, onDone, onCancel, cancelLabel }: { required: boolean; onDone: () => void; onCancel: () => void; cancelLabel: string }) {
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    startEnrollment().then(setEnrollment).catch((err) => setFailed(err instanceof Error ? err.message : 'Could not start setup'));
  }, []);
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center overflow-y-auto bg-mist-50 p-4">
      <div className={BOX} role="dialog" aria-modal="true" aria-labelledby="mfa-setup-title">
        <h1 id="mfa-setup-title" className="font-display text-xl font-bold text-ink-900">Set up two-step sign-in</h1>
        <p className="mt-1 text-sm text-ink-600">
          {required
            ? 'Your role can see and change the building’s money and records, so signing in takes a second step: a code from an app on your phone.'
            : 'Add a second step to signing in: a code from an app on your phone.'}
        </p>
        {failed && <p role="alert" className="mt-4 text-sm text-red-700">{failed}</p>}
        {!enrollment && !failed && <p className="mt-4 text-sm text-ink-500">Preparing…</p>}
        {enrollment && (
          <>
            <ol className="mt-4 mb-3 list-decimal space-y-1 pl-5 text-sm text-ink-700">
              <li>Open an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy).</li>
              <li>Scan this code with it.</li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            <div className="mb-2 flex justify-center"><img src={enrollment.qr} alt="QR code to scan with your authenticator app" width={176} height={176} /></div>
            <div className="mb-4 text-center">
              {showKey
                ? <p className="text-sm text-ink-700">Setup key: <span className="font-mono select-all">{groupSecret(enrollment.secret)}</span></p>
                : <button type="button" className={LINK} onClick={() => setShowKey(true)}>Can’t scan? Show the setup key</button>}
            </div>
            <CodeForm label="Turn on two-step sign-in" busyLabel="Checking…" onSubmit={async (code) => { const problem = await verifyCode(enrollment.factorId, code); if (!problem) onDone(); return problem; }} />
          </>
        )}
        <div className="mt-4"><button type="button" className={LINK} onClick={onCancel}>{cancelLabel}</button></div>
      </div>
    </div>
  );
}
