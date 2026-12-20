import { useMemo, useState } from 'react';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useDisputesStore } from '@/store/useDisputesStore';
import { disputeTypeForSituation } from '@/lib/disputes/typeMap';
import { TEMPERATURES, type Temperature } from '@/types/disputes';
import type { CaseTrackerCase } from '@/types/issues';
import type { ReactNode } from 'react';
import { Button, Card, INPUT, Inner, KV, PillTabs, Why } from '../../components';
import { dayLabel } from '../../home/calendar';
import type { BoardRoomSnapshot } from '../metrics';
import { actorNote, defaultTitle, disputedWhat, ORIGINS, originGuess, TEMPERATURE_HELP, TEMPERATURE_LABEL, type FlagOrigin } from './defaults';
import { leadChoice, theTitle } from './leads';
import { useLeadRoster } from './useLeadRoster';
import { useTenantContext } from '@/components/TenantProvider';
import OpenMediationFields from '../mediation/OpenMediationFields';

const NO_UNIT = /^(common|n\/a)$/i;

/**
 * Looks like `Field`, but is not a <label>: a label around a row of buttons
 * presses the first one whenever its text is tapped.
 */
function Group({ label, children }: { label: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className="flex min-w-0 flex-col gap-1 text-xs font-semibold text-ux2-muted"><span>{label}</span>{children}</div>;
}

/**
 * Flag a dispute, inline on the action. Four questions, then one button that
 * opens the dispute, puts the action on hold and stops late fees on the
 * disputed charge. Nothing is sent to the owner from here.
 */
export default function FlagDisputeForm({ snap, c, origin: preset, onClose, onOpened }: {
  snap: BoardRoomSnapshot; c: CaseTrackerCase; origin?: FlagOrigin | null; onClose: () => void; onOpened: (disputeId: string) => void;
}) {
  const units = useFinancialStore(s => s.units);
  const invoices = useFinancialStore(s => s.unitInvoices);
  const lateFeeEnabled = useFinancialStore(s => s.lateFeeEnabled);
  const saveError = useDisputesStore(s => s.saveError);
  const { roster, me } = useLeadRoster(snap.viewer);
  // The board list arrives a moment after the page. An empty list is not "nobody is neutral" until it has.
  const boardReady = useDisputesStore(s => s.rosterReady);
  // Between two owners the board is not a party, so it runs as a sealed mediation instead. Only where that is turned on.
  const mediationOn = useTenantContext().features?.mediation === true;
  const [between, setBetween] = useState<'board' | 'owners'>(disputeTypeForSituation(c.sitId) === 'neighbor_conflicts' ? 'owners' : 'board');
  const twoOwners = mediationOn && between === 'owners';

  const guess = useMemo(() => originGuess(c), [c]);
  const [origin, setOrigin] = useState<FlagOrigin | ''>(preset ?? guess?.origin ?? '');
  const [temperature, setTemperature] = useState<Temperature>('tense');
  const known = !!c.unit && !NO_UNIT.test(c.unit) && !!c.owner;
  const [pickedUnit, setPickedUnit] = useState('');
  const unit = known ? c.unit : pickedUnit;
  const ownerName = known ? c.owner : units.find(u => u.number === pickedUnit)?.owner || (pickedUnit ? `Unit ${pickedUnit}` : '');

  const choice = useMemo(() => leadChoice(c, unit, roster), [c, unit, roster]);
  const [changing, setChanging] = useState(false);
  const [leadId, setLeadId] = useState<string | null>(null);
  const lead = choice.eligible.find(m => m.id === leadId) ?? choice.eligible[0] ?? null;
  const iLead = !!lead && !!me && lead.id === me.id;

  const feeRow = lateFeeEnabled && (c.linkedInvoiceIds ?? []).length > 0;
  const involvement = actorNote(c, snap.viewer);
  const [noting, setNoting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const label = !boardReady ? 'Loading the board' : !lead ? 'Open dispute and look for an outside mediator' : iLead ? 'Open dispute' : `Open dispute and hand it to ${theTitle(lead)}`;
  const open = async () => {
    if (!unit || busy || !boardReady) return;
    setBusy(true);
    const what = disputedWhat(c, invoices);
    const d = await useDisputesStore.getState().flagDispute({
      c, title: defaultTitle(c, invoices, unit), what, unitNumber: unit, ownerName,
      origin: origin || 'other', originRef: guess && origin === guess.origin ? guess.commId : null,
      disputeType: disputeTypeForSituation(c.sitId), temperature, lead, openedBy: me?.id ?? null, openerName: snap.viewer.name, lateFeesApply: feeRow,
    });
    setBusy(false);
    if (d) onOpened(d.id);
  };
  const saveNote = () => {
    if (!note.trim()) return;
    useIssuesStore.getState().addComm(c.id, { type: 'note', subject: note.trim(), date: snap.today, method: 'note', recipient: 'Board record', sentBy: snap.viewer.name, notes: '', status: 'logged' });
    onClose();
  };

  return (
    <Card tone="white" aria-label="Flag a dispute" className="border-ux2-navy gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-semibold">Flag a dispute</h2>
        <span className="text-[13px] text-ux2-muted">Opens inside this action. The action stays open.</span>
      </div>
      {mediationOn && (
        <Group label="Who is this between?">
          <PillTabs size="filter" surface="white" aria-label="Who is this between?" value={between} onChange={setBetween} tabs={[{ id: 'board', label: 'An owner and the board' }, { id: 'owners', label: 'Two owners' }]} />
        </Group>
      )}
      {twoOwners ? <OpenMediationFields snap={snap} c={c} onClose={onClose} onOpened={onOpened} /> : <>
      <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
        <Group label="Where did it start?">
          <PillTabs size="filter" surface="white" aria-label="Where did it start?" value={origin} onChange={setOrigin} tabs={ORIGINS} />
          {guess && origin === guess.origin && <span className="font-normal">Guessed from the {guess.origin} you logged{guess.date ? `, ${dayLabel(guess.date)}` : ''}.</span>}
        </Group>
        <Group label="How hot is it right now?">
          <PillTabs size="filter" surface="white" aria-label="How hot is it right now?" value={temperature} onChange={setTemperature} tabs={TEMPERATURES.map(t => ({ id: t, label: TEMPERATURE_LABEL[t] }))} />
          <span className="font-normal">{TEMPERATURE_HELP[temperature]}</span>
        </Group>
        <Group label="Who is on each side?">
          <div className="grid grid-cols-2 gap-2.5">
            <Inner className="flex flex-col gap-0.5 text-sm font-normal text-ux2-ink">
              {known ? <><b>{c.owner}</b><span className="text-ux2-muted">Unit {c.unit}, owner</span></> : (
                <>
                  <select aria-label="Which unit?" value={pickedUnit} onChange={e => setPickedUnit(e.target.value)} className={INPUT}>
                    <option value="">Pick the unit</option>
                    {units.map(u => <option key={u.number} value={u.number}>Unit {u.number}{u.owner ? ` · ${u.owner}` : ''}</option>)}
                  </select>
                  {pickedUnit && <span className="text-ux2-muted">{ownerName}, owner</span>}
                </>
              )}
            </Inner>
            <Inner className="flex flex-col gap-0.5 text-sm font-normal text-ux2-ink">
              <b>The board</b>
              {involvement && <span className="text-ux2-muted">{involvement}</span>}
            </Inner>
          </div>
        </Group>
        <Group label="Set for you">
          <Inner data-set-for-you className="font-normal text-ux2-ink">
            {changing && choice.eligible.length > 0 ? (
              <KV label="Neutral lead">
                <select aria-label="Neutral lead" value={lead?.id ?? ''} onChange={e => setLeadId(e.target.value)} className={INPUT}>
                  {choice.eligible.map(m => <option key={m.id} value={m.id}>{m.name}{m.title ? `, ${m.title}` : ''}</option>)}
                </select>
              </KV>
            ) : (
              <KV label="Neutral lead"><span data-lead>{!boardReady ? 'Loading the board' : !lead ? 'Nobody on the board is neutral' : iLead ? 'You' : lead.title || lead.name}</span></KV>
            )}
            {feeRow && <KV label={`Late fees on ${unit ? `Unit ${unit}` : 'the unit'}`}>Paused while open</KV>}
            <KV label="This action">On hold, not overdue</KV>
          </Inner>
          {choice.eligible.length > 0 && !changing && <button type="button" onClick={() => setChanging(true)} className="self-start text-xs font-semibold text-ux2-teal hover:underline">Change the lead</button>}
          {changing && choice.notOffered.map(n => <Why key={n.member.id} className="font-normal">{n.member.name}{n.member.title ? `, ${n.member.title}` : ''}: {n.reason}</Why>)}
        </Group>
      </div>
      {saveError && <p role="alert" className="m-0 text-sm text-ux2-red-ink">{saveError}</p>}
      {noting ? (
        <form aria-label="Make a note instead" onSubmit={e => { e.preventDefault(); saveNote(); }} className="flex flex-col gap-2 md:flex-row md:items-center">
          <input aria-label="Note for the action" value={note} onChange={e => setNote(e.target.value)} placeholder="What happened, for the board's record" className={`${INPUT} md:flex-1`} />
          <Button type="submit" size="sm" disabled={!note.trim()}>Save the note</Button>
          <Button size="sm" variant="ghost" onClick={() => setNoting(false)}>Back</Button>
        </form>
      ) : (
        <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center">
          <Button onClick={() => { void open(); }} disabled={!unit || busy || !boardReady}>{label}</Button>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <button type="button" onClick={() => setNoting(true)} className="text-sm font-semibold text-ux2-teal hover:underline md:ml-auto">Just make a note instead</button>
        </div>
      )}
      </>}
    </Card>
  );
}
