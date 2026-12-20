import { create } from 'zustand';
import { supabase, isBackendEnabled, getActiveTenantId, logDbError } from '@/lib/supabase';
import { secondsLeft } from '@/lib/floor/queue';
import { DEFAULT_SPEAKER_SECONDS } from '@/types/floor';
import type { FloorExit, FloorFollowup, FloorSpeaker, ItemFloor, ParkedPerson, ResumePlan, RoomDisplay, StrawPoll } from '@/types/floor';

// Recess: the floor record of an agenda item that was slowed down. Nothing on
// screen reads this yet; the Meeting Day panels arrive in later work. Only
// board members can read or write the table, so for anyone else loading comes
// back empty.
//
// Kept in memory only. The remark that set a room off should not sit in the
// browser's storage after the tab is closed. Nothing here writes to the
// meeting, its minutes, the audit log or the Outbox.

type Row = Record<string, unknown>;
const str = (v: unknown) => (v as string | null) ?? null;
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export const floorKey = (meetingId: string, itemId: string) => `${meetingId}:${itemId}`;

export function rowToFloor(r: Row): ItemFloor {
  const sp = r.straw_poll as Row | null | undefined;
  return {
    meetingId: r.meeting_id as string,
    itemId: r.item_id as string,
    tenantId: r.tenant_id as string,
    slowedAt: r.slowed_at as string,
    slowedBy: str(r.slowed_by),
    originalRemark: (r.original_remark as string) || '',
    restatedQuestion: (r.restated_question as string) || '',
    speakerSeconds: (r.speaker_seconds as number) || DEFAULT_SPEAKER_SECONDS,
    queue: arr<FloorSpeaker>(r.queue),
    recessMinutes: (r.recess_minutes as number | null) ?? null,
    recessUntil: str(r.recess_until),
    resumePlan: (r.resume_plan as ResumePlan | null) ?? null,
    strawPoll: sp ? {
      question: (sp.question as string) || '',
      for: Number(sp.for) || 0, against: Number(sp.against) || 0, unsure: Number(sp.unsure) || 0,
      takenAt: (sp.taken_at as string) || '',
    } : null,
    exit: (r.exit as FloorExit | null) ?? null,
    parkedAsks: arr<string>(r.parked_asks),
    parkedPeople: arr<Row>(r.parked_people).map((p): ParkedPerson => ({
      name: (p.name as string) || '',
      kind: p.kind === 'owner' ? 'owner' : 'board',
      ...(p.tenant_user_id ? { tenantUserId: p.tenant_user_id as string } : {}),
      ...(p.unit ? { unit: p.unit as string } : {}),
    })),
    parkedToMeetingId: str(r.parked_to_meeting_id),
    parkedDue: str(r.parked_due),
    followups: arr<Row>(r.followups).map((f): FloorFollowup => ({
      kind: f.kind as FloorFollowup['kind'],
      to: (f.to as string) || '',
      body: (f.body as string) || '',
      ...(f.done_at ? { doneAt: f.done_at as string } : {}),
      ...(f.ref ? { ref: f.ref as string } : {}),
    })),
    createdAt: (r.created_at as string) || '',
    updatedAt: (r.updated_at as string) || '',
  };
}

/** What a caller may change. The keys (meeting, item, building) and the timestamps are not among them. */
export type FloorPatch = Partial<Omit<ItemFloor, 'meetingId' | 'itemId' | 'tenantId' | 'createdAt' | 'updatedAt'>>;

const strawToRow = (p: StrawPoll | null) => (p ? { question: p.question, for: p.for, against: p.against, unsure: p.unsure, taken_at: p.takenAt } : null);

