import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';

// staff-payment moves money, so nothing in a request may choose where it goes
// or how much. The function is loaded with a stand-in Deno and a stand-in
// network (as in sendUnitInvoiceAuth.test.ts) so each test can see exactly
// what reached Stripe and what was written to the database.

const SB = 'https://sb.test';
const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const STAFF_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const STAFF_A_NEW = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const STAFF_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const RUN_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa10';
const RUN_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb10';
const ACCT_A = 'acct_staffA';
const ACCT_B = 'acct_staffB';

const env: Record<string, string> = {
  SUPABASE_URL: SB,
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  STRIPE_SECRET_KEY: 'sk_test_x',
  SITE_URL: 'https://app.test',
};

type Handler = (req: Request) => Promise<Response>;
type Row = Record<string, unknown>;
const handlers: Handler[] = [];
let staffPayment: Handler;
let staffPaymentOff: Handler;

let world: {
  users: Record<string, { id: string }>;
  memberships: Array<{ user_id: string; tenant_id: string; role: string; status?: string }>;
  payroll_staff: Row[];
  payroll_pay_runs: Row[];
  accountsReady: Record<string, boolean>;
};
let calls: Array<{ url: string; method: string; body: string; headers: Headers }>;

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });

/** Rows of a table that match a PostgREST query string (eq. and is.null only). */
const matching = (rows: Row[], url: URL) => rows.filter(r => [...url.searchParams].every(([k, v]) => {
  if (k === 'select' || k === 'limit') return true;
  if (v === 'is.null') return r[k] == null;
  return String(r[k]) === v.replace(/^eq\./, '');
}));

const fakeFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  const headers = new Headers(init?.headers);
  const method = init?.method || 'GET';
  calls.push({ url: url.toString(), method, body: String(init?.body ?? ''), headers });

  if (url.origin === SB && url.pathname === '/auth/v1/user') {
    const user = world.users[(headers.get('Authorization') || '').replace(/^Bearer /, '')];
    return user ? json(user) : json({ msg: 'invalid token' }, 401);
  }
  if (url.origin === SB && url.pathname === '/rest/v1/tenant_users') {
    return json(matching(world.memberships.map(m => ({ status: 'active', ...m })), url));
  }
  const table = url.pathname.replace('/rest/v1/', '') as 'payroll_staff' | 'payroll_pay_runs';
  if (url.origin === SB && (table === 'payroll_staff' || table === 'payroll_pay_runs')) {
    const rows = matching(world[table], url);
    if (method === 'PATCH') {
      rows.forEach(r => Object.assign(r, JSON.parse(String(init?.body))));
      return new Response(null, { status: 204 });
    }
    return rows.length === 1 ? json(rows[0]) : json({ message: 'not one row' }, 406);
  }
  if (url.hostname === 'api.stripe.com') {
    if (url.pathname === '/v1/accounts') return json({ id: 'acct_new' });
    if (url.pathname.startsWith('/v1/accounts/')) {
      const ready = !!world.accountsReady[url.pathname.split('/').pop()!];
      return json({ payouts_enabled: ready, details_submitted: ready });
    }
    if (url.pathname === '/v1/account_links') return json({ url: `https://connect.stripe.test/${new URLSearchParams(String(init?.body)).get('account')}` });
    if (url.pathname === '/v1/transfers') return json({ id: 'tr_1' });
  }
  throw new Error(`Unexpected request: ${method} ${url}`);
});

const stripeCalls = (path?: string) => calls.filter(c => {
  const u = new URL(c.url);
  return u.hostname === 'api.stripe.com' && (!path || u.pathname === path);
});
const writes = () => calls.filter(c => c.method !== 'GET' && new URL(c.url).origin === SB);
const expectNothingDone = () => {
  expect(stripeCalls()).toHaveLength(0);
  expect(writes()).toHaveLength(0);
};

