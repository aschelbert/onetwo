import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { useMediationStore } from '@/store/useMediationStore';
import { hasOpenPrompt } from '@/lib/mediation/draftDecision';
import type { LineEdit } from '@/lib/mediation/responses';
import type { Decision, DecisionLine, MediationParty } from '@/types/mediation';
import { Button, Card, Chip, Field, INPUT, SectionLabel, Why } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import { asksOf, unitOf } from '../agreement';

const AREA = 'w-full rounded-[14px] border bg-white px-3.5 py-2.5 text-sm font-normal text-ux2-ink placeholder:text-ux2-dim';

function Basis({ text }: { text: string }) {
  if (!text) return null;
  return <p className="m-0 flex items-center gap-1.5 text-xs text-ux2-muted"><Lock aria-hidden size={12} />{text} · only you see this</p>;
}

/** One line of a draft: the sentence, who it asks, an optional date. Saves when you leave a field. */
function DraftLine({ line, parties, onSave, onRemove }: { line: DecisionLine; parties: MediationParty[]; onSave: (patch: Partial<DecisionLine>) => void; onRemove: () => void }) {
  const [body, setBody] = useState(line.body);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => { setBody(line.body); }, [line.id, line.body]);
  const open = !body.trim() || hasOpenPrompt(body);
  return (
    <li data-line={line.id} className="flex flex-col gap-2 border-b border-ux2-line pb-3 last:border-b-0">
      <textarea
        aria-label="Decision line" rows={2} value={body} onChange={e => setBody(e.target.value)}
        onBlur={() => { if (body !== line.body) onSave({ body }); }}
        className={`${AREA} ${open ? 'border-ux2-amber outline outline-1 outline-ux2-amber' : 'border-ux2-line-strong'}`}
      />
      {open && <span className="text-xs font-semibold text-ux2-amber">Finish this line</span>}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Asks of" className="w-[150px]">
          <select value={line.asksPartyId ?? ''} onChange={e => onSave({ asksPartyId: e.target.value || null })} className={INPUT}>
            {parties.map(p => <option key={p.id} value={p.id}>{unitOf(p)}</option>)}
            <option value="">Both</option>
          </select>
        </Field>
        <Field label="By (optional)" className="w-[170px]">
          <input type="date" value={line.dueOn ?? ''} onChange={e => onSave({ dueOn: e.target.value || null })} className={INPUT} />
        </Field>
        {!confirming && <button type="button" onClick={() => setConfirming(true)} className="pb-2.5 text-sm font-semibold text-ux2-teal hover:underline">Remove</button>}
      </div>
      {confirming && (
        <div role="group" aria-label="Remove this line" className="flex flex-wrap items-center gap-2 text-sm text-ux2-ink">
          <span className="min-w-0 flex-1">Remove this line from the draft?</span>
          <Button size="sm" variant="danger" onClick={onRemove}>Remove the line</Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Keep it</Button>
        </div>
      )}
      <Basis text={line.basis} />
    </li>
  );
}

/** The one line being revised after an owner asked. Releasing it asks both to answer again. */
function ReviseLine({ line, parties, names, onRelease, onCancel }: { line: DecisionLine; parties: MediationParty[]; names: string; onRelease: (edit: LineEdit) => void; onCancel: () => void }) {
  const [body, setBody] = useState(line.body);
  const [asks, setAsks] = useState(line.asksPartyId ?? '');
  const [dueOn, setDueOn] = useState(line.dueOn ?? '');
  const changed = body.trim() !== line.body.trim() || asks !== (line.asksPartyId ?? '') || dueOn !== (line.dueOn ?? '');
  const ok = changed && !!body.trim() && !hasOpenPrompt(body);
  return (
    <form aria-label="Revise this line" onSubmit={e => { e.preventDefault(); if (ok) onRelease({ id: line.id, body: body.trim(), asksPartyId: asks || null, dueOn: dueOn || null }); }} className="flex flex-col gap-2 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3">
      <textarea aria-label="Revised line" rows={2} value={body} onChange={e => setBody(e.target.value)} className={`${AREA} border-ux2-line-strong`} />
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Asks of" className="w-[150px]">
          <select value={asks} onChange={e => setAsks(e.target.value)} className={INPUT}>
            {parties.map(p => <option key={p.id} value={p.id}>{unitOf(p)}</option>)}
            <option value="">Both</option>
          </select>
        </Field>
        <Field label="By (optional)" className="w-[170px]"><input type="date" value={dueOn} onChange={e => setDueOn(e.target.value)} className={INPUT} /></Field>
      </div>
      <Why>Releasing a revision asks both to answer again.</Why>
      <div className="flex flex-col gap-2 md:flex-row">
        <Button type="submit" size="sm" disabled={!ok}>Release the revision to {names}</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Leave it as it is</Button>
      </div>
    </form>
  );
}

/**
 * The mediator's decision. A draft is edited in place; once released it is
 * read-only, apart from one line when an owner has asked for it to be looked
 * at again.
 */
