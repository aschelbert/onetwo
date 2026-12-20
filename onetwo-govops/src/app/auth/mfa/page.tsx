'use client'
import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { safeRedirect } from '@/lib/mfa'

type Stage =
  | { kind: 'loading' }
  | { kind: 'challenge'; factorId: string }
  | { kind: 'setup'; factorId: string; qr: string; secret: string }
  | { kind: 'failed'; message: string }

function MfaForm() {
  const redirect = safeRedirect(useSearchParams().get('redirect'))
  const [stage, setStage] = useState<Stage>({ kind: 'loading' })
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showKey, setShowKey] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    ;(async () => {
      const supabase = createClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { window.location.href = `/auth/login?redirect=${encodeURIComponent(redirect)}`; return }
      const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      if (level?.currentLevel === 'aal2') { window.location.href = redirect; return }
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors()
      if (listError) { setStage({ kind: 'failed', message: listError.message }); return }
      const verified = factors?.totp?.[0]
      if (verified) { setStage({ kind: 'challenge', factorId: verified.id }); return }
      // Clear setups that were started and never finished, then start one.
      for (const f of factors?.all ?? []) {
        if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}` })
      if (enrollError || !data) { setStage({ kind: 'failed', message: enrollError?.message || 'Could not start setup' }); return }
      setStage({ kind: 'setup', factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
    })()
  }, [redirect])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (stage.kind !== 'challenge' && stage.kind !== 'setup') return
    if (code.length !== 6 || busy) return
    setBusy(true)
    setError('')
    const supabase = createClient()
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: stage.factorId, code })
    if (verifyError) {
      setError(/expired|invalid|incorrect/i.test(verifyError.message) ? 'That code is not right. Codes change every 30 seconds; enter the one showing now.' : verifyError.message)
      setCode('')
      setBusy(false)
      return
    }
    // A full page load, so the server sees the new session cookies.
    window.location.href = redirect
  }

  async function signOut() {
    await createClient().auth.signOut()
    window.location.href = '/auth/login'
  }

  const setup = stage.kind === 'setup'
  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-lg p-8 w-full max-w-md">
        <span className="block text-[0.65rem] text-gray-500 uppercase tracking-wider mb-2">Admin Console</span>
        <h1 className="font-serif text-2xl font-bold text-gray-900">{setup ? 'Set up two-step sign-in' : 'Enter your code'}</h1>
        {stage.kind === 'loading' && <p className="text-sm text-gray-500 mt-4">Checking…</p>}
        {stage.kind === 'failed' && <p role="alert" className="text-sm text-red-600 mt-4">{stage.message}</p>}
        {stage.kind === 'challenge' && <p className="text-sm text-gray-600 mt-1 mb-4">Open your authenticator app and enter the code it shows for the ONE two Admin Console.</p>}
        {setup && (
          <>
            <p className="text-sm text-gray-600 mt-1">The Admin Console reaches every building, so signing in takes a second step: a code from an app on your phone.</p>
            <ol className="list-decimal pl-5 mt-4 mb-3 space-y-1 text-sm text-gray-700">
              <li>Open an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy).</li>
              <li>Scan this code with it.</li>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <div className="flex justify-center mb-2"><img src={stage.qr} alt="QR code to scan with your authenticator app" width={176} height={176} /></div>
            <div className="text-center mb-4">
              {showKey
                ? <p className="text-sm text-gray-700">Setup key: <span className="font-mono select-all">{(stage.secret.match(/.{1,4}/g) || []).join(' ')}</span></p>
                : <button type="button" onClick={() => setShowKey(true)} className="text-sm text-gray-500 underline bg-transparent border-none cursor-pointer">Can’t scan? Show the setup key</button>}
            </div>
          </>
        )}
        {(stage.kind === 'challenge' || setup) && (
          <form onSubmit={submit}>
            <label htmlFor="mfa-code" className="block text-sm font-semibold text-gray-700 mb-1">6-digit code</label>
            <input id="mfa-code" autoFocus inputMode="numeric" autoComplete="one-time-code" placeholder="000000" value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-2xl text-center font-mono tracking-[0.4em] focus:outline-none focus:border-gray-900" />
            {error && <div role="alert" className="text-red-600 text-sm mt-3">{error}</div>}
            <button type="submit" disabled={code.length !== 6 || busy} className="w-full mt-4 bg-gray-900 text-white py-2.5 rounded-lg font-semibold text-sm hover:bg-gray-800 disabled:opacity-50">
              {busy ? 'Checking…' : setup ? 'Turn on two-step sign-in' : 'Continue'}
            </button>
          </form>
        )}
        <div className="mt-4 flex items-center justify-between">
          <button type="button" onClick={signOut} className="text-sm text-gray-500 underline bg-transparent border-none cursor-pointer">Sign out</button>
          {stage.kind === 'challenge' && <span className="text-xs text-gray-500">Lost your phone? Ask another platform admin to reset it.</span>}
        </div>
      </div>
    </div>
  )
}

export default function MfaPage() {
  return <Suspense><MfaForm /></Suspense>
}
