import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useTenantContext } from '@/components/TenantProvider';
import { fmt } from '@/lib/formatters';
import { supabase, isBackendEnabled } from '@/lib/supabase';
import { myPreference, setMyPreference, type MyPreference } from '@/lib/marketingPrefs';
import { emailOffExplanation, myEmailOff, restoreMyEmail, type EmailOff } from '@/lib/emailStatus';
import { passwordError } from '@/lib/passwordPolicy';
import PasswordRules from '@/features/auth/PasswordRules';
import { MfaSetup } from '@/features/auth/MfaScreens';
import { mfaRequiredForRole, mfaStatus, removeAuthenticator } from '@/lib/mfa';
import { recordSensitive } from '@/lib/auditTrail';
import { SEATS } from '@/features/setup/invites';
import { Button, Card, Chip, Inner, SectionLabel, Cell, Why, Field, INPUT } from '../../components';
import StewardshipCard from '../../home/StewardshipCard';
import { dayLabel } from '../../home/calendar';
import { useStoreSnapshot } from '../../runbook/adapters';
import { boardEvents, stewardshipFor } from '../../score/events';
import { bandFor, computeScorecard } from '../../score/stewardship';
import { dimensionLines, lowestDimension, recentReceipts, type MeSnapshot } from '../metrics';

const HOW: Record<string, string> = {
  Timeliness: 'Dues paid by the due date and requests answered by their date. Full credit on time, half a week late, a quarter a month late.',
  Compliance: 'Filings and dated obligations met on time; invoices and assessments paid by their date.',
  Oversight: 'Actions closed and none past their target; for board members, the board checklist.',
  Reach: 'Showing up: meetings attended, in person, remote or by proxy.',
  Impact: 'Ballots cast and board decisions voted on, of the ones you could.',
};

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? 'bg-ux2-navy' : 'bg-ux2-line-strong'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
    </button>
  );
}

/**
 * Product news, tips and offers by email: the same answer as the checkbox at
 * signup and the Unsubscribe link in those emails. Kept on the account, not
 * in this browser, because it decides what we are allowed to send. Hidden in
 * the demo and whenever the current answer cannot be read.
 */
function ProductEmailsRow() {
  const [pref, setPref] = useState<MyPreference | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!isBackendEnabled || !supabase) return;
    let cancelled = false;
    myPreference(supabase).then(v => { if (!cancelled) setPref(v); });
    return () => { cancelled = true; };
  }, []);
  if (pref === null || !supabase) return null;
  const sb = supabase;
  const change = async (next: boolean) => {
    const before = pref;
    setPref(next ? 'pending' : 'off');
    setFailed(false);
    const saved = await setMyPreference(sb, next);
    if (saved === null) { setPref(before); setFailed(true); } else setPref(saved);
  };
  return (
    <Inner className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-3">
        <Cell title="Product news and offers by email" note="Tips, new features and offers from ONE two. Account and building emails are sent either way." />
        <Toggle on={pref !== 'off'} onChange={change} label="Product news and offers by email" />
      </div>
      {pref === 'pending' && <p role="status" className="text-xs text-ux2-muted">We emailed you a link. Press Confirm in that email to start getting product emails.</p>}
      {failed && <p role="alert" className="text-xs text-ux2-red-ink">That didn&apos;t save. Try again in a moment.</p>}
    </Inner>
  );
}

/**
 * Shown only when email from the app is not reaching this person: they
 * pressed the Unsubscribe our email provider adds to every message (which
 * stops notices, invoices and password resets too), or their mailbox turned
 * us away. Says so plainly and turns email back on in one press.
 */
