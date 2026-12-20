import { useState } from 'react';
import { useMediationStore } from '@/store/useMediationStore';
import type { PartyView } from '@/types/mediation';
import { Button, Card, SectionLabel } from '../../components';
import { ownerTask, ownerTitle, statusLine, TASK_BUTTON } from './ownerCopy';
import SubmitForm from './SubmitForm';
import Waiting from './Waiting';
import DecisionView from './DecisionView';
import CheckinView from './CheckinView';

type Mode = 'summary' | 'answer' | 'answers' | 'decision' | 'checkin';
const TEXT = 'text-sm font-semibold text-ux2-teal hover:underline';

/**
 * One matter between this owner and a neighbor, on My Unit. Everything it
 * shows comes from the view the database built for this owner; it reads no
 * table and nothing of the board's.
 */
export default function MediationCard({ view, firstName }: { view: PartyView; firstName: string }) {
  const store = useMediationStore();
  const [mode, setMode] = useState<Mode>('summary');
  const [busy, setBusy] = useState(false);
  const task = ownerTask(view);
  const id = view.dispute.id;
  const run = async (fn: () => Promise<boolean>, then: Mode) => { setBusy(true); const ok = await fn(); setBusy(false); if (ok) setMode(then); };
  const open = () => setMode(task === 'answer' ? 'answer' : task === 'decision' ? 'decision' : 'checkin');

  return (
    <Card tone="white" aria-label="Between you and a neighbor" data-mediation={id} className={`gap-3 ${task ? 'border-ux2-navy' : ''}`}>
      <SectionLabel>Between you and a neighbor</SectionLabel>
      <h2 className="font-display text-xl font-semibold text-ux2-ink">{ownerTitle(view.dispute.title)}</h2>

      {mode === 'summary' && (
        <>
          <p data-status className="m-0 text-sm text-ux2-ink">{statusLine(view)}</p>
          {task && <Button size="sm" onClick={open} className="min-h-[44px] w-full self-start md:w-auto">{TASK_BUTTON[task]}</Button>}
          <div className="flex flex-wrap gap-4">
            {!task && view.decision && <button type="button" onClick={() => setMode('decision')} className={TEXT}>Read the decision</button>}
            {!view.decision && view.submission && <button type="button" onClick={() => setMode('answers')} className={TEXT}>See my answers</button>}
          </div>
        </>
      )}
      {mode === 'answer' && (
        <SubmitForm view={view} firstName={firstName} busy={busy} error={store.error} onBack={() => setMode('summary')} onSend={v => { void run(() => store.submit(id, v), 'answers'); }} />
      )}
      {mode === 'answers' && <Waiting view={view} firstName={firstName} onBack={() => setMode('summary')} onChange={view.canSubmit ? () => setMode('answer') : undefined} />}
      {mode === 'decision' && view.decision && (
        <DecisionView
          key={view.decision.id}
          view={view} busy={busy} error={store.error} onBack={() => setMode('summary')}
          onAccept={() => { void run(() => store.respond(id, view.decision!.id, 'accept'), 'decision'); }}
          onReconsider={(lineId, reason) => { void run(() => store.respond(id, view.decision!.id, 'reconsider', lineId, reason), 'decision'); }}
        />
      )}
      {mode === 'checkin' && <CheckinView view={view} busy={busy} error={store.error} onBack={() => setMode('summary')} onAnswer={(holding, note) => { void run(() => store.checkin(id, holding, note), 'checkin'); }} />}
    </Card>
  );
}
