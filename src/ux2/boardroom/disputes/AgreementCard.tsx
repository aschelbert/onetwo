import { useMemo, useState } from 'react';
import type { SignResult } from '@/store/useDisputesStore';
import type { AgreementLine, DisputeAgreement, DisputeParty, DisputeSignature, DisputeTerm } from '@/types/disputes';
import { Button, Card, Field, INPUT, SectionLabel, Why } from '../../components';
import { buildBody, hashBody, signatureState } from './agreement';
import { firstName } from './defaults';
import { followThroughPlan } from './followThrough';
import type { LeadMember } from './leads';
import AgreementLines from './parts/AgreementLines';
import SignatureRow from './parts/SignatureRow';
import SignForm from './SignForm';

/** Who signs for the board by default: the members who own a line, then the president, then whoever is left. */
export function defaultSigners(terms: Pick<DisputeTerm, 'kind' | 'ownerUserId'>[], roster: Pick<LeadMember, 'id' | 'roleKey'>[]): string[] {
  const owners = terms.filter(t => t.kind === 'agreed' && t.ownerUserId).map(t => t.ownerUserId as string);
  const president = roster.filter(m => m.roleKey === 'president').map(m => m.id);
  const known = new Set(roster.map(m => m.id));
  return [...new Set([...owners, ...president, ...roster.map(m => m.id)])].filter(id => known.has(id)).slice(0, 2);
}

/**
 * The agreement: plain words, one promise per line, and who has signed. Before
 * it is sent the lead picks the two board signers; after, each signature shows
 * as it lands, and changing the terms cancels the ones so far.
 */
