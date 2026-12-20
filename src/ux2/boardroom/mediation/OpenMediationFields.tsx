import { useMemo, useState } from 'react';
import { isBackendEnabled } from '@/lib/supabase';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { useMediationStore } from '@/store/useMediationStore';
import { eligibleMediators, type OpenMatter } from '@/lib/mediation/mediators';
import { disputeTypeForSituation } from '@/lib/disputes/typeMap';
import type { CaseTrackerCase } from '@/types/issues';
import type { ReactNode } from 'react';
import { Button, INPUT, Inner, KV, Why } from '../../components';
import type { BoardRoomSnapshot } from '../metrics';
import { firstName } from '../disputes/defaults';
import { assigneeOf, type LeadMember, type TenantUserRow } from '../disputes/leads';
import { useLeadRoster } from '../disputes/useLeadRoster';
import { addIssue, issueListProblem, issueSuggestions, MAX_ISSUES } from './issueSuggestions';

const NO_UNIT = /^(common|n\/a)$/i;
const OUTSIDE = 'outside';

function Group({ label, children }: { label: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-ux2-muted"><span>{label}</span>{children}</div>;
}

/** The owner's account for a unit, on a live building. A resident's row wins over a board member's. */
export function accountFor(unit: string, users: TenantUserRow[]): TenantUserRow | undefined {
  const rows = users.filter(u => !!u.user_id && (u.unit ?? '').trim().toLowerCase() === unit.trim().toLowerCase() && (u.status ?? 'active') !== 'inactive');
  return rows.find(u => u.role === 'resident') ?? rows[0];
}

/**
 * The rest of the flag form when the matter is between two owners: who they
 * are, what they will each rank, who mediates. One button opens it, puts the
 * action on hold and leaves two invitations in the Outbox as drafts.
 */
export default function OpenMediationFields({ snap, c, onClose, onOpened }: { snap: BoardRoomSnapshot; c: CaseTrackerCase; onClose: () => void; onOpened: (disputeId: string) => void }) {
  const units = useFinancialStore(s => s.units);
  const users = useDisputesStore(s => s.roster);
  const disputes = useDisputesStore(s => s.disputes);
  const error = useMediationStore(s => s.error);
  const { roster, me } = useLeadRoster(snap.viewer);

  const known = !!c.unit && !NO_UNIT.test(c.unit);
  const [unitA, setUnitA] = useState(known ? c.unit : '');
  const [unitB, setUnitB] = useState('');
  const ownerOf = (n: string) => (known && n === c.unit && c.owner ? c.owner : units.find(u => u.number === n)?.owner || (n ? `Unit ${n}` : ''));

  const suggestions = useMemo(() => issueSuggestions(c), [c]);
  const [issues, setIssues] = useState<string[]>(suggestions.slice(0, MAX_ISSUES));
  const [extra, setExtra] = useState<string[]>([]);
  const [adding, setAdding] = useState('');
  const problem = issueListProblem(issues);
  const toggle = (label: string) => setIssues(list => (list.includes(label) ? list.filter(l => l !== label) : [...list, label]));
  const add = () => { const next = addIssue([...suggestions, ...extra], adding); if (next.length > suggestions.length + extra.length) { const label = next[next.length - 1]; setExtra(x => [...x, label]); setIssues(list => [...list, label]); } setAdding(''); };

  const accountA = isBackendEnabled ? accountFor(unitA, users) : undefined;
  const accountB = isBackendEnabled ? accountFor(unitB, users) : undefined;
  const noAccount = isBackendEnabled ? [unitA && !accountA ? unitA : '', unitB && !accountB ? unitB : ''].filter(Boolean) : [];

  const choice = useMemo(() => {
    const partyUnits = [unitA, unitB].filter(Boolean);
    const key = (u?: string | null) => (u ?? '').trim().toLowerCase();
    const matters: OpenMatter[] = [
      ...snap.cases.filter(x => x.status !== 'closed' && partyUnits.some(u => key(u) === key(x.unit))).map(x => ({ kind: 'case' as const, title: x.title, units: [x.unit], memberIds: [assigneeOf(x, roster)?.id].filter((v): v is string => !!v) })),
      ...disputes.filter(x => x.status === 'open' && !!x.unitNumber && !!x.leadUserId).map(x => ({ kind: 'dispute' as const, title: x.title, units: [x.unitNumber!], memberIds: [x.leadUserId!] })),
    ];
    const got = eligibleMediators(roster, { partyUnits, partyUserIds: [accountA?.id, accountB?.id].filter((v): v is string => !!v), openMatters: matters });
    // eligibleMediators hands back the same objects it was given, so they are still roster members.
    return got as unknown as { eligible: LeadMember[]; notOffered: { member: LeadMember; reason: string }[] };
  }, [unitA, unitB, snap.cases, disputes, roster, accountA?.id, accountB?.id]);

  const [picked, setPicked] = useState<string | null>(null);
  const outside = picked === OUTSIDE || choice.eligible.length === 0;
  const mediator = outside ? null : choice.eligible.find(m => m.id === picked) ?? choice.eligible[0];
  const [busy, setBusy] = useState(false);
  const nameA = ownerOf(unitA);
  const nameB = ownerOf(unitB);
  const ready = !!unitA && !!unitB && unitA !== unitB && !problem && !!mediator && noAccount.length === 0;

  const open = async () => {
    if (!ready || !mediator || busy) return;
    setBusy(true);
    const id = await useMediationStore.getState().openMediation({
      c, a: { unitNumber: unitA, name: nameA, tenantUserId: accountA?.id ?? null }, b: { unitNumber: unitB, name: nameB, tenantUserId: accountB?.id ?? null },
      issues, mediator, disputeType: disputeTypeForSituation(c.sitId), openedBy: me?.id ?? null, openerName: snap.viewer.name, today: snap.today,
    });
    setBusy(false);
    if (id) onOpened(id);
  };

  const UnitSelect = ({ label, value, onChange, not }: { label: string; value: string; onChange: (v: string) => void; not: string }) => (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)} className={INPUT}>
      <option value="">Pick the unit</option>
      {units.filter(u => u.number !== not).map(u => <option key={u.number} value={u.number}>Unit {u.number}{u.owner ? ` · ${u.owner}` : ''}</option>)}
    </select>
  );

  return (
    <>
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
        <Group label="Who are the two owners?">
          <div className="grid grid-cols-2 gap-2.5">
            <Inner className="flex flex-col gap-0.5 text-sm font-normal text-ux2-ink">
              {known ? <><b>{nameA}</b><span className="text-ux2-muted">Unit {unitA}, owner</span></> : (
                <><UnitSelect label="The first owner's unit" value={unitA} onChange={setUnitA} not={unitB} />{unitA && <span className="text-ux2-muted">{nameA}, owner</span>}</>
              )}
            </Inner>
            <Inner className="flex flex-col gap-0.5 text-sm font-normal text-ux2-ink">
              <UnitSelect label="The second owner's unit" value={unitB} onChange={setUnitB} not={unitA} />
              {unitB && <span className="text-ux2-muted">{nameB}, owner</span>}
            </Inner>
          </div>
          <Why className="font-normal">The board is not a party here, so this runs as a sealed mediation.</Why>
          {noAccount.map(u => <Why key={u} className="font-normal text-ux2-red-ink">Unit {u} has no owner account in the building yet. Both owners need one before a mediation can open.</Why>)}
        </Group>

        <Group label="What will each of them rank?">
          <div className="flex flex-wrap gap-2">
            {[...suggestions, ...extra].map(label => {
              const on = issues.includes(label);
              return <button key={label} type="button" aria-pressed={on ? 'true' : 'false'} onClick={() => toggle(label)} className={`min-h-[36px] rounded-full border px-3.5 py-1.5 text-left text-sm font-semibold ${on ? 'border-ux2-navy bg-ux2-navy text-white' : 'border-ux2-line-strong bg-white text-ux2-ink'}`}>{label}</button>;
            })}
          </div>
          <div className="flex gap-2">
            <input aria-label="Add an issue" value={adding} onChange={e => setAdding(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Add one" className={INPUT} />
            <Button size="sm" variant="ghost" disabled={!adding.trim()} onClick={add}>Add</Button>
          </div>
          <Why className="font-normal">Both rank the same list, alone. Each can add one of their own.</Why>
          {problem && <span data-issue-problem className="font-normal text-ux2-red-ink">{problem}</span>}
        </Group>

        <Group label="Who mediates?">
          <select aria-label="Mediator" value={outside ? OUTSIDE : mediator?.id ?? ''} onChange={e => setPicked(e.target.value)} className={INPUT}>
            {choice.eligible.map(m => <option key={m.id} value={m.id}>{me && m.id === me.id ? 'You' : m.name}{m.title ? `, ${m.title}` : ''}</option>)}
            <option value={OUTSIDE}>Someone from outside the building</option>
          </select>
          {choice.notOffered.map(n => <Why key={n.member.id} className="font-normal">{n.member.name}{n.member.title ? `, ${n.member.title}` : ''}: {n.reason.replace(/this dispute/g, 'this mediation')}</Why>)}
        </Group>

        <Group label="Set for you">
          <Inner data-set-for-you className="font-normal text-ux2-ink">
            <KV label="Submissions">Sealed from each other</KV>
            <KV label="Time to submit">5 days each, one reminder</KV>
            <KV label="Fines and hearings">On hold while open</KV>
            <KV label="Decision">Released to both at once</KV>
            <KV label="The rest of the board">Sees the stage only</KV>
          </Inner>
        </Group>
      </div>
      {error && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{error}</p>}
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
        {outside
          ? <Why>Outside mediators are not set up in the app yet. Ask them to run it, and record the outcome on the action.</Why>
          : <Button onClick={() => { void open(); }} disabled={!ready || busy}>{unitA && unitB ? `Open the mediation and invite ${firstName(nameA)} and ${firstName(nameB)}` : 'Open the mediation and invite both owners'}</Button>}
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
      </div>
    </>
  );
}
