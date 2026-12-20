import { useEffect } from 'react';
import { useCoachStore } from '@/store/useCoachStore';
import CoachCard from '../coach/CoachCard';
import type { ComponentProps } from 'react';

/** The coach's place on the dispute view. It waits for the library, then shows the card. */
export default function CoachSlot(props: Omit<ComponentProps<typeof CoachCard>, 'plays' | 'onAddPlay'>) {
  const plays = useCoachStore(s => s.plays);
  const ready = useCoachStore(s => s.ready);
  useEffect(() => { void useCoachStore.getState().loadPlays(); }, []);
  if (!ready) return null;
  return <CoachCard {...props} plays={plays} onAddPlay={input => { void useCoachStore.getState().addOwnPlay(input); }} />;
}
