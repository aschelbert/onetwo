import { useEffect, useMemo, useState } from 'react';
import { selectPlays } from '@/lib/disputes/selectPlay';
import { fillSlots, type SlotValues } from '@/lib/disputes/fillSlots';
import { SAFETY_MOMENT, TEMPERATURES, type CoachPlay, type Dispute, type Temperature } from '@/types/disputes';
import type { OwnPlayInput } from '@/store/useCoachStore';
import { Button } from '../../../components';
import { TEMPERATURE_LABEL } from '../defaults';
import { firstWithPlay, playContext, type TalkChannel } from './context';
import type { PickerMoment } from './moments';
import { HOSTILE_HINT, noteShown, PAUSE_FALLBACK, resultsFor, SAFETY_FALLBACK, TALK_GOAL, techniqueFor, type PlayResult, type ShownPlay } from './talk';
import AddPlayForm from './AddPlayForm';
import AfterTalkForm from './AfterTalkForm';
import MomentPicker from './MomentPicker';
import Pills from './Pills';
import PlayView from './PlayView';
import SafetyCard from './SafetyCard';

/** A play counts as shown once it has been on the screen this long. */
export const SHOWN_AFTER_MS = 3000;
type View = 'talk' | 'safety' | 'after' | 'saved';

/**
 * Talk mode: the dispute view swapped for one column a person can hold in one
 * hand. Nothing listens and nothing is recorded; the person taps what is
 * happening and reads a line.
 */
export default function TalkMode({ dispute, plays, values, ownerFirst, unit, channel, onTemperature, onBack, onSave, onSafetyEnd, onAddPlay, onHear }: {
  dispute: Pick<Dispute, 'disputeType' | 'step' | 'temperature'>;
  plays: CoachPlay[]; values: SlotValues; ownerFirst: string; unit: string; channel: TalkChannel;
  onTemperature: (t: Temperature) => void; onBack: () => void;
  onSave: (end: Temperature, note: string, results: PlayResult[]) => void;
  onSafetyEnd: () => void; onAddPlay: (input: OwnPlayInput) => void;
  /** Offered after saving at the hearing step: go and write down what they said. */
  onHear?: () => void;
}) {
  const [moment, setMoment] = useState<PickerMoment>(() => firstWithPlay(plays, dispute, channel));
  const [index, setIndex] = useState(0);
  const [pausing, setPausing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [view, setView] = useState<View>('talk');
  const [shown, setShown] = useState<ShownPlay[]>([]);
  const fit = useMemo(() => selectPlays(plays, playContext(dispute, moment, channel, dispute.temperature)), [plays, dispute, moment, channel]);
  const pauses = useMemo(() => fit.filter(p => p.technique === 'pause').slice(0, 1), [fit]);
  const list = pausing ? pauses : fit;
  const play = list.length ? list[index % list.length] : undefined;
  const note = (p: CoachPlay) => setShown(s => noteShown(s, { playId: p.id, moment: p.moment, tempBefore: dispute.temperature, say: fillSlots(p.say, values) }));
  // On the screen for three seconds counts as shown.
  useEffect(() => {
    if (!play || view !== 'talk' || adding) return;
    const t = setTimeout(() => note(play), SHOWN_AFTER_MS);
    return () => clearTimeout(t);
  }, [play?.id, view, adding]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (m: PickerMoment) => { setMoment(m); setIndex(0); setPausing(false); setAdding(false); };
  const safetyButton = (
    <button type="button" onClick={() => setView('safety')} className="min-h-[44px] self-start rounded-full border border-ux2-red bg-white px-3.5 text-[13px] font-semibold text-ux2-red-ink">Someone is being threatened</button>
  );
  const harm = selectPlays(plays, playContext(dispute, SAFETY_MOMENT, channel, 'hostile'))[0];

  return (
    <section aria-label={`Talk with ${ownerFirst}`} data-talk-mode className="mx-auto flex w-full max-w-[720px] flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h1 className="m-0 font-display text-xl font-semibold text-ux2-ink">Talk with {ownerFirst}{unit ? `, Unit ${unit}` : ''}</h1>
        {view !== 'saved' && <button type="button" onClick={onBack} className="min-h-[44px] text-sm font-semibold text-ux2-teal underline">Back to the dispute</button>}
      </header>
      {view === 'saved' && (
        <div role="status" className="flex flex-col gap-2">
          <p className="m-0 text-sm text-ux2-ink">Saved. The talk is on the dispute's record, for the board only.</p>
          <div className="flex flex-wrap items-center gap-3">
            {onHear && <button type="button" onClick={onHear} className="min-h-[44px] text-sm font-semibold text-ux2-teal underline">Write down what they said</button>}
            <Button variant="ghost" onClick={onBack}>Back to the dispute</Button>
          </div>
        </div>
      )}
      {view === 'after' && (
        <AfterTalkForm
          current={dispute.temperature} shown={shown} onDiscard={onBack}
          onSave={(end, text, checks) => { onSave(end, text, resultsFor(shown, end, checks)); if (onHear) setView('saved'); else onBack(); }}
        />
      )}
      {view === 'safety' && (
        <SafetyCard text={harm?.thenDo ? fillSlots(harm.thenDo, values) : SAFETY_FALLBACK} onEnd={onSafetyEnd} onBack={() => setView('talk')} />
      )}
      {view === 'talk' && (
        <>
          {TALK_GOAL[dispute.step] && <p className="m-0 text-sm text-ux2-muted">{TALK_GOAL[dispute.step]}</p>}
          <MomentPicker step={dispute.step} channel={channel} value={moment} onChange={pick} />
          {adding
            ? <AddPlayForm moment={moment} onCancel={() => setAdding(false)} onSave={v => { onAddPlay({ ...v, moment, disputeType: dispute.disputeType, channel, technique: techniqueFor(v.say) }); setAdding(false); setIndex(0); }} />
            : (
              <PlayView
                plays={list} index={index} onIndex={setIndex} values={values} large fallbackLine={pausing ? PAUSE_FALLBACK : undefined}
                onSaid={play ? () => note(play) : undefined} said={!!play && shown.some(x => x.playId === play.id)} onAdd={pausing ? undefined : () => setAdding(true)}
              />
            )}
          {pausing && <button type="button" onClick={() => { setPausing(false); setIndex(0); }} className="min-h-[44px] self-start text-sm font-semibold text-ux2-teal underline">Back to the plays</button>}
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ux2-ink">How hot is it now?</span>
            <Pills label="How hot is it now?" options={TEMPERATURES.map(t => ({ id: t, label: TEMPERATURE_LABEL[t] }))} value={dispute.temperature} onChange={t => { if (t !== dispute.temperature) onTemperature(t); }} />
            {dispute.temperature === 'hostile' && <p role="status" className="m-0 text-sm text-ux2-ink">{HOSTILE_HINT}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => { setPausing(true); setIndex(0); setAdding(false); }}>Call a pause</Button>
            <Button onClick={() => setView('after')}>End and log it</Button>
          </div>
          {safetyButton}
        </>
      )}
    </section>
  );
}