const post = (handler: Handler, body: unknown, token?: string) =>
  handler(new Request('https://sb.test/functions/v1/staff-payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }));

const pay = (extra: Row = {}, token = 'board-a') =>
  post(staffPayment, { action: 'process_payment', tenantId: TENANT_A, payRunId: RUN_A, ...extra }, token);

beforeAll(async () => {
  vi.stubGlobal('Deno', { env: { get: (k: string) => env[k] }, serve: (h: Handler) => { handlers.push(h); } });
  vi.stubGlobal('fetch', fakeFetch);
  // Loaded by name so the app's type check does not try to compile Deno code.
  const load = async (): Promise<Handler> => {
    vi.resetModules();
    const name = 'staff-payment';
    await import(`../../supabase/functions/${name}/index.ts`);
    return handlers[handlers.length - 1];
  };
  staffPaymentOff = await load(); // as deployed: payouts not switched on
  env.STAFF_PAYOUTS_ENABLED = 'true';
  staffPayment = await load();
});

afterAll(() => vi.unstubAllGlobals());

beforeEach(() => {
  calls = [];
  world = {
    users: { 'board-a': { id: 'u-a' }, 'board-b': { id: 'u-b' }, 'resident-a': { id: 'u-res' } },
    memberships: [
      { user_id: 'u-a', tenant_id: TENANT_A, role: 'board_member' },
      { user_id: 'u-b', tenant_id: TENANT_B, role: 'board_member' },
      { user_id: 'u-res', tenant_id: TENANT_A, role: 'resident' },
    ],
    payroll_staff: [
      { id: STAFF_A, tenant_id: TENANT_A, name: 'Carlos Mendez', stripe_account_id: ACCT_A, stripe_onboarding_complete: true },
      { id: STAFF_A_NEW, tenant_id: TENANT_A, name: 'Tony Russo', stripe_account_id: null, stripe_onboarding_complete: false },
      { id: STAFF_B, tenant_id: TENANT_B, name: 'Other Building Super', stripe_account_id: ACCT_B, stripe_onboarding_complete: false },
    ],
    payroll_pay_runs: [
      { id: RUN_A, tenant_id: TENANT_A, staff_id: STAFF_A, net_pay: 812.5, status: 'processing', stripe_transfer_id: null, period_start: '2026-01-01', period_end: '2026-01-31' },
      { id: RUN_B, tenant_id: TENANT_B, staff_id: STAFF_B, net_pay: 400, status: 'draft', stripe_transfer_id: null, period_start: '2026-01-01', period_end: '2026-01-31' },
    ],
    accountsReady: {},
  };
});

describe('staff-payment: who may call', () => {
  it('refuses a request with no sign-in', async () => {
    expect((await post(staffPayment, { action: 'process_payment', payRunId: RUN_A })).status).toBe(401);
    expectNothingDone();
  });

  it('refuses a resident, and a board member whose membership is no longer active', async () => {
    expect((await pay({}, 'resident-a')).status).toBe(403);
    world.memberships[0].status = 'removed';
    expect((await pay()).status).toBe(403);
    expectNothingDone();
  });

  it('refuses a board member of another building acting on this one', async () => {
    expect((await pay({}, 'board-b')).status).toBe(403);
    expectNothingDone();
  });

  it('refuses a tenantId that is not an id', async () => {
    expect((await pay({ tenantId: `${TENANT_A}&role=eq.board_member` })).status).toBe(400);
    expectNothingDone();
  });
});

describe('staff-payment: process_payment', () => {
  it('is off unless the project switches payouts on', async () => {
    const res = await post(staffPaymentOff, { action: 'process_payment', tenantId: TENANT_A, payRunId: RUN_A }, 'board-a');
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe('payouts_disabled');
    expectNothingDone();
  });

  it('pays the pay run\'s net pay to its staff member\'s recorded account, and records it', async () => {
    const res = await pay();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, transferId: 'tr_1', amount: 812.5 });

    const [transfer] = stripeCalls('/v1/transfers');
    const sent = new URLSearchParams(transfer.body);
    expect(sent.get('destination')).toBe(ACCT_A);
    expect(sent.get('amount')).toBe('81250');
    expect(sent.get('metadata[tenant_id]')).toBe(TENANT_A);
    expect(transfer.headers.get('Idempotency-Key')).toBe(`staff-pay-run-${RUN_A}`);
    expect(world.payroll_pay_runs[0]).toMatchObject({ stripe_transfer_id: 'tr_1', status: 'paid', payment_method: 'stripe' });
  });

  it('ignores an account and amount that are the pay run\'s own', async () => {
    expect((await pay({ stripeAccountId: ACCT_A, amount: 812.5 })).status).toBe(200);
  });

  it('refuses an account that is not the pay run\'s staff member\'s', async () => {
    for (const stripeAccountId of ['acct_attacker', ACCT_B]) {
      expect((await pay({ stripeAccountId })).status).toBe(403);
    }
    expectNothingDone();
  });

  it('refuses an amount other than the pay run\'s', async () => {
    for (const amount of [812.51, 100000, 0, -5, 'lots']) {
      expect((await pay({ amount })).status).toBe(409);
    }
    expectNothingDone();
  });

  it('refuses another building\'s pay run', async () => {
    expect((await pay({ payRunId: RUN_B })).status).toBe(404);
    expectNothingDone();
  });

  it('refuses a pay run whose staff member belongs to another building', async () => {
    world.payroll_pay_runs[0].staff_id = STAFF_B;
    world.payroll_staff[2].stripe_onboarding_complete = true;
    expect((await pay()).status).toBe(409);
    expectNothingDone();
  });

  it('refuses a staff member with no account, or one who has not finished onboarding', async () => {
    world.payroll_pay_runs[0].staff_id = STAFF_A_NEW;
    expect((await pay()).status).toBe(409);
    world.payroll_pay_runs[0].staff_id = STAFF_A;
    world.payroll_staff[0].stripe_onboarding_complete = false;
    expect((await pay()).status).toBe(409);
    expectNothingDone();
  });

  it('does not pay a pay run twice', async () => {
    expect((await pay()).status).toBe(200);
    const again = await pay();
    expect(again.status).toBe(409);
    expect(stripeCalls('/v1/transfers')).toHaveLength(1);

    // Marked paid by hand: nothing to send either.
    world.payroll_pay_runs[0] = { ...world.payroll_pay_runs[0], stripe_transfer_id: null, status: 'paid' };
    expect((await pay()).status).toBe(409);
    expect(stripeCalls('/v1/transfers')).toHaveLength(1);
  });

  it('refuses a pay run with nothing to pay, and a payRunId that is not an id', async () => {
    world.payroll_pay_runs[0].net_pay = 0;
    expect((await pay()).status).toBe(409);
    expect((await pay({ payRunId: `${RUN_B}&tenant_id=eq.${TENANT_B}` })).status).toBe(400);
    expectNothingDone();
  });
});

