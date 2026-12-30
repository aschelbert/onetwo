import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
// The rule (claude/handoffs/32-association-funds.md): money that belongs to an
// association moves only between the payer and the association's own accounts.
// ONE two's Stripe balance never holds it, forwards it, or takes a cut of it.
//
// Two kinds of test here. The first reads every edge function's source, so a
// new function cannot quietly start moving money. The second runs the
// functions that touch Stripe against a stand-in network and checks which
// account each call is made on.

// Every edge function's source, by its path under supabase/functions.
const raw = import.meta.glob<string>('../../supabase/functions/**/*.ts', { query: '?raw', import: 'default', eager: true });
const sources = (): Array<{ path: string; text: string }> =>
  Object.entries(raw).map(([path, text]) => ({ path: path.replace(/^.*\/supabase\/functions\//, ''), text }));

describe('association funds: what the edge functions may call', () => {
  const files = sources();
  const filesWith = (needle: string | RegExp) => files.filter(f => (typeof needle === 'string' ? f.text.includes(needle) : needle.test(f.text))).map(f => f.path);

  it('reads the functions', () => {
    expect(files.length).toBeGreaterThan(30);
    expect(files.some(f => f.path === 'send-unit-invoice/index.ts')).toBe(true);
  });

  // staff-payment is off unless STAFF_PAYOUTS_ENABLED is set, and stays off under this rule.
  for (const endpoint of ['api.stripe.com/v1/transfers', 'api.stripe.com/v1/charges', 'api.stripe.com/v1/payment_intents']) {
    it(`${endpoint} appears in no function but staff-payment`, () => {
      expect(filesWith(endpoint).filter(p => p !== 'staff-payment/index.ts')).toEqual([]);
    });
  }

  it('nothing to do with Taskers reads the Stripe key', () => {
    expect(files.filter(f => /taskrabbit|tasker/i.test(f.path) && f.text.includes('STRIPE_SECRET_KEY')).map(f => f.path)).toEqual([]);
  });

  // ONE two takes no fee on an owner's payment: Stripe's own fee is the only cost, and it comes out of the association's account.
  it('application_fee appears nowhere', () => {
    expect(filesWith('application_fee')).toEqual([]);
  });

  it('no function takes a Stripe account id from the request', () => {
    expect(filesWith(/bodyConnectId|body\.stripeConnectId/)).toEqual([]);
  });
});

// ── Which account each Stripe call is made on ───────────────────────────────

const SB = 'https://sb.test';
const MAPLE = '11111111-1111-4111-8111-111111111111';
const OAK = '22222222-2222-4222-8222-222222222222';
const INVOICE = '33333333-3333-4333-8333-333333333333';
const MAPLE_ACCT = 'acct_1MapleCourt01';
const OAK_ACCT = 'acct_1OakHouse0002';
const env: Record<string, string> = {
  SUPABASE_URL: SB,
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'sk_test_x',
};

type Handler = (req: Request) => Promise<Response>;
const handlers: Handler[] = [];
let calls: Array<{ url: URL; method: string; body: string; headers: Headers }>;
let world: {
  /** Each building's financial_settings row. */
  settings: Record<string, { stripe_connect_id: string | null; stripe_onboarding_complete: boolean }>;
  /** The invoice the refund and the webhook look up. */
  invoice: { tenant_id: string; stripe_payment_intent_id: string | null };
  /** The event Stripe answers with when the webhook asks for it by id. */
  event: Record<string, unknown> | null;
};

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

const fakeFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  const headers = new Headers(init?.headers);
  const method = init?.method || 'GET';
  calls.push({ url, method, body: String(init?.body ?? ''), headers });
  const eq = (k: string) => (url.searchParams.get(k) || '').replace(/^eq\./, '');
  const one = (headers.get('Accept') || '').includes('vnd.pgrst.object');

  if (url.origin === SB && url.pathname === '/auth/v1/user') return json({ id: 'u-board', email: 'board@example.com', factors: [{ status: 'verified' }] });
  if (url.origin === SB && url.pathname === '/rest/v1/tenant_users') return json([{ tenant_id: MAPLE, role: 'board_member' }].filter(m => !url.searchParams.has('tenant_id') || m.tenant_id === eq('tenant_id')));
  if (url.origin === SB && url.pathname === '/rest/v1/financial_settings') {
    const row = world.settings[eq('tenant_id')];
    if (!row) return one ? json({}, 406) : json([]);
    return json(one ? row : [row]);
  }
  if (url.origin === SB && url.pathname === '/rest/v1/unit_invoices') {
    const row = { id: INVOICE, unit_number: '4B', amount: 100, paid_amount: 100, status: 'paid', type: 'fee', ...world.invoice };
    if (url.searchParams.has('tenant_id') && eq('tenant_id') !== row.tenant_id) return json({}, 406);
    return json(one ? row : [row]);
  }
  if (url.origin === SB && url.pathname.startsWith('/rest/v1/rpc/')) return json({ ok: true, refund_amount: 100 });
  if (url.origin === SB && url.pathname.startsWith('/rest/v1/')) return method === 'GET' ? json(one ? {} : []) : new Response(null, { status: 204 });
  if (url.hostname === 'api.stripe.com' && url.pathname.startsWith('/v1/events/')) return world.event ? json(world.event) : json({ error: 'no such event' }, 404);
  if (url.hostname === 'api.stripe.com') return json({ id: 'obj_1', url: 'https://checkout.stripe.test/x' });
  throw new Error(`Unexpected request: ${url}`);
});

/** Calls that create or change something at Stripe (everything but the webhook's own event lookup). */
const stripeWrites = () => calls.filter(c => c.url.hostname === 'api.stripe.com' && c.method !== 'GET');
const rpcs = () => calls.filter(c => c.url.pathname.startsWith('/rest/v1/rpc/')).map(c => c.url.pathname.split('/').pop());

/** A token shaped like a real one: signed in with a password and, just now, an authenticator code. */
const token = `h.${btoa(JSON.stringify({ aal: 'aal2', amr: [{ method: 'totp', timestamp: Math.floor(Date.now() / 1000) }] })).replace(/=+$/, '')}.s`;
const post = (handler: Handler, body: unknown, extra: Record<string, string> = { Authorization: `Bearer ${token}` }) =>
  handler(new Request('https://sb.test/functions/v1/fn', { method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(body) }));

let connect: Handler;
let refund: Handler;
let webhook: Handler;

beforeAll(async () => {
  vi.stubGlobal('Deno', { env: { get: (k: string) => env[k] }, serve: (h: Handler) => { handlers.push(h); } });
  vi.stubGlobal('fetch', fakeFetch);
  // Loaded by name so the app's type check does not try to compile Deno code.
  const load = async (name: string): Promise<Handler> => {
    await import(`../../supabase/functions/${name}/index.ts`);
    return handlers[handlers.length - 1];
  };
  connect = await load('connect-stripe-account');
  refund = await load('refund-unit-payment');
  webhook = await load('stripe-webhook');
});
afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
  calls = [];
  world = {
    settings: {
      [MAPLE]: { stripe_connect_id: MAPLE_ACCT, stripe_onboarding_complete: true },
      [OAK]: { stripe_connect_id: OAK_ACCT, stripe_onboarding_complete: true },
    },
    invoice: { tenant_id: MAPLE, stripe_payment_intent_id: 'pi_1' },
    event: null,
  };
});