export default function AgreementCard({ owner, unit, terms, agreement, signatures, roster, me, drives, ownerCanSign, signing, onSigning, onSend, onBack, onVoid, onSign, onPaper, className }: {
  owner: DisputeParty | undefined; unit: string; terms: DisputeTerm[];
  /** The agreement that is out for signatures or signed; none while it is still a draft. */
  agreement?: DisputeAgreement; signatures: DisputeSignature[]; roster: LeadMember[]; me?: LeadMember;
  drives: boolean; ownerCanSign: boolean; signing: boolean; onSigning: (open: boolean) => void;
  onSend: (body: AgreementLine[], hash: string, signerIds: string[]) => void; onBack: () => void; onVoid: () => void;
  onSign: (typedName: string, hash: string) => Promise<SignResult>; onPaper: (typedName: string, file: File | null) => void; className?: string;
}) {
  const first = firstName(owner?.displayName);
  const draft = useMemo(() => buildBody(terms, owner), [terms, owner]);
  const body = agreement?.body ?? draft;
  const [picked, setPicked] = useState<string[]>(() => defaultSigners(terms, roster));
  const signers = agreement ? agreement.boardSigners : picked;
  const state = agreement ? signatureState(agreement, signatures) : { owner: undefined, board: [], complete: false };
  const [changing, setChanging] = useState(false);
  const [paper, setPaper] = useState(false);
  const [paperName, setPaperName] = useState('');
  const [paperFile, setPaperFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const out = agreement?.status === 'sent';
  const mine = !!me && signers.includes(me.id) && !state.board.some(s => s.tenantUserId === me.id);
  const name = (id: string) => { const m = roster.find(x => x.id === id); return m ? `${m.name}${m.title ? `, ${m.title}` : ''}` : 'Board member'; };
  const send = async () => { if (body.length && signers.length) onSend(body, await hashBody(body), signers); };
  const sign = async (typed: string) => {
    if (!agreement) return;
    const r = await onSign(typed, agreement.bodyHash);
    if (r.ok) { setError(null); onSigning(false); } else setError(r.error === 'changed' ? 'The terms changed while this was open. Read it again before you sign.' : 'That could not be saved. Try again.');
  };

  return (
    <Card tone="white" aria-label="The agreement" className={className}>
      <SectionLabel>The agreement{agreement && agreement.version > 1 ? ` · version ${agreement.version}` : ''}</SectionLabel>
      <Why>Plain words, one promise per line.</Why>
      <AgreementLines body={body} />

      <SectionLabel>Signatures</SectionLabel>
      <div>
        <SignatureRow label={`${first}, Unit ${unit}`} signature={state.owner}>
          {out && drives && !state.owner && !ownerCanSign && !paper && <button type="button" onClick={() => setPaper(true)} className="self-start text-xs font-semibold text-ux2-teal hover:underline">Record a signed paper copy</button>}
          {out && paper && !state.owner && (
            <form aria-label="Record a signed paper copy" onSubmit={e => { e.preventDefault(); if (paperName.trim()) { onPaper(paperName, paperFile); setPaper(false); } }} className="flex flex-wrap items-end gap-2">
              <Field label="The signed copy" className="min-w-[200px] flex-1"><input type="file" accept="application/pdf,image/*" onChange={e => setPaperFile(e.target.files?.[0] ?? null)} className="text-sm font-normal text-ux2-ink" /></Field>
              <Field label="Name as signed" className="min-w-[200px] flex-1"><input value={paperName} onChange={e => setPaperName(e.target.value)} className={INPUT} /></Field>
              <Button type="submit" size="sm" disabled={!paperName.trim()}>Record it</Button>
              <Button size="sm" variant="ghost" onClick={() => setPaper(false)}>Cancel</Button>
            </form>
          )}
        </SignatureRow>
        {[0, 1].slice(0, Math.max(signers.length, agreement ? 0 : Math.min(2, roster.length))).map(i => (
          <SignatureRow key={i} label={agreement ? name(signers[i]) : (
            <select aria-label={`Board signer ${i + 1}`} value={signers[i] ?? ''} onChange={e => setPicked(list => { const next = [...list]; next[i] = e.target.value; return next.filter((id, j) => !!id && next.indexOf(id) === j); })} className={`${INPUT} max-w-[320px]`}>
              {roster.filter(m => m.id === signers[i] || !signers.includes(m.id)).map(m => <option key={m.id} value={m.id}>{m.name}{m.title ? `, ${m.title}` : ''}</option>)}
            </select>
          )} signature={state.board.find(s => s.tenantUserId === signers[i])} />
        ))}
      </div>

      {out && mine && signing && <SignForm body={body} as={me?.title || 'a board member'} error={error} onSign={typed => { void sign(typed); }} onCancel={() => { onSigning(false); setError(null); }} />}
      {out && mine && !signing && <div><Button size="sm" onClick={() => onSigning(true)}>Read and sign</Button></div>}

      {agreement?.status !== 'signed' && (
        <>
          <SectionLabel>When everyone has signed</SectionLabel>
          <ul className="m-0 list-disc pl-5 text-sm text-ux2-ink">{followThroughPlan(terms).map(l => <li key={l}>{l}</li>)}</ul>
        </>
      )}

      {!agreement && drives && (
        <div className="flex flex-wrap items-center gap-2">
          <Button disabled={!body.length || !signers.length} onClick={() => { void send(); }}>Send to {first} and {signers.length} board member{signers.length === 1 ? '' : 's'} to sign</Button>
          <Button variant="ghost" onClick={onBack}>Back to terms</Button>
        </div>
      )}
      {out && drives && (changing ? (
        <div role="group" aria-label="Change the terms" className="flex flex-wrap items-center gap-2 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3 text-sm text-ux2-ink">
          <span className="min-w-0 flex-1">Changing the terms cancels the signatures so far.</span>
          <Button size="sm" variant="danger" onClick={() => { setChanging(false); onVoid(); }}>Change the terms</Button>
          <Button size="sm" variant="ghost" onClick={() => setChanging(false)}>Keep it</Button>
        </div>
      ) : <button type="button" onClick={() => setChanging(true)} className="self-start text-xs font-semibold text-ux2-teal hover:underline">Change the terms</button>)}
    </Card>
  );
}
