/**
 * A recess on a slowed item: the timer, and what the chair can do while the
 * room is out. The second block is for the chair's eyes only.
 */
import { useState } from 'react';
import { Button, Card, Inner, SectionLabel, Why } from '../../components';
import { clockLeft, spokenLeft } from './hooks';
import { nextSpeaker } from './queue';
import type { ItemFloor } from './types';

export type ResumeChoice = 'queue' | 'straw_poll';
const CHOICES: { id: ResumeChoice | 'park'; label: string; disabled?: boolean }[] = [
  { id: 'queue', label: 'Finish the queue' },
  { id: 'park', label: 'Park it', disabled: true },
  { id: 'straw_poll', label: 'Straw poll' },
];

export default function RecessView({ floor, itemNumber, now, quietWord, onAddMinutes, onResume }: {
  floor: ItemFloor; itemNumber: number; now: number; quietWord: string;
  onAddMinutes: (minutes: number) => void; onResume: (choice: ResumeChoice | null) => void;
}) {
  const [choice, setChoice] = useState<ResumeChoice | null>(null);
  const until = new Date(floor.recessUntil ?? now).getTime();
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  const back = new Date(until).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const next = nextSpeaker(floor.queue);
  return (
    <div className="flex flex-col gap-3">
      <Card tone="navy" aria-label="Recess" className="gap-2">
        <SectionLabel className="!text-white/75">Recess</SectionLabel>
        <div role="timer" aria-label={`${spokenLeft(left)} left in the recess`} className="font-display text-[64px] font-semibold leading-none">{clockLeft(left)}</div>
        {left === 0 && <p className="m-0 text-base font-semibold">Time. Call the room back.</p>}
        <p className="m-0 text-sm text-white/[0.85]">Back at {back}. Item {itemNumber} picks up with {next ? next.name : 'the question'}.</p>
      </Card>
      <Card tone="white" aria-label="While the room is out" className="gap-2.5">
        <SectionLabel>While the room is out · only on your screen</SectionLabel>
        <Inner className="flex flex-col gap-1">
          <div className="text-sm font-semibold text-ux2-ink">A quiet word with whoever raised it.</div>
          <p className="m-0 text-sm leading-relaxed text-ux2-ink">{quietWord}</p>
        </Inner>
        <Inner>
          <p className="m-0 text-sm leading-relaxed text-ux2-ink">If any board member has a relationship with a party to this item, ask them to say so themselves when you resume, and record them as recused in the roll call.</p>
        </Inner>
        <Inner className="flex flex-col gap-2">
          <div className="text-sm font-semibold text-ux2-ink">How do you want to resume?</div>
          <div role="group" aria-label="How to resume" className="flex flex-wrap gap-1.5">
            {CHOICES.map(c => (
              <button key={c.id} type="button" disabled={c.disabled} title={c.disabled ? 'Arrives with the next release' : undefined} aria-pressed={choice === c.id}
                onClick={() => setChoice(c.id as ResumeChoice)}
                className={`min-h-[44px] rounded-full border px-4 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-55 ${choice === c.id ? 'border-ux2-navy bg-ux2-navy text-white' : 'border-ux2-line-strong bg-white text-ux2-ink hover:bg-ux2-surface'}`}>{c.label}</button>
            ))}
          </div>
          <Why>Park it arrives with the next release.</Why>
        </Inner>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => onAddMinutes(5)}>Add 5 minutes</Button>
          <Button onClick={() => onResume(choice)}>Resume now</Button>
        </div>
      </Card>
    </div>
  );
}