/** Only the columns named in the patch, so two devices changing different things do not undo each other. */
export function patchToRow(p: FloorPatch): Row {
  const row: Row = {};
  if (p.slowedAt !== undefined) row.slowed_at = p.slowedAt;
  if (p.slowedBy !== undefined) row.slowed_by = p.slowedBy;
  if (p.originalRemark !== undefined) row.original_remark = p.originalRemark;
  if (p.restatedQuestion !== undefined) row.restated_question = p.restatedQuestion;
  if (p.speakerSeconds !== undefined) row.speaker_seconds = p.speakerSeconds;
  if (p.queue !== undefined) row.queue = p.queue;
  if (p.recessMinutes !== undefined) row.recess_minutes = p.recessMinutes;
  if (p.recessUntil !== undefined) row.recess_until = p.recessUntil;
  if (p.resumePlan !== undefined) row.resume_plan = p.resumePlan;
  if (p.strawPoll !== undefined) row.straw_poll = strawToRow(p.strawPoll);
  if (p.exit !== undefined) row.exit = p.exit;
  if (p.parkedAsks !== undefined) row.parked_asks = p.parkedAsks;
  if (p.parkedPeople !== undefined) row.parked_people = p.parkedPeople.map(x => ({ name: x.name, tenant_user_id: x.tenantUserId ?? null, kind: x.kind, unit: x.unit ?? null }));
  if (p.parkedToMeetingId !== undefined) row.parked_to_meeting_id = p.parkedToMeetingId;
  if (p.parkedDue !== undefined) row.parked_due = p.parkedDue;
  if (p.followups !== undefined) row.followups = p.followups.map(f => ({ kind: f.kind, to: f.to, body: f.body, done_at: f.doneAt ?? null, ref: f.ref ?? null }));
  return row;
}

export interface SlowInit { originalRemark?: string; restatedQuestion?: string; speakerSeconds?: number; slowedBy?: string | null }

interface FloorState {
  /** Floor records by meeting and item (see floorKey). An item that was never slowed has none. */
  floors: Record<string, ItemFloor>;
  floorOf: (meetingId: string, itemId: string) => ItemFloor | null;
  /** Every slowed item of one meeting. */
  loadMeeting: (meetingId: string) => Promise<void>;
  /** Slows an item: makes its floor record, or returns the one it already has. */
  slow: (meetingId: string, itemId: string, init?: SlowInit) => ItemFloor;
  /** Changes one item's floor record. A function gets the record as it is right now, so quick edits build on each other. */
  update: (meetingId: string, itemId: string, patch: FloorPatch | ((cur: ItemFloor) => FloorPatch)) => void;
  /** Keeps this meeting's floor records in step with other devices. Returns the way to stop. */
  subscribe: (meetingId: string) => () => void;
  /** What the room's screen may show: four things, read through the server's narrow function. */
  roomDisplay: (meetingId: string) => Promise<RoomDisplay | null>;
  reset: () => void;
}

// Writes in flight per record. While one is out, an echo from the server is an
// older picture than the screen's and is skipped; the last write's own answer
// brings the record back in step.
const inFlight = new Map<string, number>();
const began = (k: string) => inFlight.set(k, (inFlight.get(k) ?? 0) + 1);
const ended = (k: string) => { const n = (inFlight.get(k) ?? 1) - 1; if (n <= 0) inFlight.delete(k); else inFlight.set(k, n); return n <= 0; };

