import { create } from 'zustand';
import { supabase, isBackendEnabled, getActiveTenantId, logDbError } from '@/lib/supabase';
import { generateLocalId } from '@/lib/generateId';
import { parseLibrary } from '@/lib/disputes/parseLibrary';
import type { CoachPlay } from '@/types/disputes';

/** What a board member writes when the library has nothing for a moment. */
export type OwnPlayInput = Pick<CoachPlay, 'moment' | 'disputeType' | 'channel' | 'technique' | 'say' | 'thenDo' | 'avoid'>;

/* eslint-disable @typescript-eslint/no-explicit-any */
const rowToPlay = (r: any): CoachPlay => ({
  id: r.id, tenantId: r.tenant_id ?? null, moment: r.moment, temperature: r.temperature, disputeType: r.dispute_type, step: r.step, channel: r.channel,
  technique: r.technique, say: r.say, thenDo: r.then_do ?? '', avoid: r.avoid ?? '', status: r.status, shownCount: r.shown_count ?? 0, cooledCount: r.cooled_count ?? 0,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

interface CoachState {
  /** The plays this person may be shown: active ones only. */
  plays: CoachPlay[];
  /** The building the plays were loaded for; 'demo' off a live building. */
  loadedFor: string | null;
  /** True once a load has finished, so the screen can tell "none" from "not yet". */
  ready: boolean;
  loadPlays: () => Promise<void>;
  addOwnPlay: (input: OwnPlayInput) => Promise<CoachPlay | null>;
  recordResult: (playId: string, cooled: boolean) => Promise<void>;
}

/**
 * The coach's play library. Kept in memory only, like the disputes store:
 * nothing here is written to the browser, and nothing here is ever read by an
 * owner screen.
 */
export const useCoachStore = create<CoachState>((set, get) => ({
  plays: [],
  loadedFor: null,
  ready: false,

  loadPlays: async () => {
    const tid = getActiveTenantId();
    if (!isBackendEnabled || !supabase || !tid) {
      if (get().loadedFor === 'demo') return;
      set({ loadedFor: 'demo' });
      // The demo building shows the full coach from the seeded file, every row treated as active.
      const csv = (await import('../../supabase/seed/coach_plays.csv?raw')).default;
      const own = get().plays.filter(p => p.tenantId !== null);
      set({ ready: true, plays: [...own, ...parseLibrary(csv).map(p => ({ ...p, status: 'active' as const }))] });
      return;
    }
    if (get().loadedFor === tid) return;
    set({ loadedFor: tid, plays: [], ready: false });
    // The row rules return only active plays that are shared or this building's own.
    const { data, error } = await supabase.from('coach_plays').select('*');
    if (error) { logDbError('load coach plays error:', error); set({ loadedFor: null, ready: true }); return; }
    set({ ready: true, plays: (data ?? []).map(rowToPlay).filter(p => p.status === 'active') });
  },

  addOwnPlay: async (input) => {
    const tid = getActiveTenantId();
    const base = { ...input, temperature: 'any' as const, step: 'any' as const, status: 'active' as const, shownCount: 0, cooledCount: 0 };
    if (!isBackendEnabled || !supabase || !tid) {
      const play: CoachPlay = { ...base, id: generateLocalId('play-'), tenantId: 'demo' };
      set(s => ({ plays: [play, ...s.plays] }));
      return play;
    }
    const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : generateLocalId('play-');
    const { data, error } = await supabase.from('coach_plays').insert({
      id, tenant_id: tid, moment: input.moment, temperature: 'any', dispute_type: input.disputeType, step: 'any', channel: input.channel,
      technique: input.technique, say: input.say, then_do: input.thenDo, avoid: input.avoid, status: 'active',
    }).select().single();
    if (error || !data) { logDbError('add coach play error:', error); return null; }
    const play = rowToPlay(data);
    set(s => ({ plays: [play, ...s.plays] }));
    return play;
  },

  recordResult: async (playId, cooled) => {
    if (!isBackendEnabled || !supabase || !getActiveTenantId()) return;
    const { error } = await supabase.rpc('coach_play_result', { p_play_id: playId, p_cooled: cooled });
    if (error) logDbError('record coach play result error:', error);
  },
}));
