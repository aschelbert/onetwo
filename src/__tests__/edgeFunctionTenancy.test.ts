import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';

// The edge functions run on Deno. Here they are loaded with a stand-in Deno
// and a stand-in network (as in sendUnitInvoiceAuth.test.ts), so the tests can
// see which building a request reached, or that it reached none.

const SB = 'https://sb.test';
const MAPLE = '11111111-1111-4111-8111-111111111111';
const OAK = '22222222-2222-4222-8222-222222222222';
const FEED_SECRET = 'a-real-feed-secret-of-enough-length-0123456789';
const env: Record<string, string> = {
  SUPABASE_URL: SB,
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'sk_test_x',
  BREVO_API_KEY: 'brevo-key',
};

type Handler = (req: Request) => Promise<Response>;
const handlers: Handler[] = [];

let world: {
  users: Record<string, { id: string; email?: string }>;
  memberships: Array<{ user_id: string; tenant_id: string; role: string; is_account_owner?: boolean; status?: string }>;
};
let calls: Array<{ url: URL; method: string }>;

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

const fakeFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  const headers = new Headers(init?.headers);
  calls.push({ url, method: init?.method || 'GET' });
  const eq = (k: string) => (url.searchParams.get(k) || '').replace(/^eq\./, '');
  const one = (headers.get('Accept') || '').includes('vnd.pgrst.object');

  if (url.origin === SB && url.pathname === '/auth/v1/user') {
    const user = world.users[(headers.get('Authorization') || '').replace(/^Bearer /, '')];
    return user ? json(user) : json({ msg: 'invalid token' }, 401);
  }
  if (url.origin === SB && url.pathname === '/rest/v1/tenant_users') {
    return json(world.memberships.filter(m =>
      (!url.searchParams.has('user_id') || m.user_id === eq('user_id'))
      && (!url.searchParams.has('tenant_id') || m.tenant_id === eq('tenant_id'))
      && (!url.searchParams.has('status') || (m.status ?? 'active') === eq('status'))));
  }
  if (url.origin === SB && url.pathname === '/rest/v1/tenants') return json({ name: 'A Building', subdomain: 'a' });
  if (url.origin === SB && url.pathname === '/rest/v1/unit_invoices') {
    if ((init?.method || 'GET') !== 'GET') return new Response(null, { status: 204 });
    // An invoice that exists in whichever building was asked for.
    const row = { id: eq('id'), tenant_id: eq('tenant_id'), unit_number: '4B', amount: 100, paid_amount: 100, status: 'paid', type: 'fee', stripe_payment_intent_id: null };
    return json(one ? row : [row]);
  }
  if (url.origin === SB && url.pathname.startsWith('/rest/v1/')) return (init?.method || 'GET') === 'GET' ? json(one ? {} : []) : new Response(null, { status: 204 });
  if (url.origin === SB && url.pathname.startsWith('/auth/v1/admin/')) return json({ users: [] });
  if (url.hostname === 'api.brevo.com') return json({ messageId: 'm1' }, 201);
  if (url.hostname === 'api.stripe.com') return json({ id: 're_1' });
  throw new Error(`Unexpected request: ${url}`);
});

/** Every building id a service query was scoped to. */
const buildingsTouched = () => [...new Set(calls
  .filter(c => c.url.pathname.startsWith('/rest/v1/') && c.url.pathname !== '/rest/v1/tenant_users')
  .map(c => (c.url.searchParams.get('tenant_id') || c.url.searchParams.get('id') || '').replace(/^eq\./, ''))
  .filter(v => v === MAPLE || v === OAK))];
const writes = () => calls.filter(c => c.method !== 'GET');
const sentOutside = () => calls.filter(c => c.url.origin !== SB);

const post = (handler: Handler, body: unknown, token: string) =>
  handler(new Request('https://sb.test/functions/v1/fn', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  }));

const load = async (name: string): Promise<Handler> => {
  vi.resetModules();
  await import(`../../supabase/functions/${name}/index.ts`);
  return handlers[handlers.length - 1];
};

beforeAll(() => {
  vi.stubGlobal('Deno', { env: { get: (k: string) => env[k] }, serve: (h: Handler) => { handlers.push(h); } });
  vi.stubGlobal('fetch', fakeFetch);
});
afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
  calls = [];
  world = {
    users: { 'pat-token': { id: 'u-pat', email: 'pat@example.com' }, 'sam-token': { id: 'u-sam', email: 'sam@example.com' } },
    memberships: [
      // Pat sits on Oak's board and merely lives at Maple. Maple comes back first.
      { user_id: 'u-pat', tenant_id: MAPLE, role: 'resident' },
      { user_id: 'u-pat', tenant_id: OAK, role: 'board_member' },
      // Sam belongs to one building only.
      { user_id: 'u-sam', tenant_id: MAPLE, role: 'board_member' },
    ],
  };
});

