import { useState } from 'react';
import type { AgreedDraft } from '@/store/useDisputesStore';
import type { DisputeParty, DisputeTerm } from '@/types/disputes';
import { Button, Chip, Inner, SectionLabel } from '../../components';
import { firstName } from './defaults';
import type { LeadMember } from './leads';
import TermEditor, { type FeeOption, type InvoiceOption } from './parts/TermEditor';
import { draftSentence, fromAgreed, newDraft, reviewBlock, toAgreed, type TermDraft } from './trade';

/**
 * Inline at the top of the terms card: what the owner said matters, what is
 * held, and each "Room to move" line turned into a promise with an owner and
 * a date.
 */
export default function TradeForm({ owner, terms, roster, unit, fees, invoices, defaultInvoiceId, onSave, onClose }: {
  owner: DisputeParty | undefined; terms: DisputeTerm[]; roster: Pick<LeadMember, 'id' | 'name' | 'title'>[]; unit: string;
  fees: FeeOption[]; invoices: InvoiceOption[]; defaultInvoiceId?: string;
  /** `review` moves on to the agreement; without it the terms are saved and the form closes. */
  onSave: (drafts: AgreedDraft[], review: boolean) => void; onClose: () => void;
}) {
  const first = firstName(owner?.displayName);
  const fixed = terms.filter(t => t.kind === 'fixed');
  const flexible = terms.filter(t => t.kind === 'flexible');
  const [drafts, setDrafts] = useState<Record<string, TermDraft>>(() => Object.fromEntries(terms.map(fromAgreed).filter((d): d is TermDraft => !!d && flexible.some(f => f.id === d.from)).map(d => [d.from, d])));
  const [open, setOpen] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const used = flexible.filter(t => drafts[t.id]).map(t => drafts[t.id]);
  const block = reviewBlock(used, unit);
  const heard = (owner?.summaryText ?? '').split('\n').filter(Boolean);
  const inv = invoices.find(i => i.id === defaultInvoiceId);

  const use = (t: DisputeTerm) => { setDrafts(d => ({ ...d, [t.id]: d[t.id] ?? newDraft(t, { total: inv?.balance, invoiceId: inv?.id }) })); setOpen(t.id); };
  const drop = (id: string) => { setDrafts(d => { const next = { ...d }; delete next[id]; return next; }); setOpen(o => (o === id ? null : o)); };
  const save = (review: boolean) => {
    if (review && block) { setTried(true); return; }
    onSave(used.filter(d => draftSentence(d, unit)).map(d => toAgreed(d, unit, roster)), review);
  };

  return (
    <Inner aria-label="Build the agreement" role="group" className="flex flex-col gap-4 !bg-white">
      <div className="flex flex-col gap-2">
        <SectionLabel>What {first} said matters</SectionLabel>
        {heard.length ? <ul className="m-0 list-disc pl-5 text-sm text-ux2-ink">{heard.map(l => <li key={l}>{l}</li>)}</ul> : <p className="m-0 text-sm text-ux2-muted">Nothing confirmed yet.</p>}
      </div>
      <div className="flex flex-col gap-2">
        <SectionLabel>Held, not traded</SectionLabel>
        {fixed.length === 0 && <p className="m-0 text-sm text-ux2-muted">Nothing is held.</p>}
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {fixed.map(t => <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-ux2-ink"><span className="min-w-0">{t.body}</span><Chip tone="navy">Held</Chip></li>)}
        </ul>
      </div>
      <div className="flex flex-col gap-2">
        <SectionLabel>Traded</SectionLabel>
        {flexible.length === 0 && <p className="m-0 text-sm text-ux2-muted">Add a line under Room to move first.</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {flexible.map(t => {
            const d = drafts[t.id];
            return (
              <li key={t.id} data-trade={t.id} className="flex flex-col gap-2 rounded-[14px] border border-ux2-line px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ux2-ink">
                  <span className="min-w-0">{d ? draftSentence(d, unit) || t.body : t.body}</span>
                  {!d ? <Button size="sm" variant="ghost" onClick={() => use(t)}>Use this</Button> : (
                    <span className="flex items-center gap-3">
                      <Chip tone="sage">In the agreement</Chip>
                      {open !== t.id && <button type="button" onClick={() => setOpen(t.id)} className="text-xs font-semibold text-ux2-teal hover:underline">Edit</button>}
                      <button type="button" onClick={() => drop(t.id)} className="text-xs font-semibold text-ux2-teal hover:underline">Leave it out</button>
                    </span>
                  )}
                </div>
                {d && open === t.id && (
                  <>
                    <TermEditor draft={d} onChange={next => setDrafts(all => ({ ...all, [t.id]: next }))} ownerFirst={first} unit={unit} roster={roster} fees={fees} invoices={invoices} />
                    <div><Button size="sm" variant="ghost" onClick={() => setOpen(null)}>Done with this one</Button></div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => save(true)} aria-disabled={!!block}>Review the agreement</Button>
        <Button variant="ghost" onClick={() => (used.length ? save(false) : onClose())}>Save and close</Button>
        {block && (tried || used.length > 0) && <span role="status" className="text-sm text-ux2-red-ink">{block}</span>}
      </div>
    </Inner>
  );
}