export function EmailOffRow() {
  const [off, setOff] = useState<EmailOff | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    if (!isBackendEnabled || !supabase) return;
    let cancelled = false;
    myEmailOff(supabase).then(v => { if (!cancelled) setOff(v); });
    return () => { cancelled = true; };
  }, []);
  if (restored) return <Inner><p role="status" className="m-0 text-sm text-ux2-ink">Email is back on. Notices, invoices and password resets will reach you again.</p></Inner>;
  if (!off || !supabase) return null;
  const sb = supabase;
  const turnOn = async () => {
    setBusy(true); setError('');
    const problem = await restoreMyEmail(sb);
    setBusy(false);
    if (problem) setError(problem); else { setOff(null); setRestored(true); }
  };
  return (
    <Inner className="flex flex-col gap-1 border border-ux2-red-ink/30">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Cell title="Email to you is turned off" note={`${emailOffExplanation(off.reason)}${off.since ? ` Since ${dayLabel(off.since.slice(0, 10))}.` : ''} Meeting notices, invoices and password resets are not reaching you.`} />
        <Button size="sm" disabled={busy} onClick={() => void turnOn()}>{busy ? 'Turning on…' : 'Turn email back on'}</Button>
      </div>
      {error && <p role="alert" className="text-xs text-ux2-red-ink">{error}</p>}
    </Inner>
  );
}

/**
 * Change the password without leaving the account or waiting for an email.
 * Someone who is signed in has already proved who they are; the reset link
 * from the sign-in page is for people who are locked out.
 */
export function PasswordRow({ live }: { live: boolean }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const close = () => { setEditing(false); setPassword(''); setAgain(''); setError(''); };
  const save = async () => {
    const problem = passwordError(password) ?? (password !== again ? 'The two passwords don\u2019t match.' : null);
    if (problem) { setError(problem); return; }
    if (!supabase) return;
    setBusy(true); setError('');
    const { error: failed } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (failed) { setError(/reauth|recent/i.test(failed.message) ? 'For your security, sign out and back in, then change your password.' : failed.message || 'That didn\u2019t save. Try again in a moment.'); return; }
    close(); setDone(true);
  };
  if (!live || !supabase) {
    return <Inner className="flex flex-wrap items-center justify-between gap-3"><Cell title="Password" note="•••••••• · change from the sign-in page" /><Button size="sm" variant="ghost" onClick={() => navigate('/reset-password')}>Change</Button></Inner>;
  }
  return (
    <Inner className="flex flex-col gap-2">
      {editing ? (
        <form onSubmit={e => { e.preventDefault(); void save(); }} className="flex flex-col gap-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Field label="New password"><input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className={INPUT} aria-describedby="account-password-rules" /></Field>
            <Field label="New password, again"><input type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} className={INPUT} /></Field>
          </div>
          <PasswordRules password={password} id="account-password-rules" />
          {error && <p role="alert" className="m-0 text-xs text-ux2-red-ink">{error}</p>}
          <div className="flex gap-2"><Button type="submit" size="sm" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</Button><Button type="button" size="sm" variant="ghost" onClick={close}>Cancel</Button></div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Cell title="Password" note={done ? 'Changed just now. Use the new one next time you sign in.' : '•••••••• · change it here, no email needed'} />
          <Button size="sm" variant="ghost" onClick={() => { setDone(false); setEditing(true); }}>Change</Button>
        </div>
      )}
    </Inner>
  );
}

/**
 * A board member's own seat. An invitation can make someone a board member
 * without naming the seat, so they confirm it here. In a live building the
 * server decides (set_my_board_seat): an officer seat someone else holds is
 * refused with that person's name.
 */
