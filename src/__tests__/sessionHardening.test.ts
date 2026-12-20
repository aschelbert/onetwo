import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { IDLE_LIMIT_MS, idleLimitFor, isIdle } from '@/lib/idle';
import { wantsFreshCode, withFreshCode, isFunctionCall } from '@/lib/stepUp';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const refusal = () => json({ error: 'Enter the code', code: 'mfa_recent_required' }, 403);

describe('idle sign-out', () => {
  it('watches the people who run a building and leaves residents alone', () => {
    expect(idleLimitFor('BOARD_MEMBER')).toBe(IDLE_LIMIT_MS);
    expect(idleLimitFor('PROPERTY_MANAGER')).toBe(IDLE_LIMIT_MS);
    expect(idleLimitFor('PLATFORM_ADMIN')).toBe(IDLE_LIMIT_MS);
    expect(idleLimitFor('RESIDENT')).toBeNull();
    expect(idleLimitFor(null)).toBeNull();
  });
  it('is idle only once the limit has passed since the last touch', () => {
    expect(isIdle(1_000, 1_000 + IDLE_LIMIT_MS - 1, IDLE_LIMIT_MS)).toBe(false);
    expect(isIdle(1_000, 1_000 + IDLE_LIMIT_MS, IDLE_LIMIT_MS)).toBe(true);
  });
  it('treats no record of a touch as just arrived', () => {
    expect(isIdle(null, Date.now(), IDLE_LIMIT_MS)).toBe(false);
  });
});