export default function DecisionCard({ disputeId, parties, decision, lines, names, canStart, reviseLineId, onStart, onRevise, onCancelRevise, className }: {
  disputeId: string; parties: MediationParty[]; decision: Decision | null; lines: DecisionLine[]; names: string;
  /** Both owners have answered. */
  canStart: boolean;
  reviseLineId: string | null;
  onStart: () => void; onRevise: (edit: LineEdit) => void; onCancelRevise: () => void; className?: string;
}) {
  const store = useMediationStore();
  const draft = decision?.status === 'draft';
  const [ground, setGround] = useState<string[]>(decision?.commonGround ?? []);
  const [reason, setReason] = useState(decision?.reasonNote ?? '');
  useEffect(() => { setGround(decision?.commonGround ?? []); setReason(decision?.reasonNote ?? ''); }, [decision?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveGround = (next: string[]) => { if (decision && JSON.stringify(next) !== JSON.stringify(decision.commonGround)) void store.updateDecision(decision.id, { commonGround: next }); };
  const addLine = () => {
    if (!decision) return;
    void store.saveLine({ decisionId: decision.id, disputeId, body: '[Write the line]', asksPartyId: null, dueOn: null, basis: '', issueId: null, sortOrder: lines.reduce((m, l) => Math.max(m, l.sortOrder), 0) + 1 });
  };

  return (
    <Card tone="white" id="mediation-decision" aria-label="Your decision" className={className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionLabel>Your decision</SectionLabel>
        <div className="flex flex-wrap items-center gap-2">
          {decision && decision.version > 1 && <Chip tone="ghost">Version {decision.version}</Chip>}
          {!decision || draft ? <Chip tone="red">Draft, not released</Chip> : <Chip tone="sage">Released{decision.releasedAt ? ` ${dayLabel(decision.releasedAt.slice(0, 10))}` : ''}</Chip>}
        </div>
      </div>

      {!decision && (canStart ? (
        <>
          <p className="m-0 text-sm text-ux2-ink">Start with a line for each easy trade and each call that is yours. Every line has a prompt in brackets for you to replace.</p>
          <Button variant="ghost" className="self-start" onClick={onStart}>Start from the gaps</Button>
        </>
      ) : <p className="m-0 text-sm text-ux2-muted">You can write the decision once both have answered.</p>)}

      {decision && draft && (
        <>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {lines.map(l => (
              <DraftLine key={l.id} line={l} parties={parties} onSave={patch => { void store.saveLine({ ...l, ...patch }); }} onRemove={() => { void store.removeLine(l.id); }} />
            ))}
          </ul>
          <button type="button" onClick={addLine} className="self-start text-sm font-semibold text-ux2-teal hover:underline">Add a line</button>
          <div role="group" aria-label="What they already agree on" className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-ux2-muted">What they already agree on (up to three short lines)</span>
            {[0, 1, 2].map(i => (
              <input
                key={i} aria-label={`Common ground ${i + 1}`} value={ground[i] ?? ''} className={`${INPUT} ${hasOpenPrompt(ground[i] ?? '') ? 'border-ux2-amber' : ''}`}
                onChange={e => setGround(g => { const next = [0, 1, 2].map(n => g[n] ?? ''); next[i] = e.target.value; return next; })}
                onBlur={() => saveGround(ground.map(g => g.trim()).filter(Boolean))}
              />
            ))}
          </div>
          <Field label="Your reason, in a sentence or two (shown to both on release)">
            <textarea rows={3} value={reason} onChange={e => setReason(e.target.value)} onBlur={() => { if (reason !== decision.reasonNote) void store.updateDecision(decision.id, { reasonNote: reason.trim() }); }} className={`${AREA} border-ux2-line-strong`} />
          </Field>
        </>
      )}

      {decision && !draft && (
        <>
          <ol className="m-0 flex list-decimal flex-col gap-3 pl-5 text-sm text-ux2-ink">
            {lines.map(l => (
              <li key={l.id} data-line={l.id}>
                {reviseLineId === l.id ? <ReviseLine line={l} parties={parties} names={names} onRelease={onRevise} onCancel={onCancelRevise} /> : (
                  <div className="flex flex-col gap-1">
                    <span>{l.body}</span>
                    <span className="text-xs text-ux2-muted">Asks of {asksOf(l, parties)}{l.dueOn ? ` · by ${dayLabel(l.dueOn)}` : ''}</span>
                    <Basis text={l.basis} />
                  </div>
                )}
              </li>
            ))}
          </ol>
          {decision.commonGround.length > 0 && <p className="m-0 text-sm text-ux2-ink"><span className="text-ux2-muted">They already agree on: </span>{decision.commonGround.join(' · ')}</p>}
          {decision.reasonNote && <Why>Your reason: {decision.reasonNote}</Why>}
        </>
      )}
      {store.error && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{store.error}</p>}
    </Card>
  );
}