function BoardSeatRow({ tenantId, live }: { tenantId: string; live: boolean }) {
  const user = useAuthStore(s => s.currentUser);
  const mine = useBuildingStore(s => s.board.find(b => b.name === user.name || (!!b.email && b.email.toLowerCase() === user.email.toLowerCase())));
  const current = SEATS.find(s => s.label === mine?.role);
  const [editing, setEditing] = useState(false);
  const [seat, setSeat] = useState(current?.key ?? SEATS[0].key);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    const label = SEATS.find(s => s.key === seat)?.label ?? '';
    setError('');
    if (live && supabase) {
      setSaving(true);
      const { data, error: failed } = await supabase.rpc('set_my_board_seat', { p_tenant_id: tenantId, p_seat: seat });
      setSaving(false);
      if (failed || !data?.success) { setError(data?.error ?? 'That didn\u2019t save. Try again in a moment.'); return; }
    }
    // The server has already written the directory row, so only this screen's copy changes.
    useBuildingStore.setState(s => ({
      board: mine
        ? s.board.map(b => b.id === mine.id ? { ...b, role: label } : b)
        : [...s.board, { id: `seat-${user.id}`, name: user.name, role: label, email: user.email, phone: user.phone ?? '', term: '' }],
    }));
    setEditing(false);
  };
  return (
    <Inner className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {editing ? (
          <form onSubmit={e => { e.preventDefault(); void save(); }} className="flex flex-1 flex-wrap items-end gap-2">
            <Field label="Board position" className="min-w-[200px] flex-1">
              <select value={seat} onChange={e => setSeat(e.target.value)} className={INPUT}>{SEATS.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
            </Field>
            <Button type="submit" size="sm" disabled={saving}>Save</Button><Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setError(''); }}>Cancel</Button>
          </form>
        ) : (
          <>
            <Cell title="Board position" note={current ? `${current.label} · shown in the board directory` : 'Not confirmed yet · tell the building which seat you hold'} />
            <Button size="sm" variant={current ? 'ghost' : 'primary'} onClick={() => { setSeat(current?.key ?? SEATS[0].key); setEditing(true); }}>{current ? 'Change' : 'Confirm'}</Button>
          </>
        )}
      </div>
      {error && <p role="alert" className="text-xs text-ux2-red-ink">{error}</p>}
    </Inner>
  );
}

/**
 * Two-step sign-in: a code from an authenticator app after the password.
 * Board members cannot turn it off; MfaGate asks them to set it up. Everyone
 * else may choose it here.
 */
export function TwoStepRow({ live, required }: { live: boolean; required: boolean }) {
  const [factorId, setFactorId] = useState<string | null | undefined>(undefined);
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = () => { void mfaStatus().then(s => setFactorId(s.factorId)).catch(() => setFactorId(null)); };
  useEffect(() => { if (live) load(); }, [live]);
  if (!live) {
    return <Inner className="flex flex-wrap items-center justify-between gap-3"><Cell title="Two-step sign-in" note="A code from an authenticator app after your password. Not part of the demo." /></Inner>;
  }
  const turnOff = async () => {
    if (!factorId || !window.confirm('Turn off two-step sign-in? Your password alone will sign you in.')) return;
    setBusy(true); setError('');
    const problem = await removeAuthenticator(factorId);
    setBusy(false);
    if (problem) { setError(/aal2/i.test(problem) ? 'Sign out and back in with your code, then turn it off.' : problem); return; }
    recordSensitive('security.two_step_off', 'Two-step sign-in', 'Turned off their own two-step sign-in');
    load();
  };
  const on = !!factorId;
  const note = factorId === undefined ? 'Checking…'
    : on ? (required ? 'On · required for your role. Lost your phone? Email support@getonetwo.com.' : 'On · you enter a code from your authenticator app when you sign in')
    : 'Off · add a code from an authenticator app to your sign-in';
  return (
    <Inner className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Cell title="Two-step sign-in" note={note} />
        {factorId === null && <Button size="sm" variant="ghost" onClick={() => setSetup(true)}>Set up</Button>}
        {on && !required && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void turnOff()}>{busy ? 'Turning off…' : 'Turn off'}</Button>}
      </div>
      {error && <p role="alert" className="m-0 text-xs text-ux2-red-ink">{error}</p>}
      {setup && <MfaSetup required={false} onDone={() => { setSetup(false); load(); recordSensitive('security.two_step_on', 'Two-step sign-in', 'Set up an authenticator app'); }} onCancel={() => setSetup(false)} cancelLabel="Not now" />}
    </Inner>
  );
}

