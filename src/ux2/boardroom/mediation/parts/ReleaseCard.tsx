import { useState } from 'react';
import { useMediationStore } from '@/store/useMediationStore';
import { releaseBlockers } from '@/lib/mediation/draftDecision';
import type { Decision, DecisionLine, MediationParty, Submission } from '@/types/mediation';
import { Button, Card, SectionLabel, Why } from '../../../components';
import { partyFirstName } from '../stage';

/** Why the draft cannot go out yet. The reason is required here; the database asks only that it holds no open prompt. */
export function cannotRelease(decision: Decision, lines: Pick<DecisionLine, 'body'>[]): string | null {
  const blockers = releaseBlockers(decision, lines);
  if (blockers.length > 0) return blockers[0];
  if (!decision.reasonNote.trim()) return 'Write your reason first.';
  return null;
}

/** What crosses over when the decision is released, and the one button that releases it to both. */
export default function ReleaseCard({ decision, lines, parties, submissions, names, onRelease, className }: {
  decision: Decision; lines: DecisionLine[]; parties: MediationParty[]; submissions: Submission[]; names: string; onRelease: () => void; className?: string;
}) {
  const update = useMediationStore(s => s.updateDecision);
  const [confirming, setConfirming] = useState(false);
  const blocked = cannotRelease(decision, lines);
  const kept = parties.filter(p => submissions.find(s => s.partyId === p.id)?.keepWordsPrivate);
  const Row = ({ label, checked, disabled, onChange, children }: { label: string; checked: boolean; disabled?: boolean; onChange?: (v: boolean) => void; children?: React.ReactNode }) => (
    <div className="flex flex-col gap-1">
      <label className="flex items-start gap-2 text-sm text-ux2-ink">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange?.(e.target.checked)} className="mt-1" />
        <span>{label}</span>
      </label>
      {children}
    </div>
  );
  return (
    <Card tone="white" aria-label="What gets shared when you release" className={className}>
      <SectionLabel>What gets shared when you release</SectionLabel>
      <Row label="The decision, to both at the same time." checked disabled />
      <Row label="What they already agree on." checked={decision.shareCommonGround} onChange={v => { void update(decision.id, { shareCommonGround: v }); }} />
      <Row label="Each side's rankings." checked={decision.shareRankings} onChange={v => { void update(decision.id, { shareRankings: v }); }} />
      <Row label="Each side's own words." checked={decision.shareWords} onChange={v => { void update(decision.id, { shareWords: v }); }}>
        {kept.map(p => <Why key={p.id} className="pl-6">{partyFirstName(p)} asked to keep theirs private. Theirs will not be shared even if this is on.</Why>)}
      </Row>
      {confirming ? (
        <div role="group" aria-label="Release the decision" className="flex flex-col gap-2 rounded-[14px] border border-ux2-navy bg-white px-3.5 py-3 text-sm text-ux2-ink">
          <span>Both will see it at the same moment. You can still revise a line if one of them asks.</span>
          <div className="flex flex-col gap-2 md:flex-row">
            <Button size="sm" disabled={!!blocked} onClick={() => { setConfirming(false); onRelease(); }}>Yes, release it to {names}</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>Not yet</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <Button disabled={!!blocked} onClick={() => setConfirming(true)}>Release the decision to {names}</Button>
          {blocked && <span data-release-blocked className="text-xs text-ux2-muted">{blocked}</span>}
        </div>
      )}
      <Why>After release, each answers you, not each other: accept, or ask you to reconsider one line with a reason.</Why>
    </Card>
  );
}
