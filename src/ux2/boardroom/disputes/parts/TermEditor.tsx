import { Field, INPUT } from '../../../components';
import { dayLabel } from '../../../home/calendar';
import { money } from '../agreement';
import type { LeadMember } from '../leads';
import { draftSentence, TRADE_KINDS, type TermDraft, type TradeKind } from '../trade';

export interface FeeOption { index: number; amount: number; date: string }
export interface InvoiceOption { id: string; label: string; balance: number }

/** One promise: the sentence, who keeps it, by when, and what kind it is. */
export default function TermEditor({ draft, onChange, ownerFirst, unit, roster, fees, invoices }: {
  draft: TermDraft; onChange: (d: TermDraft) => void; ownerFirst: string; unit: string; roster: Pick<LeadMember, 'id' | 'name' | 'title'>[];
  fees: FeeOption[]; invoices: InvoiceOption[];
}) {
  const set = (patch: Partial<TermDraft>) => onChange({ ...draft, ...patch });
  const generated = draft.type === 'payment_plan' || draft.type === 'fee_waiver';
  const sentence = draftSentence(draft, unit);
  const toMeeting = draft.type === 'notice_practice' && draft.bring;
  return (
    <div data-term-editor className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <Field label="The promise, in one sentence" className="md:col-span-2">
        {generated
          ? <input readOnly aria-readonly value={sentence || (draft.type === 'payment_plan' ? 'Fill in the plan below.' : 'Pick the late fee below.')} className={`${INPUT} bg-ux2-surface`} />
          : <input value={draft.body} onChange={e => set({ body: e.target.value })} className={INPUT} />}
      </Field>
      <Field label="Who">
        <select value={draft.who} onChange={e => set({ who: e.target.value })} className={INPUT}>
          <option value="">Pick who</option>
          <option value="owner">{ownerFirst}</option>
          {roster.map(m => <option key={m.id} value={m.id}>{m.title || m.name}</option>)}
        </select>
      </Field>
      <Field label="Kind">
        <select value={draft.type} onChange={e => set({ type: e.target.value as TradeKind, ...(e.target.value === 'payment_plan' && !draft.who ? { who: 'owner' } : {}) })} className={INPUT}>
          {TRADE_KINDS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
      </Field>
      {draft.type === 'payment_plan' ? (
        <>
          {invoices.length > 0 && (
            <Field label="Which charge" className="md:col-span-2">
              <select value={draft.invoiceId} onChange={e => { const inv = invoices.find(i => i.id === e.target.value); set({ invoiceId: e.target.value, ...(inv ? { total: String(inv.balance) } : {}) }); }} className={INPUT}>
                <option value="">Not tied to one charge</option>
                {invoices.map(i => <option key={i.id} value={i.id}>{i.label} · {money(i.balance)} open</option>)}
              </select>
            </Field>
          )}
          <Field label="Total"><input type="number" min="0" step="0.01" inputMode="decimal" value={draft.total} onChange={e => set({ total: e.target.value })} className={INPUT} /></Field>
          <Field label="Months">
            <select value={draft.months} onChange={e => set({ months: Number(e.target.value) })} className={INPUT}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>
          <Field label="First payment date"><input type="date" value={draft.firstDue} onChange={e => set({ firstDue: e.target.value })} className={INPUT} /></Field>
        </>
      ) : toMeeting ? (
        <Field label="By when"><input readOnly aria-readonly value="Next board meeting" className={`${INPUT} bg-ux2-surface`} /></Field>
      ) : (
        <div className="flex flex-col gap-1.5">
          <Field label="By when"><input type="date" value={draft.when === 'signing' ? '' : draft.when} disabled={draft.when === 'signing'} onChange={e => set({ when: e.target.value })} className={INPUT} /></Field>
          <label className="flex items-center gap-2 text-xs font-semibold text-ux2-muted"><input type="checkbox" checked={draft.when === 'signing'} onChange={e => set({ when: e.target.checked ? 'signing' : '' })} />On signing</label>
        </div>
      )}
      {draft.type === 'fee_waiver' && (
        <Field label="Which late fee" className="md:col-span-2">
          <select value={draft.feeIndex ?? ''} onChange={e => { const f = fees.find(x => String(x.index) === e.target.value); set({ feeIndex: f ? f.index : null, feeAmount: f?.amount ?? 0 }); }} className={INPUT}>
            <option value="">{fees.length ? 'Pick a late fee' : `Unit ${unit} has no late fee to remove`}</option>
            {fees.map(f => <option key={f.index} value={f.index}>{money(f.amount)}{f.date ? ` · ${dayLabel(f.date.slice(0, 10))}` : ''}</option>)}
          </select>
        </Field>
      )}
      {draft.type === 'notice_practice' && (
        <label className="flex items-center gap-2 text-xs font-semibold text-ux2-muted md:col-span-2"><input type="checkbox" checked={draft.bring} onChange={e => set({ bring: e.target.checked })} />Bring to the next board meeting</label>
      )}
    </div>
  );
}