function ProfileRow({ label, value, note, onSave, type = 'text', action = 'Change' }: { label: string; value: string; note?: string; onSave?: (v: string) => void; type?: string; action?: string }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(value);
  return (
    <Inner className="flex flex-wrap items-center justify-between gap-3">
      {editing && onSave ? (
        <form onSubmit={e => { e.preventDefault(); onSave(v); setEditing(false); }} className="flex flex-1 flex-wrap items-end gap-2">
          <Field label={label} className="min-w-[200px] flex-1"><input type={type} value={v} onChange={e => setV(e.target.value)} className={INPUT} /></Field>
          <Button type="submit" size="sm">Save</Button><Button type="button" size="sm" variant="ghost" onClick={() => { setEditing(false); setV(value); }}>Cancel</Button>
        </form>
      ) : (
        <>
          <Cell title={label} note={`${value || '—'}${note ? ` · ${note}` : ''}`} />
          {onSave && <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>{action}</Button>}
        </>
      )}
    </Inner>
  );
}

/** On desktop a card beside the stewardship card takes the row's height without setting it, so the row stays the stewardship card's height. */
const FIT = 'lg:h-0 lg:min-h-full lg:overflow-hidden';

export default function AccountTab({ snap }: { snap: MeSnapshot }) {
  const navigate = useNavigate();
  const store = useStoreSnapshot(snap.today);
  const board = useBuildingStore(s => s.board);
  const user = useAuthStore(s => s.currentUser);
  const updateProfile = useAuthStore(s => s.updateProfile);
  const units = useFinancialStore(s => s.units);
  const tenant = useTenantContext();
  const view = useMemo(() => stewardshipFor(store), [store]);
  const lines = dimensionLines(view.you, view.building.dims);
  const recent = recentReceipts(view.events, snap.today, 3);
  const lowest = lowestDimension(view.you);
  const leaderboard = useMemo(() => snap.viewer.isBoard
    ? board.map(b => ({ name: b.name, role: b.role, score: computeScorecard(boardEvents(store, { name: b.name, officerTitle: b.role })).total, you: b.name === snap.viewer.name })).sort((a, b) => b.score - a.score)
    : [], [board, store, snap.viewer]);
  const rank = leaderboard.findIndex(l => l.you) + 1;
  const ahead = rank > 1 ? leaderboard[rank - 2] : null;
  const me = board.find(b => b.name === snap.viewer.name);
  const mine = units.filter(u => snap.viewer.linkedUnits.includes(u.number));
  const [prefs, setPrefs] = useState(() => { try { return JSON.parse(localStorage.getItem('onetwo-ux2-prefs') || '{}'); } catch { return {}; } });
  const setPref = (k: string, v: unknown) => { const next = { ...prefs, [k]: v }; setPrefs(next); try { localStorage.setItem('onetwo-ux2-prefs', JSON.stringify(next)); } catch { /* ignore */ } };
  const digest = prefs.digest ?? true;
  const weekly = prefs.weekly ?? true;
  const cards = prefs.cards ?? true;
  const letters: string[] = prefs.letters ?? ['In-app', 'Email'];
  const exportData = () => {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), profile: user, units: mine, events: view.events }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `my-data-${snap.today}.json`; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* The row is as tall as the stewardship card, the same as on Home; the cards beside it fill that height (FIT) instead of stretching it. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <StewardshipCard you={view.you} events={view.events} buildingDims={view.building.dims} buildingTotal={view.building.total} group={view.group} subject={`${bandFor(view.you.total)} · ${snap.viewer.officerTitle ?? (snap.viewer.isBoard ? 'board member' : 'owner')} · this year`} />
        <Card aria-label="This month" className={`gap-2 ${FIT}`}>
          <div className="flex items-center justify-between gap-2"><SectionLabel>This month</SectionLabel><Chip tone="ghost">{view.events.length} events behind this score</Chip></div>
          <div><span className="text-[34px] font-semibold leading-none tracking-[-0.03em] text-ux2-ink">{view.you.total}</span><span className="text-sm text-ux2-muted"> composite · {bandFor(view.you.total)}</span></div>
          <div className="text-xs text-ux2-muted">Last {recent.length} scored events, each with a receipt</div>
          <div className="flex min-h-0 flex-col gap-2 lg:flex-1 lg:overflow-y-auto">
            {recent.length === 0 ? <Why>Nothing scored yet.</Why> : recent.map(e => (
              <Inner key={e.id} className="flex items-center justify-between gap-3 !py-2.5" title={`${e.label} · ${dayLabel(e.date)}${e.reason ? ` · ${e.reason}` : ''}`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ux2-ink">{e.label}</span>
                  <span className="block truncate text-xs text-ux2-muted">{dayLabel(e.date)}{e.reason ? ` · ${e.reason}` : ''}</span>
                </span>
                <Chip tone={e.earned >= e.available ? 'teal' : e.earned > 0 ? 'amber' : 'red'} className="shrink-0">{e.dimension} {e.earned > 0 ? `+${e.points}` : '0'}</Chip>
              </Inner>
            ))}
          </div>
          <Inner className="flex shrink-0 items-center justify-between gap-3"><Cell title="All events" note="by dimension, since you joined" /><button type="button" onClick={() => navigate('/community')} className="text-xs font-semibold text-ux2-teal hover:underline">Overview ›</button></Inner>
        </Card>
        {snap.viewer.isBoard ? (
          <Card tone="red" aria-label="On the board" className={`gap-1 ${FIT}`}>
            <SectionLabel className="text-white/[0.75]">On the board</SectionLabel>
            <div className="text-2xl font-semibold">{snap.viewer.officerTitle ?? 'Board member'}</div>
            {rank > 0 && <div><span className="text-[34px] font-semibold leading-none tracking-[-0.03em]">{rank}</span><span className="text-sm text-white/[0.8]"> of {leaderboard.length} on the leaderboard</span></div>}
            <div className="mt-1">
              {me?.term && <div className="flex justify-between border-b border-white/[0.15] py-1.5 text-sm"><span className="text-white/[0.8]">Term</span><b className="font-semibold">{me.term}</b></div>}
              {ahead && <div className="flex justify-between border-b border-white/[0.15] py-1.5 text-sm"><span className="text-white/[0.8]">Ahead of you</span><b className="font-semibold">{ahead.name.split(' ')[0]} · {ahead.score}</b></div>}
              <div className="flex justify-between py-1.5 text-sm"><span className="text-white/[0.8]">Board mean · building avg</span><b className="font-semibold">{leaderboard.length ? Math.round(leaderboard.reduce((t, l) => t + l.score, 0) / leaderboard.length) : '—'} · {view.building.total}</b></div>
            </div>
            <button type="button" onClick={() => navigate('/community')} className="mt-auto flex items-center justify-between rounded-xl bg-white/[0.12] px-3 py-2 text-left text-[13px] text-white"><span><b className="font-semibold">Full leaderboard</b> · Community › Overview</span><Chip tone="white" className="!bg-white !text-ux2-red-ink">Open</Chip></button>
          </Card>
        ) : (
          <Card tone="teal" aria-label="Your place" className={FIT}>
            <SectionLabel className="text-white/[0.66]">Among the owners</SectionLabel>
            <div className="text-2xl font-semibold">{view.you.total} · {bandFor(view.you.total)}</div>
            <p className="m-0 text-sm text-white/[0.85]">Owners average {view.building.total}. Lift {lowest} first: {HOW[lowest]}</p>
            <button type="button" onClick={() => navigate('/community')} className="self-start text-xs font-semibold text-white underline-offset-2 hover:underline">The leaderboard · Community › Overview</button>
          </Card>
        )}
      </div>

      <div className={`grid grid-cols-1 gap-4 ${snap.viewer.isBoard && leaderboard.length > 0 ? 'lg:grid-cols-2' : ''}`}>
        <Card tone="cyan" aria-label="By dimension" className="gap-2">
          <div className="flex items-center justify-between gap-2"><SectionLabel className="text-ux2-navy/[0.65]">By dimension</SectionLabel><span className="text-xs font-semibold text-ux2-navy underline">How the score works</span></div>
          {lines.map(l => (
            <div key={l.dimension} className="flex items-center gap-3 rounded-[14px] bg-white px-3.5 py-2.5">
              <Chip tone={l.dimension === 'Timeliness' ? 'teal' : l.dimension === 'Compliance' ? 'sage' : l.dimension === 'Oversight' ? 'plum' : l.dimension === 'Reach' ? 'amber' : 'ghost'} className="w-[96px] justify-center">{l.dimension}</Chip>
              <span className="min-w-0 flex-1 text-xs text-ux2-ink">{HOW[l.dimension]} · {l.earned} of {l.available} credit{l.available === 1 ? '' : 's'}</span>
              <b className="w-8 text-right text-lg font-semibold text-ux2-ink">{l.pct}</b>
            </div>
          ))}
          <Why className="text-ux2-navy/[0.7]">Timeliness and Compliance weigh 35 points each, Oversight, Reach and Impact 10 each. Scored monthly; receipts for every event are above.</Why>
        </Card>
        {snap.viewer.isBoard && leaderboard.length > 0 && (
          <Card tone="teal" aria-label="Board leaderboard" className="gap-2">
            <div className="flex items-center justify-between gap-2"><SectionLabel className="text-white/[0.66]">Board leaderboard</SectionLabel><span className="text-xs text-white/[0.66]">composite · band</span></div>
            {leaderboard.map((l, i) => (
              <div key={l.name} className={`flex items-center gap-3 rounded-[14px] px-3 py-2 ${l.you ? 'border border-white bg-white/[0.12]' : 'bg-white/[0.08]'}`}>
                <span className="w-5 text-right text-sm font-semibold text-white/[0.6]">{i + 1}</span>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.15] text-[11px] font-bold text-white">{l.name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase()}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-white"><b className="font-semibold">{l.you ? 'You' : l.name.split(' ')[0]}</b> · {l.role}</span>
                <Chip tone={l.score >= 90 ? 'cyan' : l.score >= 80 ? 'sage' : l.score >= 70 ? 'amber' : 'red'}>{bandFor(l.score)} · {l.score}</Chip>
              </div>
            ))}
            <Why className="text-white/[0.7]">Board mean {leaderboard.length ? Math.round(leaderboard.reduce((t, l) => t + l.score, 0) / leaderboard.length) : '—'} against the building average of {view.building.total}. Only board members see this list.</Why>
          </Card>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card aria-label="Profile" className="gap-2">
            <SectionLabel>Profile</SectionLabel>
            <ProfileRow label="Name" value={user.name} onSave={v => updateProfile({ name: v })} />
            <ProfileRow label="Email" value={user.email} note="verified" type="email" onSave={v => updateProfile({ email: v })} />
            {snap.viewer.role === 'BOARD_MEMBER' && <BoardSeatRow tenantId={tenant.id} live={isBackendEnabled && !tenant.isDemo} />}
            <ProfileRow label="Phone" value={user.phone} note="for the directory and support calls only" type="tel" onSave={v => updateProfile({ phone: v })} />
            <PasswordRow live={isBackendEnabled && !tenant.isDemo} />
            <TwoStepRow live={isBackendEnabled && !tenant.isDemo} required={mfaRequiredForRole(snap.viewer.role)} />
            <Inner className="flex items-center justify-between gap-3"><Cell title="Linked units" note={snap.viewer.linkedUnits.length ? snap.viewer.linkedUnits.map(u => `${u} · owner`).join(', ') : 'none'} /><Button size="sm" variant="ghost" onClick={() => navigate('/my-unit')}>My Unit</Button></Inner>
          </Card>
          <Card aria-label="Preferences" className="gap-2.5">
            <SectionLabel>Preferences</SectionLabel>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Language"><select value={prefs.language ?? 'en-US'} onChange={e => setPref('language', e.target.value)} className={INPUT}><option value="en-US">English (US)</option><option value="es">Español</option></select></Field>
              <Field label="Time zone"><select value={prefs.tz ?? 'America/New_York'} onChange={e => setPref('tz', e.target.value)} className={INPUT}><option value="America/New_York">Eastern · Washington DC</option><option value="America/Chicago">Central</option><option value="America/Denver">Mountain</option><option value="America/Los_Angeles">Pacific</option></select></Field>
            </div>
            <div className="text-xs font-semibold text-ux2-muted">How letters reach me</div>
            <div className="flex flex-wrap gap-1.5">{['In-app', 'Email', 'Mail'].map(m => <button key={m} type="button" onClick={() => setPref('letters', letters.includes(m) ? letters.filter(x => x !== m) : [...letters, m])} className="rounded-full"><Chip tone={letters.includes(m) ? 'navy' : 'ghost'}>{m}</Chip></button>)}</div>
            <Why>Notices, demand letters and meeting packets. Pick more than one. Certified mail is always sent on paper, whatever you choose here.</Why>
          </Card>
          <Card aria-label="Danger zone" className="gap-2">
            <SectionLabel>Danger zone</SectionLabel>
            <Inner className="flex items-center justify-between gap-3"><Cell title="Download my data" note="Profile, unit ledger, receipts and scored events as a file" /><Button size="sm" variant="ghost" onClick={exportData}>Download</Button></Inner>
            <Inner className="flex items-center justify-between gap-3"><Cell title="Delete account" note={`Your ${snap.viewer.isBoard ? 'board seat and ' : ''}unit records stay with the building; your sign-in goes away`} /><Button size="sm" variant="danger" onClick={() => navigate('/support')}>Delete…</Button></Inner>
          </Card>
        </div>
        <div className="flex flex-col gap-4">
          <Card aria-label="Notifications" className="gap-2">
            <SectionLabel>Notifications</SectionLabel>
            <EmailOffRow />
            {[
              ['Home cards', 'Approvals, replies, meeting and vote reminders', cards, (v: boolean) => setPref('cards', v)],
              ['Daily digest email, 7am', 'New posts, requests and what is due today', digest, (v: boolean) => { setPref('digest', v); updateProfile({ notifications: { ...user.notifications, email: v } }); }],
              ['Weekly board digest, Monday', 'Actions, bills awaiting approval, obligations', weekly, (v: boolean) => setPref('weekly', v)],
            ].map(([t, d, on, set]) => <Inner key={String(t)} className="flex items-center justify-between gap-3"><Cell title={String(t)} note={String(d)} /><Toggle on={on as boolean} onChange={set as (v: boolean) => void} label={String(t)} /></Inner>)}
            <ProductEmailsRow />
          </Card>
          <Card aria-label="Units on this account" className="gap-2">
            <div className="flex items-center justify-between gap-2"><SectionLabel>Units on this account</SectionLabel>{mine.length > 1 && <button type="button" onClick={() => navigate('/my-unit')} className="text-xs font-semibold text-ux2-teal hover:underline">See both units together</button>}</div>
            {mine.length === 0 ? <Why>No unit linked yet.</Why> : mine.map(u => (
              <Inner key={u.number} className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ux2-navy text-xs font-bold text-white">{u.number}</span><Cell title={`Unit ${u.number} · ${u.owner === user.name ? 'owner-occupant' : 'owner'}`} note={`${u.moveIn ? `Since ${dayLabel(u.moveIn)} · ` : ''}dues ${fmt(u.monthlyFee)} · ${u.balance > 0 ? `${fmt(u.balance)} open` : 'current'}`} /></span>
                <Button size="sm" variant="ghost" onClick={() => navigate('/my-unit')}>Open</Button>
              </Inner>
            ))}
            <Inner className="flex items-center justify-between gap-3"><Cell title="Link a unit you own" note="Enter the unit; the board checks the deed on record and the unit joins this sign-in. Votes stay one per unit." /><Button size="sm" variant="ghost" onClick={() => navigate('/my-unit')}>Link a unit</Button></Inner>
          </Card>
          <Card aria-label="Switch building" className="gap-2">
            <SectionLabel>Switch building</SectionLabel>
            <Inner className="flex items-center justify-between gap-3"><Cell title={tenant.name} note={`${snap.viewer.officerTitle ?? snap.viewer.role.replace('_', ' ').toLowerCase()}${snap.viewer.linkedUnits[0] ? ` · Unit ${snap.viewer.linkedUnits[0]}` : ''}`} /><Chip tone="navy">Current</Chip></Inner>
            <Button size="sm" variant="ghost" className="self-start" onClick={() => navigate('/login?create=1&add=1')}>Add a building</Button>
            <Why>One sign-in, one building at a time. Add another and the avatar menu lets you switch.</Why>
          </Card>
        </div>
      </div>
    </div>
  );
}
