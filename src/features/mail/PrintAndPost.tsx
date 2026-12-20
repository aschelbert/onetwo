/**
 * Print and post: the building prints each letter and takes it to the Post
 * Office itself, instead of a mail vendor doing it. Two pieces, shared by
 * setup step 5, Funds › Bank & Mail, the Board Room Outbox and the mailing
 * history:
 *
 *  PosterCard  who posts the building's letters. Naming someone (a porter,
 *              the manager) emails them every print pack.
 *  PrintPack   one letter: print it, post it, record it. Until the posting
 *              is recorded the letter has not been mailed, and says so. After
 *              that, the outcome from USPS tracking and the signed green card.
 */
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/formatters';
import { useAuthStore } from '@/store/useAuthStore';
import { useMailStore } from '@/store/useMailStore';
import { photoUrl, uploadPhotos } from '@/lib/services/photos';
import { formatDeliveryMethod, formatMailStatus, postingSteps, pricingFor, uspsTrackingUrl } from '@/types/mail';
import type { MailRecord, MailStatus } from '@/types/mail';

const INPUT = 'h-10 w-full rounded-xl border border-ux2-line-strong bg-white px-3 text-[13px] text-ux2-ink';
const LABEL = 'flex flex-col gap-1 text-xs font-semibold text-ux2-ink';
const BTN = 'inline-flex h-9 items-center justify-center rounded-full px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50';
const PRIMARY = cn(BTN, 'bg-ux2-plum text-white hover:opacity-90');
const GHOST = cn(BTN, 'border border-ux2-line-strong bg-white text-ux2-ink hover:bg-ux2-surface');
const EYEBROW = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-ux2-muted';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString() : '');
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

type Note = { ok: boolean; text: string } | null;
const NoteLine = ({ note }: { note: Note }) => (note ? <p role="status" className={cn('m-0 text-xs', note.ok ? 'text-ux2-sage' : 'text-ux2-red-ink')}>{note.text}</p> : null);

/** Who posts the building's letters; they are emailed every print pack. */
export function PosterCard({ className }: { className?: string }) {
  const settings = useMailStore(s => s.mailingSettings);
  const setMailPoster = useMailStore(s => s.setMailPoster);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(settings.mailPosterName);
  const [email, setEmail] = useState(settings.mailPosterEmail);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const named = !!settings.mailPosterEmail;

  const save = async (n: string, e: string) => {
    if (e && !EMAIL_RE.test(e.trim())) { setNote({ ok: false, text: "That email address doesn't look right." }); return; }
    if (e && !n.trim()) { setNote({ ok: false, text: "Add the person's name too." }); return; }
    setBusy(true); setNote(null);
    try { await setMailPoster(n.trim(), e.trim()); setEditing(false); setNote({ ok: true, text: e ? `${n.trim()} will be emailed each letter to print and post.` : 'Nobody is named now. Board members print and post letters from the Outbox.' }); }
    catch (err) { setNote({ ok: false, text: message(err, 'Could not save who posts the letters.') }); }
    finally { setBusy(false); }
  };

  return (
    <div className={cn('flex flex-col gap-2.5 rounded-[14px] border border-ux2-line bg-white px-5 py-4', className)} aria-label="Who posts the letters" data-mail-poster={named ? 'named' : 'none'}>
      <span className={EYEBROW}>Who posts the letters</span>
      {!editing && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ux2-surface px-3 py-2.5">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-semibold">{named ? settings.mailPosterName || settings.mailPosterEmail : 'Whoever sends the letter'}</span>
            <span className="text-xs text-ux2-muted">{named ? `${settings.mailPosterEmail} · emailed every letter to print and post` : 'Board members open each letter in the Outbox. Name a porter or the manager and they are emailed it instead.'}</span>
          </span>
          <span className="flex gap-1.5">
            <button type="button" className={GHOST} disabled={busy} onClick={() => { setName(settings.mailPosterName); setEmail(settings.mailPosterEmail); setEditing(true); setNote(null); }}>{named ? 'Change' : 'Name someone'}</button>
            {named && <button type="button" className={GHOST} disabled={busy} onClick={() => void save('', '')}>Remove</button>}
          </span>
        </div>
      )}
      {editing && (
        <form noValidate className="flex flex-col gap-2.5" onSubmit={e => { e.preventDefault(); void save(name, email); }}>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className={LABEL}>Name<input value={name} onChange={e => setName(e.target.value)} className={INPUT} placeholder="e.g. Sam, the porter" autoComplete="off" /></label>
            <label className={LABEL}>Email<input value={email} onChange={e => setEmail(e.target.value)} type="email" className={INPUT} placeholder="They get a link to each letter" autoComplete="off" /></label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={PRIMARY} disabled={busy || !email.trim()}>{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" className={GHOST} disabled={busy} onClick={() => { setEditing(false); setNote(null); }}>Cancel</button>
          </div>
        </form>
      )}
      <NoteLine note={note} />
      <p className="m-0 text-xs leading-relaxed text-ux2-muted">They do not need an account. A board member still records the tracking number and the day it was posted; the letter counts as mailed from then.</p>
    </div>
  );
}