describe('staff-payment: check_staff_status', () => {
  const check = (extra: Row, token = 'board-a') =>
    post(staffPayment, { action: 'check_staff_status', tenantId: TENANT_A, ...extra }, token);

  it('cannot check or onboard another building\'s account', async () => {
    // By its Stripe id, as the function used to accept; by its staff id; with both.
    expect((await check({ stripeAccountId: ACCT_B })).status).toBe(400);
    expect((await check({ staffId: STAFF_B })).status).toBe(404);
    expect((await check({ staffId: STAFF_B, stripeAccountId: ACCT_B })).status).toBe(404);
    expectNothingDone();
  });

  it('checks the building\'s own staff account, whatever account the request names', async () => {
    world.accountsReady[ACCT_A] = true;
    world.payroll_staff[0].stripe_onboarding_complete = false;
    const res = await check({ staffId: STAFF_A, stripeAccountId: ACCT_B });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ onboardingComplete: true, stripeAccountId: ACCT_A, onboardingUrl: null });
    expect(stripeCalls().map(c => new URL(c.url).pathname)).toEqual([`/v1/accounts/${ACCT_A}`]);
    expect(world.payroll_staff[0].stripe_onboarding_complete).toBe(true);
  });

  it('gives an unfinished account a new onboarding link, for that account only', async () => {
    world.payroll_staff[0].stripe_onboarding_complete = false;
    const body = await (await check({ staffId: STAFF_A })).json();
    expect(body).toMatchObject({ onboardingComplete: false, onboardingUrl: `https://connect.stripe.test/${ACCT_A}` });
  });
});

describe('staff-payment: create_staff_account', () => {
  const create = (extra: Row, token = 'board-a') =>
    post(staffPayment, { action: 'create_staff_account', tenantId: TENANT_A, ...extra }, token);

  it('creates an account for the building\'s own staff member and records it on their row', async () => {
    const res = await create({ staffId: STAFF_A_NEW, staffName: 'Someone Else', returnUrl: 'https://evil.test/' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ stripeAccountId: 'acct_new', onboardingUrl: 'https://connect.stripe.test/acct_new' });

    const account = new URLSearchParams(stripeCalls('/v1/accounts')[0].body);
    expect(account.get('business_profile[name]')).toBe('Tony Russo');
    expect(account.get('metadata[tenant_id]')).toBe(TENANT_A);
    expect(world.payroll_staff[1]).toMatchObject({ stripe_account_id: 'acct_new', stripe_onboarding_complete: false });
    expect(stripeCalls('/v1/account_links')[0].body).not.toContain('evil.test');
  });

  it('refuses a staff member of another building, and a request that names none', async () => {
    expect((await create({ staffId: STAFF_B })).status).toBe(404);
    expect((await create({ staffName: 'Free Account' })).status).toBe(400);
    expectNothingDone();
  });

  it('does not create a second account for a staff member who has one', async () => {
    const res = await create({ staffId: STAFF_A });
    expect(await res.json()).toMatchObject({ stripeAccountId: ACCT_A });
    expect(stripeCalls('/v1/accounts')).toHaveLength(0);
    expect(writes()).toHaveLength(0);
  });
});
