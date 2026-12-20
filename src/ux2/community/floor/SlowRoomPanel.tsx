/**
 * Slow the room down. When an agenda item turns hot, this takes its place on
 * the screen of whoever is running the meeting: the question restated, a line
 * to say, a speaking queue with a timer, and ways to cool it: a recess, a
 * straw poll, or carrying on to the vote. Nothing here is announced to the
 * room, and nothing about the argument is kept.
 */
import { useEffect, useState } from 'react';
import { Button, Card, Inner, PillTabs, SectionLabel, Why } from '../../components';
import type { AgendaItem } from '../meetingRecord';
import type { MeetingCtx } from '../meeting/useMeeting';
import { chairLines, quietWordLine, safetyGuidance } from './chairLine';
import { clockLeft, spokenLeft, useCoachPlays, useNow } from './hooks';
import { canGoToVote, currentSpeaker, nextSpeaker, secondsLeft } from './queue';
import { CONCERN_CHIPS, flagWords, restate } from './restate';
import ParkForm from './ParkForm';
import RecessView, { type ResumeChoice } from './RecessView';
import RoomScreen from './RoomScreen';
import SpeakingQueue from './SpeakingQueue';
import StrawPollForm from './StrawPollForm';
import type { Concern, ItemFloor } from './types';

const TEXT_BUTTON = 'min-h-[44px] text-left text-[13px] font-semibold text-ux2-teal hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-55';
const ACTION = '!h-auto min-h-[56px] flex-col !items-start !justify-center !gap-0.5 !rounded-[14px] !px-3.5 py-2.5 text-left';
const RECESS_LENGTHS = ['5', '10', '15'].map(m => ({ id: m, label: `${m} minutes` }));

type Mode = 'main' | 'recess' | 'straw' | 'stop' | 'safety' | 'park';

