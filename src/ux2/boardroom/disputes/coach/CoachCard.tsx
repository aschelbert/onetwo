import { useMemo, useState } from 'react';
import { selectPlays } from '@/lib/disputes/selectPlay';
import type { SlotValues } from '@/lib/disputes/fillSlots';
import { SAFETY_MOMENT, type CoachPlay, type Dispute } from '@/types/disputes';
import { Card, SectionLabel } from '../../../components';
import { fillSlots } from '@/lib/disputes/fillSlots';
import { channelOf, firstWithPlay, playContext, type TalkChannel } from './context';
import type { PickerMoment } from './moments';
import { SAFETY_FALLBACK, techniqueFor } from './talk';
import type { OwnPlayInput } from '@/store/useCoachStore';
import AddPlayForm from './AddPlayForm';
import MomentPicker from './MomentPicker';
import PlayView from './PlayView';
import SafetyCard from './SafetyCard';
import StartTalk from './StartTalk';

/**
 * The coach on the dispute view: a line to try for what is happening now,
 * looked up in the play library. Only the board member looking at it sees it.
 */
export default function CoachCard({ dispute, plays, values, ownerFirst, canTalk, onStartTalk, onSafetyEnd, onAddPlay, className }: {
  dispute: Pick<Dispute, 'disputeType' | 'step' | 'origin' | 'temperature'>;
  /** The active plays this person may see. Empty means the coach is not on for the building. */
  plays: CoachPlay[]; values: SlotValues; ownerFirst: string;
  canTalk: boolean; onStartTalk: (c: TalkChannel) => void; onSafetyEnd: () => void; onAddPlay: (input: OwnPlayInput) => void; className?: string;
}) {
  const channel = channelOf(dispute.origin);
  const [moment, setMoment] = useState<PickerMoment>(() => firstWithPlay(plays, dispute, channel));
  const [index, setIndex] = useState(0);
  const [adding, setAdding] = useState(false);
  const [safety, setSafety] = useState(false);
  const fit = useMemo(() => selectPlays(plays, playContext(dispute, moment, channel, dispute.temperature)), [plays, dispute, moment, channel]);
  const pick = (m: PickerMoment) => { setMoment(m); setIndex(0); setAdding(false); };

  if (plays.length === 0) {
    return (
      <Card tone="teal" aria-label="Coach" className={className}>
        <SectionLabel className="text-white/75">Coach · only you see this</SectionLabel>
        <p className="m-0 text-sm">The coach is not turned on for this building yet.</p>
      </Card>
    );
  }
  if (safety) {
    const harm = selectPlays(plays, playContext(dispute, SAFETY_MOMENT, channel, 'hostile'))[0];
    return <div className={className}><SafetyCard text={harm?.thenDo ? fillSlots(harm.thenDo, values) : SAFETY_FALLBACK} onEnd={() => { setSafety(false); onSafetyEnd(); }} onBack={() => setSafety(false)} /></div>;
  }
  return (
    <Card tone="teal" aria-label="Coach" className={className}>
      <SectionLabel className="text-white/75">Coach · only you see this</SectionLabel>
      <h2 className="m-0 font-display text-xl font-semibold text-white">What to say next to {ownerFirst}</h2>
      <MomentPicker step={dispute.step} channel={channel} value={moment} onChange={pick} onTeal />
      {adding
        ? <AddPlayForm moment={moment} onCancel={() => setAdding(false)} onSave={v => { onAddPlay({ ...v, moment, disputeType: dispute.disputeType, channel: 'any', technique: techniqueFor(v.say) }); setAdding(false); setIndex(0); }} />
        : <PlayView plays={fit} index={index} onIndex={setIndex} values={values} onTeal onAdd={() => setAdding(true)} />}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {canTalk && <StartTalk initial={channel} onStart={onStartTalk} onDark />}
        <button type="button" onClick={() => setSafety(true)} className="min-h-[44px] rounded-full bg-white px-3.5 text-[13px] font-semibold text-ux2-red-ink">Someone is being threatened</button>
      </div>
    </Card>
  );
}