describe('asking again for the authenticator code', () => {
  it('recognises only the fresh-code refusal', async () => {
    expect(await wantsFreshCode(refusal())).toBe(true);
    expect(await wantsFreshCode(json({ error: 'Only board members can process refunds' }, 403))).toBe(false);
    expect(await wantsFreshCode(json({ code: 'mfa_recent_required' }, 200))).toBe(false);
    expect(await wantsFreshCode(new Response('nope', { status: 403 }))).toBe(false);
    expect(isFunctionCall('https://x.supabase.co/functions/v1/refund-unit-payment')).toBe(true);
    expect(isFunctionCall('https://x.supabase.co/rest/v1/units')).toBe(false);
  });
  it('passes an ordinary answer straight through without asking', async () => {
    const send = vi.fn(async () => json({ success: true }));
    const ask = vi.fn(async () => true);
    const res = await withFreshCode(send, { body: '{}' }, async () => 'new', ask);
    expect(await res.json()).toEqual({ success: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(ask).not.toHaveBeenCalled();
  });
  it('asks, then sends the same request again with the new session', async () => {
    const send = vi.fn<(init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(refusal())
      .mockResolvedValueOnce(json({ success: true }));
    const res = await withFreshCode(send, { method: 'POST', body: '{"invoiceId":"1"}', headers: { Authorization: 'Bearer old', apikey: 'anon' } }, async () => 'new', async () => true);
    expect(await res.json()).toEqual({ success: true });
    const again = send.mock.calls[1][0]!;
    const headers = new Headers(again.headers);
    expect(headers.get('Authorization')).toBe('Bearer new');
    expect(headers.get('apikey')).toBe('anon');
    expect(again.body).toBe('{"invoiceId":"1"}');
  });
  it('hands back the refusal when the prompt is cancelled', async () => {
    const send = vi.fn(async () => refusal());
    const res = await withFreshCode(send, { body: '{}' }, async () => 'new', async () => false);
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('mfa_recent_required');
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('edge function guards', () => {
  const folder = '_shared';
  const token = (claims: Record<string, unknown>) => `Bearer h.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.s`;
  const req = (claims: Record<string, unknown>) => new Request('https://p.supabase.co/functions/v1/x', { headers: { Authorization: token(claims) } });
  const withFactor = { factors: [{ status: 'verified' }] };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let shared: any; let origin: any;

  beforeAll(async () => {
    vi.stubGlobal('Deno', { env: { get: (k: string) => ({ SUPABASE_URL: 'https://eoruhcvukthgmjljmrfz.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' } as Record<string, string>)[k] }, serve: () => {} });
    shared = await import(`../../supabase/functions/${folder}/supabaseRest.ts`);
    origin = await import(`../../supabase/functions/${folder}/origin.ts`);
  });
  afterAll(() => { vi.unstubAllGlobals(); });

  it('wants a fresh code once the last one is older than ten minutes', () => {
    const now = 1_800_000_000;
    expect(shared.recentCodeOwed(withFactor, req({ aal: 'aal2', amr: [{ method: 'password', timestamp: now - 5 }, { method: 'totp', timestamp: now - 60 }] }), now)).toBe(false);
    expect(shared.recentCodeOwed(withFactor, req({ aal: 'aal2', amr: [{ method: 'totp', timestamp: now - 601 }] }), now)).toBe(true);
    expect(shared.recentCodeOwed(withFactor, req({ aal: 'aal1', amr: [{ method: 'password', timestamp: now }] }), now)).toBe(true);
    expect(shared.recentCodeOwed(withFactor, req({}), now)).toBe(true);
  });
  it('cannot ask someone with no authenticator for a code, and says they have none', () => {
    expect(shared.recentCodeOwed({ factors: [] }, req({}), 1)).toBe(false);
    expect(shared.authenticatorMissing({ factors: [{ status: 'unverified' }] })).toBe(true);
    expect(shared.authenticatorMissing(withFactor)).toBe(false);
  });

  const staging = 'https://eoruhcvukthgmjljmrfz.supabase.co';
  const production = 'https://eaalfhrrytnmtzqjruxg.supabase.co';
  it('lets our own sites call, and nobody else', () => {
    for (const o of ['https://getonetwo.com', 'https://www.getonetwo.com', 'https://maple-court.getonetwo.com', 'https://admin.getonetwo.com']) {
      expect(origin.originAllowed(o, production, '')).toBe(true);
    }
    for (const o of ['https://evil.example', 'https://getonetwo.com.evil.example', 'https://notgetonetwo.com', 'http://getonetwo.com', 'null', '']) {
      expect(origin.originAllowed(o, production, '')).toBe(false);
    }
  });
  it('serves local and preview builds on staging only', () => {
    expect(origin.originAllowed('http://localhost:5173', staging, '')).toBe(true);
    expect(origin.originAllowed('https://onetwo-abc.vercel.app', staging, '')).toBe(true);
    expect(origin.originAllowed('http://localhost:5173', production, '')).toBe(false);
    expect(origin.originAllowed('https://onetwo-abc.vercel.app', production, '')).toBe(false);
    expect(origin.originAllowed('https://partner.example', production, 'https://partner.example, https://other.example/')).toBe(true);
  });
  it('refuses a foreign page before the function runs and names ours in the answer', async () => {
    const handler = vi.fn(async () => new Response('{}', { headers: { 'Access-Control-Allow-Origin': '*' } }));
    const guarded = origin.guardOrigin(handler);
    const call = (o?: string) => guarded(new Request('https://p.supabase.co/functions/v1/x', { method: 'POST', headers: o ? { Origin: o } : {} }));

    const foreign = await call('https://evil.example');
    expect(foreign.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();

    const ours = await call('https://maple-court.getonetwo.com');
    expect(ours.headers.get('Access-Control-Allow-Origin')).toBe('https://maple-court.getonetwo.com');
    expect(ours.headers.get('Vary')).toContain('Origin');

    const webhook = await call();
    expect(webhook.status).toBe(200);
    expect(webhook.headers.has('Access-Control-Allow-Origin')).toBe(false);
  });
  it('wraps every edge function', () => {
    const sources = import.meta.glob<string>('../../supabase/functions/*/index.ts', { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(sources).length).toBeGreaterThan(30);
    const missing = Object.entries(sources).filter(([path, text]) => !path.includes('/_shared/') && !/Deno\.serve\(guardOrigin\(/.test(text)).map(([path]) => path);
    expect(missing).toEqual([]);
  });
});