describe('connect-stripe-account: an owner pays on the building\'s own verified account', () => {
  const actions = [
    { action: 'create_checkout', amount: 250, unitNumber: '4B', description: 'Dues' },
    { action: 'create_subscription', amount: 250, unitNumber: '4B' },
    { action: 'create_billing_portal', customerId: 'cus_1' },
  ];

  for (const body of actions) {
    describe(body.action, () => {
      it('uses the building\'s account, whatever account the request names', async () => {
        const res = await post(connect, { ...body, tenantId: MAPLE, stripeConnectId: OAK_ACCT });
        expect(res.status).toBe(200);
        const made = stripeWrites();
        expect(made).toHaveLength(1);
        expect(made[0].headers.get('Stripe-Account')).toBe(MAPLE_ACCT);
        expect(made[0].body).not.toContain("application_fee");
      });

      it('answers 409 and calls nothing when the building has no account', async () => {
        world.settings[MAPLE] = { stripe_connect_id: null, stripe_onboarding_complete: false };
        const res = await post(connect, { ...body, tenantId: MAPLE, stripeConnectId: OAK_ACCT });
        expect(res.status).toBe(409);
        expect(await res.json()).toEqual({ error: 'Online payments are not on for this building yet', code: 'payments_not_connected' });
        expect(stripeWrites()).toHaveLength(0);
      });

      it('answers 409 and calls nothing while Stripe has not verified the account', async () => {
        world.settings[MAPLE].stripe_onboarding_complete = false;
        const res = await post(connect, { ...body, tenantId: MAPLE });
        expect(res.status).toBe(409);
        expect(stripeWrites()).toHaveLength(0);
      });
    });
  }
});