describe('edge functions act on the building the request names', () => {
  // `reads: false` marks a function that only reaches an outside service once the caller is let through.
  const cases: Array<{ fn: string; body: Record<string, unknown>; reads?: false }> = [
    { fn: 'refund-unit-payment', body: { invoiceId: '33333333-3333-4333-8333-333333333333', reason: 'duplicate' } },
    { fn: 'send-announcement', body: { title: 'Water off', announcementBody: 'Tuesday 9 to 11', recipients: [{ email: 'owner@example.com', name: 'Owner' }] } },
    { fn: 'send-meeting-notice', body: { title: 'Board meeting', date: '2027-01-12', time: '19:00', recipients: [{ email: 'owner@example.com', name: 'Owner' }] } },
    { fn: 'chargebee-portal', body: { origin: 'https://oak.getonetwo.com' } },
    { fn: 'connect-mail-provider', body: { action: 'disconnect' } },
  ];

  for (const { fn, body, reads } of cases) {
    const served = (building: string) => reads === false ? expect(sentOutside().length).toBeGreaterThan(0) : expect(buildingsTouched()).toEqual([building]);
    describe(fn, () => {
      let handler: Handler;
      beforeAll(async () => { handler = await load(fn); });

      it('refuses someone in two buildings who names neither, and touches no building', async () => {
        const res = await post(handler, body, 'pat-token');
        expect(res.status).toBe(403);
        expect(buildingsTouched()).toEqual([]);
        expect(writes()).toEqual([]);
        expect(sentOutside()).toEqual([]);
      });

      it('refuses the building where the caller is only a resident', async () => {
        const res = await post(handler, { ...body, tenantId: MAPLE }, 'pat-token');
        expect(res.status).toBe(403);
        expect(buildingsTouched()).toEqual([]);
        expect(writes()).toEqual([]);
        expect(sentOutside()).toEqual([]);
      });

      it('refuses a building the caller does not belong to', async () => {
        const res = await post(handler, { ...body, tenantId: OAK }, 'sam-token');
        expect(res.status).toBe(403);
        expect(buildingsTouched()).toEqual([]);
        expect(writes()).toEqual([]);
      });

      it('refuses a tenantId that is not a building id, without putting it in a query', async () => {
        const hostile = `${OAK}&role=neq.x`;
        const res = await post(handler, { ...body, tenantId: hostile }, 'pat-token');
        expect(res.status).toBe(403);
        expect(calls.some(c => c.url.toString().includes('neq.x'))).toBe(false);
        expect(buildingsTouched()).toEqual([]);
      });

      it('serves the named building, and only that one', async () => {
        const res = await post(handler, { ...body, tenantId: OAK }, 'pat-token');
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
        served(OAK);
      });

      it('still serves someone with one building who names none', async () => {
        const res = await post(handler, body, 'sam-token');
        expect(res.status).not.toBe(403);
        served(MAPLE);
      });
    });
  }
});

describe('staff-payment: Stripe payouts are switched off', () => {
  let handler: Handler;
  beforeAll(async () => { handler = await load('staff-payment'); });

  const actions: Array<Record<string, unknown>> = [
    { action: 'process_payment', stripeAccountId: 'acct_attacker', amount: 50000, payRunId: 'pr-1' },
    { action: 'create_staff_account', staffName: 'Someone' },
    { action: 'check_staff_status', stripeAccountId: 'acct_attacker' },
  ];

  for (const body of actions) {
    it(`refuses ${body.action} from a board member and never reaches Stripe`, async () => {
      const res = await post(handler, { ...body, tenantId: MAPLE }, 'sam-token');
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe('staff_payouts_unavailable');
      expect(sentOutside()).toEqual([]);
      expect(writes()).toEqual([]);
    });
  }

  it('refuses a signed-out request', async () => {
    const res = await post(handler, actions[0], 'anon-key');
    expect(res.status).toBe(401);
    expect(sentOutside()).toEqual([]);
  });
});

describe('calendar-feed', () => {
  const b64url = (s: string) => btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const hmac = async (data: string, secret: string) => {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return b64url(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)))));
  };
  const sign = async (tenant: string, role: string, secret: string) => b64url(`${tenant}:${role}:${await hmac(`${tenant}:${role}`, secret)}`);
  const get = (handler: Handler, token: string) => handler(new Request(`https://sb.test/functions/v1/calendar-feed?token=${token}`));
  const loadWith = async (secret: string | undefined) => {
    if (secret === undefined) delete env.CALENDAR_FEED_SECRET; else env.CALENDAR_FEED_SECRET = secret;
    return load('calendar-feed');
  };
  afterAll(() => { delete env.CALENDAR_FEED_SECRET; });

  it('is off when no secret is set: a token signed with the old built-in secret reads nothing', async () => {
    const handler = await loadWith(undefined);
    const res = await get(handler, await sign(MAPLE, 'all', 'default-dev-secret'));
    expect(res.status).toBe(503);
    expect(calls).toEqual([]);
  });

  it('is off when the secret is too short to be one', async () => {
    const handler = await loadWith('short');
    const res = await get(handler, await sign(MAPLE, 'all', 'short'));
    expect(res.status).toBe(503);
    expect(calls).toEqual([]);
  });

  describe('with a secret', () => {
    let handler: Handler;
    beforeAll(async () => { handler = await loadWith(FEED_SECRET); });

    it('refuses a token signed with the old built-in secret', async () => {
      const res = await get(handler, await sign(MAPLE, 'all', 'default-dev-secret'));
      expect(res.status).toBe(403);
      expect(calls).toEqual([]);
    });

    it('refuses a token whose building was swapped after signing', async () => {
      const signature = await hmac(`${MAPLE}:all`, FEED_SECRET);
      const res = await get(handler, b64url(`${OAK}:all:${signature}`));
      expect(res.status).toBe(403);
      expect(calls).toEqual([]);
    });

    it('refuses a correctly signed token whose building is not a building id', async () => {
      const res = await get(handler, await sign(`${MAPLE}&tenant_id=neq.x`, 'all', FEED_SECRET));
      expect(res.status).toBe(403);
      expect(calls).toEqual([]);
    });

    it('serves a correctly signed token, reading only its building, and is not cached publicly', async () => {
      const res = await get(handler, await sign(MAPLE, 'all', FEED_SECRET));
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('BEGIN:VCALENDAR');
      expect(res.headers.get('Cache-Control')).toMatch(/^private/);
      expect(calls.length).toBeGreaterThan(0);
      expect(calls.every(c => c.url.searchParams.get('tenant_id') === `eq.${MAPLE}`)).toBe(true);
    });
  });
});
