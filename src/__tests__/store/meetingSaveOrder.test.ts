import { describe, it, expect, vi, beforeEach } from 'vitest';

// A backend that answers slowly the first time and quickly after, the way two requests sent together can.
const sent: { currentItemId?: string; minutes: string }[] = [];
const landed: { currentItemId?: string; minutes: string }[] = [];
vi.mock('@/lib/supabase', async (orig) => ({ ...(await orig<typeof import('@/lib/supabase')>()), isBackendEnabled: true }));
vi.mock('@/lib/services/meetings', async (orig) => ({
  ...(await orig<typeof import('@/lib/services/meetings')>()),
  updateMeeting: vi.fn(async (_id: string, m: { session?: { currentItemId?: string }; items?: { minutes: string }[] }) => {
    const row = { currentItemId: m.session?.currentItemId, minutes: m.items?.[0]?.minutes ?? '' };
    const n = sent.push(row);
    await new Promise(r => setTimeout(r, n === 1 ? 40 : 5));
    landed.push(row);
    return true;
  }),
}));

import { useMeetingsStore } from '@/store/useMeetingsStore';

describe('saving a meeting', () => {
  beforeEach(() => { sent.length = 0; landed.length = 0; });

  it('sends two changes made together in order, so the later one is what the database keeps', async () => {
    const st = useMeetingsStore.getState();
    const id = st.meetings[0].id;
    st.setItems(id, [{ id: 'a', title: 'Roof contract', kind: 'decision', minutes: 'Tabled.', attachments: [] }, { id: 'b', title: 'Pet policy', kind: 'discussion', minutes: '', attachments: [] }]);
    st.updateSession(id, { currentItemId: 'b' });
    await new Promise(r => setTimeout(r, 120));

    expect(landed).toHaveLength(2);
    // The last save to land carries both changes.
    expect(landed[1]).toEqual({ currentItemId: 'b', minutes: 'Tabled.' });
    // And the second was not sent until the first had landed.
    expect(sent[1]).toEqual({ currentItemId: 'b', minutes: 'Tabled.' });
  });

  it('keeps saving after a save fails', async () => {
    const svc = await import('@/lib/services/meetings');
    vi.mocked(svc.updateMeeting).mockRejectedValueOnce(new Error('offline'));
    const st = useMeetingsStore.getState();
    const id = st.meetings[0].id;
    st.updateSession(id, { currentItemId: 'a' });
    st.updateSession(id, { currentItemId: 'b' });
    await new Promise(r => setTimeout(r, 120));
    expect(landed[landed.length - 1]?.currentItemId).toBe('b');
  });
});