describe('refund-unit-payment: a refund goes out on the building\'s own account or not at all', () => {
  it('refunds on the building\'s account', async () => {
    const res = await post(refund, { tenantId: MAPLE, invoiceId: INVOICE });
    expect(res.status).toBe(200);
    const made = stripeWrites();
    expect(made).toHaveLength(1);
    expect(made[0].url.pathname).toBe('/v1/refunds');
    expect(made[0].headers.get('Stripe-Account')).toBe(MAPLE_ACCT);
    expect(rpcs()).toEqual(['refund_unit_invoice']);
  });

  it('answers 409, calls nothing and posts nothing when the building has no account', async () => {
    world.settings[MAPLE] = { stripe_connect_id: null, stripe_onboarding_complete: false };
    const res = await post(refund, { tenantId: MAPLE, invoiceId: INVOICE });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('payments_not_connected');
    expect(stripeWrites()).toHaveLength(0);
    expect(rpcs()).toEqual([]);
  });

  it('a payment that never went through Stripe is refunded in the books without a Stripe call', async () => {
    world.settings[MAPLE] = { stripe_connect_id: null, stripe_onboarding_complete: false };
    world.invoice.stripe_payment_intent_id = null;
    const res = await post(refund, { tenantId: MAPLE, invoiceId: INVOICE });
    expect(res.status).toBe(200);
    expect(stripeWrites()).toHaveLength(0);
    expect(rpcs()).toEqual(['refund_unit_invoice']);
  });
});

describe('stripe-webhook: a payment posts only when it came from that building\'s Stripe account', () => {
  // No signing secret is set here, so the function verifies each event by asking Stripe for it:
  // what Stripe answers (world.event) is what it acts on.
  const deliver = (event: Record<string, unknown>) => {
    world.event = event;
    return post(webhook, { id: event.id, account: event.account }, { 'stripe-signature': 't=1,v1=00' });
  };
  const invoiceCheckout = (account?: string) => ({
    id: 'evt_1', type: 'checkout.session.completed', ...(account ? { account } : {}),
    data: { object: { id: 'cs_1', mode: 'payment', payment_intent: 'pi_1', amount_total: 10000, metadata: { invoice_id: INVOICE, tenant_id: MAPLE, unit_number: '4B' } } },
  });
  const unitCheckout = (account?: string) => ({
    id: 'evt_2', type: 'checkout.session.completed', ...(account ? { account } : {}),
    data: { object: { id: 'cs_2', mode: 'payment', amount_total: 25000, metadata: { tenant_id: MAPLE, unit_number: '4B' } } },
  });
  const autopay = (account?: string) => ({
    id: 'evt_3', type: 'invoice.paid', ...(account ? { account } : {}),
    data: { object: { id: 'in_1', amount_paid: 25000, metadata: { tenant_id: MAPLE, unit_number: '4B' } } },
  });

  const cases = [
    { name: 'an invoice pay link', make: invoiceCheckout, rpc: 'reconcile_unit_payment' },
    { name: 'a balance paid from My Unit', make: unitCheckout, rpc: 'record_unit_payment' },
    { name: 'an autopay month', make: autopay, rpc: 'record_unit_payment' },
  ];

  for (const { name, make, rpc } of cases) {
    describe(name, () => {
      it('posts when the event is from the building\'s own account', async () => {
        const res = await deliver(make(MAPLE_ACCT));
        expect(res.status).toBe(200);
        expect(rpcs()).toEqual([rpc]);
      });

      it('answers 200 without posting when the event is from another building\'s account', async () => {
        const res = await deliver(make(OAK_ACCT));
        expect(res.status).toBe(200);
        expect(rpcs()).toEqual([]);
      });

      it('answers 200 without posting when the event is from ONE two\'s own account', async () => {
        const res = await deliver(make());
        expect(res.status).toBe(200);
        expect(rpcs()).toEqual([]);
      });

      it('answers 200 without posting when the building has no account on file', async () => {
        world.settings[MAPLE] = { stripe_connect_id: null, stripe_onboarding_complete: false };
        const res = await deliver(make(MAPLE_ACCT));
        expect(res.status).toBe(200);
        expect(rpcs()).toEqual([]);
      });
    });
  }

  it('an invoice pay link is checked against the invoice\'s building, not the building its metadata names', async () => {
    world.invoice.tenant_id = OAK;
    const res = await deliver(invoiceCheckout(MAPLE_ACCT));
    expect(res.status).toBe(200);
    expect(rpcs()).toEqual([]);
  });
});
