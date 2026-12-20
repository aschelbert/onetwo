import type { ReactNode } from 'react';
import { fillSlots, type SlotValues } from '@/lib/disputes/fillSlots';
import type { CoachPlay } from '@/types/disputes';
import { cn } from '@/lib/formatters';
import { Chip } from '../../../components';
import { TECHNIQUE_LABEL } from './talk';

/** Bracketed prompts read as "you fill this in": italics, a step quieter than the line. */
function withPrompts(text: string, quiet: string): ReactNode[] {
  return text.split(/(\[[^\]]+\])/).filter(Boolean).map((part, i) => (part.startsWith('[') ? <em key={i} className={quiet}>{part}</em> : <span key={i}>{part}</span>));
}

/**
 * One play: a line to try, what to do after it and what to leave out. It is
 * advice, so nothing here tells the person what they have to say.
 */
export default function PlayView({ plays, index, onIndex, values, large, onTeal, fallbackLine, onSaid, said, onAdd }: {
  plays: CoachPlay[]; index: number; onIndex: (i: number) => void; values: SlotValues; large?: boolean; onTeal?: boolean;
  /** A line to show when there is no play, in place of the empty state. */
  fallbackLine?: string;
  onSaid?: () => void; said?: boolean; onAdd?: () => void;
}) {
  const play = plays.length ? plays[index % plays.length] : undefined;
  const link = cn('min-h-[44px] text-sm font-semibold underline', onTeal ? 'text-white' : 'text-ux2-teal');
  const quiet = onTeal ? 'text-white/75' : 'text-ux2-muted';
  const body = onTeal ? 'text-white' : 'text-ux2-ink';
  const line = play ? fillSlots(play.say, values) : fallbackLine;
  return (
    <div aria-live="polite" aria-label="A line to try" role="region" className="flex flex-col gap-2">
      {!line ? (
        <>
          <p className={cn('m-0 text-sm', body)}>No play for this yet.</p>
          {onAdd && <button type="button" onClick={onAdd} className={cn(link, 'self-start')}>Add what you would say</button>}
        </>
      ) : (
        <>
          <p className={cn('m-0 font-display leading-snug', body, large ? 'text-[26px]' : 'text-[22px]')}>{withPrompts(line, quiet)}</p>
          {play?.thenDo && <p className={cn('m-0 text-sm', body)}><span className="font-semibold">Then:</span> {withPrompts(fillSlots(play.thenDo, values), quiet)}</p>}
          {play?.avoid && <p className={cn('m-0 text-sm', body)}><span className="font-semibold">Leave out:</span> {withPrompts(fillSlots(play.avoid, values), quiet)}</p>}
          {play && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Chip tone="ghost">{TECHNIQUE_LABEL[play.technique]}</Chip>
              {onSaid && (said
                ? <span className={cn('text-sm', body)}>Noted.</span>
                : <button type="button" onClick={onSaid} className={link}>I said this</button>)}
              {plays.length > 1 && (
                <>
                  <button type="button" onClick={() => onIndex((index + 1) % plays.length)} className={link}>Another way to say it</button>
                  <span className={cn('text-sm', body)}>{(index % plays.length) + 1} of {plays.length}</span>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