export const useFloorStore = create<FloorState>()((set, get) => {
  const put = (f: ItemFloor) => set(s => ({ floors: { ...s.floors, [floorKey(f.meetingId, f.itemId)]: f } }));
  const settle = (k: string, data: Row | null, error: unknown, label: string) => {
    const last = ended(k);
    if (error) { logDbError(label, error); return; }
    if (last && data) put(rowToFloor(data));
  };

  return {
    floors: {},
    floorOf: (meetingId, itemId) => get().floors[floorKey(meetingId, itemId)] ?? null,

    loadMeeting: async (meetingId) => {
      if (!isBackendEnabled || !supabase) return;
      const { data, error } = await supabase.from('meeting_item_floor').select('*').eq('meeting_id', meetingId);
      if (error) { logDbError('loadFloor error:', error); return; }
      set(s => {
        const floors = Object.fromEntries(Object.entries(s.floors).filter(([, f]) => f.meetingId !== meetingId));
        for (const r of data ?? []) { const f = rowToFloor(r as Row); floors[floorKey(f.meetingId, f.itemId)] = f; }
        return { floors };
      });
    },

    slow: (meetingId, itemId, init = {}) => {
      const existing = get().floorOf(meetingId, itemId);
      if (existing) return existing;
      const now = new Date().toISOString();
      const tenantId = getActiveTenantId() ?? 'demo';
      const floor: ItemFloor = {
        meetingId, itemId, tenantId,
        slowedAt: now, slowedBy: init.slowedBy ?? null,
        originalRemark: init.originalRemark ?? '', restatedQuestion: init.restatedQuestion ?? '',
        speakerSeconds: init.speakerSeconds ?? DEFAULT_SPEAKER_SECONDS,
        queue: [], recessMinutes: null, recessUntil: null, resumePlan: null, strawPoll: null, exit: null,
        parkedAsks: [], parkedPeople: [], parkedToMeetingId: null, parkedDue: null, followups: [],
        createdAt: now, updatedAt: now,
      };
      put(floor);
      if (isBackendEnabled && supabase && getActiveTenantId()) {
        const k = floorKey(meetingId, itemId);
        began(k);
        // Another device may have slowed the item a moment ago: keep its record and read it back.
        void supabase.from('meeting_item_floor')
          .upsert({ meeting_id: meetingId, item_id: itemId, tenant_id: tenantId, ...patchToRow(floor) }, { onConflict: 'meeting_id,item_id', ignoreDuplicates: true })
          .then(async ({ error }) => {
            if (error) { settle(k, null, error, 'slowItem error:'); return; }
            const { data, error: readError } = await supabase!.from('meeting_item_floor').select('*').eq('meeting_id', meetingId).eq('item_id', itemId).maybeSingle();
            settle(k, data as Row | null, readError, 'slowItem error:');
          });
      }
      return floor;
    },

    update: (meetingId, itemId, patch) => {
      const k = floorKey(meetingId, itemId);
      const cur = get().floors[k];
      if (!cur) return;
      const p = typeof patch === 'function' ? patch(cur) : patch;
      if (!Object.keys(p).length) return;
      put({ ...cur, ...p, updatedAt: new Date().toISOString() });
      if (isBackendEnabled && supabase && getActiveTenantId()) {
        began(k);
        void supabase.from('meeting_item_floor').update(patchToRow(p)).eq('meeting_id', meetingId).eq('item_id', itemId).select().maybeSingle()
          .then(({ data, error }) => settle(k, data as Row | null, error, 'updateFloor error:'));
      }
    },

    subscribe: (meetingId) => {
      const sb = supabase;
      if (!isBackendEnabled || !sb) return () => {};
      const channel = sb
        .channel(`meeting-floor-${meetingId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'meeting_item_floor', filter: `meeting_id=eq.${meetingId}` }, (payload) => {
          if (payload.eventType === 'DELETE') return;
          const f = rowToFloor(payload.new as Row);
          if (inFlight.has(floorKey(f.meetingId, f.itemId))) return;
          put(f);
        })
        .subscribe();
      return () => { void sb.removeChannel(channel); };
    },

    roomDisplay: async (meetingId) => {
      if (isBackendEnabled && supabase) {
        const { data, error } = await supabase.rpc('meeting_room_display', { p_meeting_id: meetingId });
        if (error) { logDbError('roomDisplay error:', error); return null; }
        const d = data as Row | null;
        if (!d) return null;
        const sp = d.speaker as Row | null;
        return {
          title: (d.title as string) || '',
          restatedQuestion: (d.restated_question as string) || '',
          speaker: sp ? { name: (sp.name as string) || '', secondsLeft: Number(sp.seconds_left) || 0 } : null,
          recessUntil: str(d.recess_until),
        };
      }
      // Demo: the same four things from memory. The item's title is on the meeting, which the caller already has.
      const open = Object.values(get().floors).filter(f => f.meetingId === meetingId && !f.exit).sort((a, b) => b.slowedAt.localeCompare(a.slowedAt))[0];
      if (!open) return null;
      const sp = open.queue.find(s => s.status === 'speaking');
      return {
        title: '',
        restatedQuestion: open.restatedQuestion,
        speaker: sp ? { name: sp.name, secondsLeft: secondsLeft(sp, open.speakerSeconds, Date.now()) } : null,
        recessUntil: open.recessUntil,
      };
    },

    reset: () => { inFlight.clear(); set({ floors: {} }); },
  };
});