export default function SlowRoomPanel({ ctx, item, itemNumber, floor }: { ctx: MeetingCtx; item: AgendaItem; itemNumber: number; floor: ItemFloor }) {
  const plays = useCoachPlays();
  const [mode, setMode] = useState<Mode>('main');
  const [recessLength, setRecessLength] = useState('5');
  const [lineAt, setLineAt] = useState(0);
  const [room, setRoom] = useState(false);
  const [text, setText] = useState(floor.question);
  useEffect(() => setText(floor.question), [floor.question]);

  const patch = (p: Partial<ItemFloor> | ((f: ItemFloor) => Partial<ItemFloor>)) => ctx.setFloor(item.id, cur => (cur ? (typeof p === 'function' ? p(cur) : p) : {}));
  const saveQuestion = (q = text) => { if (q !== floor.question) patch({ question: q }); };
  // The question is saved when the field is left, and a moment after typing stops.
  useEffect(() => {
    if (text === floor.question) return;
    const t = setTimeout(() => saveQuestion(text), 1200);
    return () => clearTimeout(t);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps

  const speaking = currentSpeaker(floor.queue);
  const inRecess = !!floor.recessUntil;
  const now = useNow(!!speaking || inRecess);
  const left = speaking ? secondsLeft(speaking, floor.speakerSeconds, now) : floor.speakerSeconds;

  const names = [...ctx.boardNames, ...ctx.present.map(a => a.owner), ...ctx.units.map(u => u.owner), ...floor.queue.map(s => s.name)].filter(Boolean);
  const flagged = flagWords(text, names);
  const next = nextSpeaker(floor.queue);
  const lines = chairLines(plays, { temperature: 'heated', question: text, firstName: (speaking ?? next)?.name.split(/\s+/)[0], speakerSeconds: floor.speakerSeconds });
  const line = lines[lineAt % lines.length];
  const gate = canGoToVote(item, floor);

  const pickConcern = (concern: Concern) => {
    const q = restate({ title: item.title, voteQuestion: item.vote?.question, concern });
    setText(q);
    patch({ concern, question: q });
  };
  const startRecess = (minutes: number) => {
    patch({ recessMinutes: (floor.recessMinutes ?? 0) + minutes, recessUntil: new Date(Date.now() + minutes * 60_000).toISOString() });
    setMode('main');
  };
  const addRecess = (minutes: number) => patch(f => ({
    recessMinutes: (f.recessMinutes ?? 0) + minutes,
    recessUntil: new Date(Math.max(Date.now(), new Date(f.recessUntil ?? Date.now()).getTime()) + minutes * 60_000).toISOString(),
  }));
  const resume = (choice: ResumeChoice | null) => {
    patch({ recessUntil: undefined });
    setMode(choice === 'straw_poll' ? 'straw' : choice === 'park' ? 'park' : 'main');
  };
  const end = (exit: 'vote' | 'resumed') => {
    saveQuestion();
    patch(exit === 'resumed' ? { exit, endedAt: new Date().toISOString(), queue: [], recessUntil: undefined } : { exit, endedAt: new Date().toISOString(), recessUntil: undefined });
  };

  const timerLabel = speaking ? `${spokenLeft(left)} left for ${speaking.name}` : `Nobody is speaking. Each turn is ${spokenLeft(floor.speakerSeconds)}.`;

  return (
    <Card tone="white" aria-label="Slow the room down" className="gap-3 border-ux2-navy !px-4 md:!px-[22px]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <SectionLabel className="!text-ux2-navy">Slow the room down</SectionLabel>
        <div className="flex items-center gap-4">
          {!inRecess && <span role="timer" aria-label={timerLabel} className={`font-display text-[28px] font-semibold leading-none ${speaking && left === 0 ? 'text-ux2-red-ink' : 'text-ux2-ink'}`}>{clockLeft(left)}</span>}
          <button type="button" className={TEXT_BUTTON} onClick={() => setMode(m => (m === 'stop' ? 'main' : 'stop'))}>Stop slowing</button>
        </div>
      </div>

      {mode === 'stop' && (
        <Inner className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-ux2-ink">Go back to the normal item? The queue is cleared.</span>
          <span className="flex gap-2"><Button size="sm" onClick={() => end('resumed')}>Stop slowing</Button><Button size="sm" variant="ghost" onClick={() => setMode('main')}>Keep going</Button></span>
        </Inner>
      )}

      {mode === 'park' ? (
        <ParkForm ctx={ctx} item={item} floor={floor} onBack={() => setMode('main')} />
      ) : mode === 'safety' ? (
        <Card tone="outline" aria-label="Someone is being threatened" className="gap-2.5">
          <div className="font-display text-xl font-semibold text-ux2-ink">Recess the meeting now.</div>
          <p className="m-0 text-sm leading-relaxed text-ux2-ink">{safetyGuidance(plays)}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="danger" onClick={() => { patch({ recessMinutes: (floor.recessMinutes ?? 0) + 15, recessUntil: new Date(Date.now() + 15 * 60_000).toISOString() }); setMode('main'); }}>Recess the meeting</Button>
            <button type="button" className={TEXT_BUTTON} onClick={() => setMode('main')}>Back</button>
          </div>
        </Card>
      ) : inRecess ? (
        <RecessView floor={floor} itemNumber={itemNumber} now={now} quietWord={quietWordLine(plays)} onAddMinutes={addRecess} onResume={resume} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Inner className="order-3 flex flex-col gap-2 md:order-none md:col-start-1 md:row-start-1">
              <SectionLabel>The question, restated</SectionLabel>
              <textarea aria-label="The question, restated" rows={2} value={text} onChange={e => setText(e.target.value)} onBlur={() => saveQuestion()} className="min-h-[76px] w-full resize-y rounded-[14px] border border-ux2-line-strong bg-white px-3.5 py-2.5 font-display text-xl font-semibold leading-snug text-ux2-ink [field-sizing:content]" />
              <div role="group" aria-label="Rebuild the question around a concern" className="flex flex-wrap gap-1.5">
                {CONCERN_CHIPS.map(c => (
                  <button key={c.id} type="button" aria-pressed={floor.concern === c.id} onClick={() => pickConcern(c.id)}
                    className={`min-h-[44px] rounded-full border px-3.5 text-[13px] font-semibold ${floor.concern === c.id ? 'border-ux2-navy bg-ux2-navy text-white' : 'border-ux2-line-strong bg-white text-ux2-ink hover:bg-ux2-surface'}`}>{c.label}</button>
                ))}
              </div>
              <Why>State the question, not the person. The room debates this, and it is what the minutes will carry.</Why>
              {flagged.length > 0 && <p role="alert" className="m-0 text-[13px] font-semibold text-ux2-red-ink">This still names a person or a motive: {flagged.join(', ')}. Reword it before showing the room.</p>}
            </Inner>

            <Card tone="navy" aria-label="A line you can use" className="order-1 gap-2 md:order-none md:col-start-1 md:row-start-2">
              <SectionLabel className="!text-white/75">A line you can use</SectionLabel>
              <p aria-live="polite" className="m-0 text-base leading-relaxed text-white">{line}</p>
              {lines.length > 1 && <button type="button" className="min-h-[44px] self-start text-[13px] font-semibold text-white underline-offset-2 hover:underline" onClick={() => setLineAt(i => i + 1)}>Another</button>}
            </Card>

            <div className="order-2 md:order-none md:col-start-2 md:row-span-2 md:row-start-1">
              <SpeakingQueue ctx={ctx} itemId={item.id} floor={floor} now={now} />
            </div>
          </div>

          {mode === 'recess' && (
            <Inner className="flex flex-col gap-2.5">
              <div className="text-sm font-semibold text-ux2-ink">How long?</div>
              <PillTabs aria-label="Recess length" size="filter" tabs={RECESS_LENGTHS} value={recessLength} onChange={setRecessLength} />
              <div className="flex flex-wrap gap-2"><Button onClick={() => startRecess(Number(recessLength))}>Start the recess</Button><Button variant="ghost" onClick={() => setMode('main')}>Cancel</Button></div>
            </Inner>
          )}
          {mode === 'straw' && <StrawPollForm question={text} onRecord={poll => { patch({ strawPoll: poll }); setMode('main'); }} onCancel={() => setMode('main')} />}
          {floor.strawPoll && mode !== 'straw' && (
            <Inner className="flex flex-col gap-1">
              <div className="text-sm font-semibold text-ux2-ink">Straw poll, not binding: {floor.strawPoll.for} for, {floor.strawPoll.against} against, {floor.strawPoll.unsure} not sure.</div>
              <Why>This is a read of the room. The vote, if there is one, is taken separately.</Why>
            </Inner>
          )}

          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Button variant="ghost" className={ACTION} onClick={() => setMode('recess')}><span>Call a recess</span><span className="text-xs font-normal text-ux2-muted">5 minutes, timer on screen</span></Button>
            <Button variant="ghost" className={ACTION} onClick={() => setMode('straw')}><span>Straw poll</span><span className="text-xs font-normal text-ux2-muted">Not binding, shows the room</span></Button>
            <Button variant="ghost" className={ACTION} onClick={() => { saveQuestion(); setMode('park'); }}><span>Park it</span><span className="text-xs font-normal text-ux2-muted">Two people bring back options</span></Button>
            <Button variant="primary" className={ACTION} disabled={!gate.ok} onClick={() => end('vote')}><span>Go to the vote</span><span className="text-xs font-normal text-white/80">When the queue is empty</span></Button>
          </div>
          {!gate.ok && <p className="m-0 text-[13px] text-ux2-muted">Go to the vote opens when this is done: {gate.reason}</p>}

          <div className="flex flex-col items-start">
            <button type="button" className={TEXT_BUTTON} disabled={flagged.length > 0 || !text.trim()} onClick={() => { saveQuestion(); setRoom(true); }}>Show the room the question and the timer</button>
            {flagged.length > 0 && <p className="m-0 text-xs text-ux2-muted">The room cannot see the question while it names a person or a motive.</p>}
            <button type="button" className="min-h-[44px] text-left text-[13px] font-semibold text-ux2-red-ink hover:underline" onClick={() => setMode('safety')}>Someone is being threatened</button>
          </div>
        </>
      )}

      {inRecess && mode !== 'safety' && mode !== 'park' && (
        <div className="flex flex-col items-start">
          <button type="button" className={TEXT_BUTTON} disabled={flagged.length > 0 || !text.trim()} onClick={() => setRoom(true)}>Show the room the question and the timer</button>
          <button type="button" className="min-h-[44px] text-left text-[13px] font-semibold text-ux2-red-ink hover:underline" onClick={() => setMode('safety')}>Someone is being threatened</button>
        </div>
      )}

      {room && flagged.length === 0 && <RoomScreen title={`Item ${itemNumber} · ${item.title}`} floor={{ ...floor, question: text }} now={now} onClose={() => setRoom(false)} />}
    </Card>
  );
}
