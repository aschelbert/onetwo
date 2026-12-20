import { useState } from 'react';
import { Button, Card, Chip, SectionLabel } from '../../components';
import { dayLabel } from '../../home/calendar';
import OwnerAgreement from './OwnerAgreement';
import OwnerCheckin from './OwnerCheckin';
import OwnerConfirm from './OwnerConfirm';
import type { OwnerConcern } from './ownerView';
import { useOwnerDisputes, type OwnerDisputes } from './useOwnerDisputes';

type View = null | 'confirm' | 'sign' | 'checkin';
const ASK: Record<Exclude<View, null>, string> = { confirm: 'Review what we heard', sign: 'Read and sign', checkin: 'Tell us if it is holding' };

function Concern({ c, api }: { c: OwnerConcern; api: OwnerDisputes }) {
  const [view, setView] = useState<View>(null);
  const close = () => setView(null);
  return (
    <Card aria-label={`Your concern about ${c.what}`} data-concern={c.id} className="gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel>Your concern about {c.what}</SectionLabel>
        {c.feesPaused && <Chip tone="teal">Late fees paused</Chip>}
      </div>
      {view === 'confirm' ? <OwnerConfirm concern={c} onAnswer={async (ok, text) => (await api.answer(c.id, ok, text)).ok} onClose={close} />
        : view === 'sign' ? <OwnerAgreement concern={c} onSign={name => api.sign(c, name)} onClose={close} />
          : view === 'checkin' ? <OwnerCheckin concern={c} onAnswer={async (holding, note) => (await api.checkin(c.id, holding, note)).ok} onClose={close} />
            : (
              <>
                <p className="m-0 text-sm text-ux2-ink">{c.nextPlain}{c.waitingOnYou === 'confirm' && c.nextDate ? ` Please answer by ${dayLabel(c.nextDate)}.` : ''}</p>
                {c.agreement?.mySignature && <p className="m-0 text-xs text-ux2-muted">Signed {dayLabel(c.agreement.mySignature.signedAt.slice(0, 10))}.</p>}
                {c.terms.length > 0 && (
                  <ul aria-label="What you agreed to do" className="m-0 flex list-none flex-col gap-0 p-0">
                    {c.terms.map(t => (
                      <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-ux2-line py-2 text-sm text-ux2-ink last:border-b-0">
                        <span className="min-w-0 flex-1">{t.body}<span className="block text-xs text-ux2-muted">{[t.plan && t.plan.paid !== null ? `${t.plan.paid} of ${t.plan.months} paid` : '', t.dueOn ? `by ${dayLabel(t.dueOn)}` : ''].filter(Boolean).join(' · ')}</span></span>
                        {t.doneAt ? <Chip tone="sage">Done</Chip> : t.canMarkDone ? <Button size="sm" variant="ghost" onClick={() => { void api.termDone(t.id); }}>Done</Button> : null}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex flex-wrap gap-2">
                  {c.waitingOnYou && <Button size="sm" onClick={() => setView(c.waitingOnYou)}>{ASK[c.waitingOnYou]}</Button>}
                  {!c.waitingOnYou && c.agreement && <Button size="sm" variant="ghost" onClick={() => setView('sign')}>Read what we agreed</Button>}
                </div>
              </>
            )}
    </Card>
  );
}

/** On My Unit: one card per concern the board is working through with this owner. Nothing when there is none. */
export default function OwnerConcernCard({ units, today }: { units: string[]; today: string }) {
  const api = useOwnerDisputes(units, today);
  if (api.rows.length === 0) return null;
  return <>{api.rows.map(c => <Concern key={c.id} c={c} api={api} />)}</>;
}