const STEP = 'flex flex-col gap-2 rounded-xl border border-ux2-line bg-white px-4 py-3';
const StepHead = ({ n, title, done }: { n: number; title: string; done?: boolean }) => (
  <div className="flex items-center gap-2.5">
    <span aria-hidden="true" className={cn('grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold', done ? 'bg-ux2-sage-tint text-ux2-sage' : 'bg-ux2-plum-tint text-ux2-plum')}>{done ? '✓' : n}</span>
    <span className="text-sm font-semibold text-ux2-ink">{title}</span>
  </div>
);

const OUTCOMES: MailStatus[] = ['in-transit', 'delivered', 'returned'];

/** One letter the building posts itself: print it, post it, record it; then its outcome and green card. */
export function PrintPack({ record: r }: { record: MailRecord }) {
  const settings = useMailStore(s => s.mailingSettings);
  const printPackUrl = useMailStore(s => s.printPackUrl);
  const emailPrintPack = useMailStore(s => s.emailPrintPack);
  const markPosted = useMailStore(s => s.markPosted);
  const recordTracking = useMailStore(s => s.recordTracking);
  const setGreenCard = useMailStore(s => s.setGreenCard);
  const viewer = useAuthStore(s => s.currentUser?.name) || 'Board';

  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<Note>(null);
  const [otherEmail, setOtherEmail] = useState('');
  const [tracking, setTracking] = useState('');
  const [date, setDate] = useState(today());
  const [postedBy, setPostedBy] = useState(settings.mailPosterName || viewer);
  const [outcome, setOutcome] = useState<MailStatus | ''>('');
  const [outcomeDate, setOutcomeDate] = useState(today());
  const [cardUrl, setCardUrl] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const waiting = r.status === 'to-post';
  const tracked = r.deliveryMethod !== 'first-class';
  const greenCard = r.deliveryMethod === 'certified-return-receipt';
  const steps = postingSteps(r.deliveryMethod);
  const poster = settings.mailPosterName || settings.mailPosterEmail;
  const estimate = pricingFor('self')[r.deliveryMethod] ?? 0;
  const a = r.recipient.address;

  useEffect(() => {
    let live = true;
    if (!r.greenCard) { setCardUrl(null); return; }
    void photoUrl(r.greenCard).then(u => { if (live) setCardUrl(u); });
    return () => { live = false; };
  }, [r.greenCard]);

  const run = async (what: string, fn: () => Promise<string | void>) => {
    setBusy(what); setNote(null);
    try { const text = await fn(); if (text) setNote({ ok: true, text }); }
    catch (e) { setNote({ ok: false, text: message(e, 'That did not work. Try again.') }); }
    finally { setBusy(''); }
  };

  const open = () => run('open', async () => {
    // Opened before the link arrives, so the browser does not treat it as a pop-up.
    const tab = window.open('', '_blank');
    try {
      const url = await printPackUrl(r.id);
      if (!url) { tab?.close(); return 'Demo mode: no PDF is made here. In a live building this opens the letter, ready to print.'; }
      if (tab) tab.location.href = url; else window.location.href = url;
    } catch (e) { tab?.close(); throw e; }
  });

  const email = (to?: string) => run('email', async () => {
    if (to !== undefined && !EMAIL_RE.test(to.trim())) throw new Error("That email address doesn't look right.");
    const who = await emailPrintPack(r.id, to ? { email: to.trim() } : undefined);
    setOtherEmail('');
    return `Emailed to ${who}. The link in it works for 7 days.`;
  });

  const post = () => run('post', async () => {
    await markPosted(r.id, { trackingNumber: tracked ? tracking : undefined, date, postedBy });
    return 'Recorded. The letter now counts as mailed, and its action shows it as sent.';
  });

  const saveOutcome = () => run('outcome', async () => {
    if (!outcome) return;
    await recordTracking(r.id, { status: outcome, date: outcomeDate });
    setOutcome('');
    return 'Saved to the building\'s record.';
  });

  const addCard = (f: File | undefined) => run('card', async () => {
    if (!f) return;
    const res = await uploadPhotos(`mail/${r.id}`, [f], viewer);
    if (!res.photos.length) throw new Error(res.skipped[0] || 'The photo could not be added.');
    await setGreenCard(r.id, res.photos[0]);
    return 'Green card filed with the letter.';
  });

  return (
    <div className="flex flex-col gap-3 text-[13px] text-ux2-ink" data-print-pack={r.id} data-print-pack-status={r.status}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0"><b className="font-semibold">{r.templateName}</b> <span className="text-ux2-muted">· to {r.recipient.name}, {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} {a.zip} · {formatDeliveryMethod(r.deliveryMethod)}</span></span>
        <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold', waiting ? 'bg-ux2-amber-tint text-ux2-amber' : 'bg-ux2-sage-tint text-ux2-sage')}>{formatMailStatus(r.status)}</span>
      </div>

      {waiting && (
        <>
          <p role="status" className="m-0 rounded-xl bg-ux2-amber-tint px-3 py-2 text-ux2-amber"><b className="font-semibold">This letter has not been mailed yet.</b> It counts as sent once someone records the posting below; until then its action shows the notice as not yet sent.</p>

          <div className={STEP}>
            <StepHead n={1} title="Print it" />
            <p className="m-0 text-xs text-ux2-muted">{r.pageCount > 1 ? `${r.pageCount} pages` : 'One page'}, with the return address and the recipient's address at the top of the first. Print it single-sided at full size.{r.printPackEmailedTo ? ` Already emailed to ${r.printPackEmailedTo}.` : ''}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={PRIMARY} disabled={!!busy} onClick={() => void open()}>{busy === 'open' ? 'Opening…' : 'Download the letter (PDF)'}</button>
              {poster && <button type="button" className={GHOST} disabled={!!busy} onClick={() => void email()}>{busy === 'email' ? 'Sending…' : `Email it to ${poster}`}</button>}
            </div>
            <form noValidate className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); void email(otherEmail); }}>
              <label className={cn(LABEL, 'min-w-[220px] flex-1')}>{poster ? 'Or email it to someone else' : 'Email it to whoever will post it'}<input value={otherEmail} onChange={e => setOtherEmail(e.target.value)} type="email" className={INPUT} placeholder="name@example.com" autoComplete="off" /></label>
              <button type="submit" className={GHOST} disabled={!!busy || !otherEmail.trim()}>Email the letter</button>
            </form>
          </div>

          <div className={STEP}>
            <StepHead n={2} title={`Post it · ${formatDeliveryMethod(r.deliveryMethod)}`} />
            <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-xs text-ux2-muted">{steps.slice(0, -1).map(s => <li key={s}>{s}</li>)}</ol>
            <p className="m-0 text-xs text-ux2-muted">The building pays the Post Office: about ${(estimate / 100).toFixed(2)} at USPS counter prices, which change. ONE two charges nothing for it.</p>
          </div>

          <form noValidate className={STEP} onSubmit={e => { e.preventDefault(); void post(); }} aria-label="Record the posting">
            <StepHead n={3} title="Record it" />
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {tracked && <label className={LABEL}>USPS tracking number<input value={tracking} onChange={e => setTracking(e.target.value)} className={cn(INPUT, 'font-mono')} inputMode="numeric" autoComplete="off" placeholder="9407 1000 0000 0000 0000 00" /></label>}
              <label className={LABEL}>Date posted<input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} className={INPUT} /></label>
              <label className={LABEL}>Posted by<input value={postedBy} onChange={e => setPostedBy(e.target.value)} className={INPUT} autoComplete="off" /></label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" className={PRIMARY} disabled={!!busy}>{busy === 'post' ? 'Saving…' : 'Mark as mailed'}</button>
              <span className="text-xs text-ux2-muted">{tracked ? 'The tracking number is the long number on the Post Office receipt.' : 'USPS does not track First-Class letters, so the date is the record.'}</span>
            </div>
          </form>
        </>
      )}

      {!waiting && (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ux2-muted">
            <span>Posted {day(r.sentAt)}{r.postedBy ? ` by ${r.postedBy}` : ''}</span>
            {r.trackingNumber && <a href={uspsTrackingUrl(r.trackingNumber)} target="_blank" rel="noreferrer" className="font-semibold text-ux2-teal underline">Track with USPS · {r.trackingNumber} ↗</a>}
            {r.printPackPath && <button type="button" className="font-semibold text-ux2-teal underline" disabled={!!busy} onClick={() => void open()}>Open the letter (PDF)</button>}
          </div>

          {r.status !== 'failed' && (
            <form noValidate className={STEP} onSubmit={e => { e.preventDefault(); void saveOutcome(); }} aria-label="Record the outcome">
              <span className="text-sm font-semibold">Delivered or returned</span>
              <p className="m-0 text-xs text-ux2-muted">{tracked ? 'Check the tracking link, then record what USPS shows.' : 'USPS does not track First-Class letters. Record it as returned if the envelope comes back.'}</p>
              <div className="flex flex-wrap items-end gap-2.5">
                <label className={cn(LABEL, 'w-[200px]')}>Where it stands
                  <select value={outcome} onChange={e => setOutcome(e.target.value as MailStatus | '')} className={INPUT}>
                    <option value="">{formatMailStatus(r.status)} (no change)</option>
                    {OUTCOMES.filter(o => o !== r.status).map(o => <option key={o} value={o}>{formatMailStatus(o)}</option>)}
                  </select>
                </label>
                {outcome && <label className={cn(LABEL, 'w-[170px]')}>On<input type="date" value={outcomeDate} max={today()} onChange={e => setOutcomeDate(e.target.value)} className={INPUT} /></label>}
                <button type="submit" className={GHOST} disabled={!!busy || !outcome}>{busy === 'outcome' ? 'Saving…' : 'Save'}</button>
              </div>
            </form>
          )}

          {greenCard && (
            <div className={STEP} data-green-card={r.greenCard ? 'filed' : 'waiting'}>
              <span className="text-sm font-semibold">Signed green card</span>
              {r.greenCard ? (
                <>
                  <p className="m-0 text-xs text-ux2-muted">Filed {day(r.greenCard.addedAt)} by {r.greenCard.by}.</p>
                  {cardUrl && <a href={cardUrl} target="_blank" rel="noreferrer"><img src={cardUrl} alt="The signed green card" className="max-h-56 rounded-lg border border-ux2-line" /></a>}
                </>
              ) : <p className="m-0 text-xs text-ux2-muted">The green card (PS Form 3811) comes back to the building by mail once the letter is signed for. Photograph it and attach it here, so the proof of delivery sits with the letter.</p>}
              <input ref={file} type="file" accept="image/*" className="hidden" aria-label="Photo of the signed green card" onChange={e => { void addCard(e.target.files?.[0]); e.target.value = ''; }} />
              <div className="flex flex-wrap gap-2">
                <button type="button" className={GHOST} disabled={!!busy} onClick={() => file.current?.click()}>{busy === 'card' ? 'Adding…' : r.greenCard ? 'Replace the photo' : 'Attach a photo of the card'}</button>
              </div>
            </div>
          )}
        </>
      )}

      <NoteLine note={note} />

      <ol className="m-0 flex list-none flex-col gap-1 border-t border-ux2-line p-0 pt-2 text-xs" aria-label="What the record shows">
        {r.statusHistory.filter(h => h.status !== 'draft' && h.status !== 'approved').map((h, i) => (
          <li key={i} className="flex gap-2"><span className="w-20 shrink-0 text-ux2-muted">{day(h.timestamp)}</span><span><span className="font-semibold">{formatMailStatus(h.status)}</span>{h.detail ? ` · ${h.detail}` : ''}</span></li>
        ))}
      </ol>
    </div>
  );
}
