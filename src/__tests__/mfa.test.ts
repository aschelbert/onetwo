import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { cleanCode, groupSecret, mfaRequiredForRole, mfaStep } from '@/lib/mfa';

describe('two-step sign-in: what the app asks for', () => {
  const base = { hasSession: true, currentLevel: 'aal1', nextLevel: 'aal1', signedIn: true, role: 'BOARD_MEMBER', hasAuthenticator: false };

  it('is required for board members and platform admins only', () => {
    expect(mfaRequiredForRole('BOARD_MEMBER')).toBe(true);
    expect(mfaRequiredForRole('PLATFORM_ADMIN')).toBe(true);
    expect(mfaRequiredForRole('RESIDENT')).toBe(false);
    expect(mfaRequiredForRole('STAFF')).toBe(false);
    expect(mfaRequiredForRole(null)).toBe(false);
  });

  it('asks nothing of someone who is signed out', () => {
    expect(mfaStep({ ...base, hasSession: false })).toBe('none');
  });

  it('asks for the code when the password has been given and an authenticator exists', () => {
    expect(mfaStep({ ...base, nextLevel: 'aal2', hasAuthenticator: true })).toBe('challenge');
    // Before the app knows who they are, and whatever their role
    expect(mfaStep({ ...base, nextLevel: 'aal2', hasAuthenticator: true, signedIn: false, role: null })).toBe('challenge');
    expect(mfaStep({ ...base, nextLevel: 'aal2', hasAuthenticator: true, role: 'RESIDENT' })).toBe('challenge');
  });

  it('lets a session through once the code has been given', () => {
    expect(mfaStep({ ...base, currentLevel: 'aal2', nextLevel: 'aal2', hasAuthenticator: true })).toBe('none');
  });

  it('makes a board member or platform admin without an authenticator set one up', () => {
    expect(mfaStep(base)).toBe('enroll');
    expect(mfaStep({ ...base, role: 'PLATFORM_ADMIN' })).toBe('enroll');
  });

  it('does not make residents or staff set one up', () => {
    expect(mfaStep({ ...base, role: 'RESIDENT' })).toBe('none');
    expect(mfaStep({ ...base, role: 'STAFF' })).toBe('none');
  });

  it('waits until the app knows who is signed in before asking for setup', () => {
    expect(mfaStep({ ...base, signedIn: false })).toBe('none');
  });

  it('tidies a typed or pasted code', () => {
    expect(cleanCode('123 456')).toBe('123456');
    expect(cleanCode('12-34-56-78')).toBe('123456');
    expect(cleanCode('abc')).toBe('');
  });

  it('shows the setup key in fours', () => {
    expect(groupSecret('ABCDEFGHIJ')).toBe('ABCD EFGH IJ');
  });
});

// The edge functions work with the service role, which the database rule
// does not reach, so they refuse a password-only session themselves.
describe('two-step sign-in: edge functions', () => {
  const SB = 'https://sb.test';
  const token = (claims: Record<string, unknown>) => `Bearer h.${btoa(JSON.stringify(claims)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.s`;
  const withCode = token({ sub: 'u1', aal: 'aal2' });
  const passwordOnly = token({ sub: 'u1', aal: 'aal1' });
  const enrolled = { id: 'u1', factors: [{ id: 'f1', status: 'verified', factor_type: 'totp' }] };
  const users: Record<string, unknown> = {};
  const realFetch = globalThis.fetch;
  // deno-flavoured source: loaded by path so the type-check leaves it alone
  let shared: {
    secondStepOwed: (user: unknown, req: Request) => boolean;
    secondStepResponse: () => Response;
    authUser: (req: Request) => Promise<{ id: string } | null>;
  };
  const folder = '_shared';

  beforeAll(async () => {
    vi.stubGlobal('Deno', { env: { get: (k: string) => ({ SUPABASE_URL: SB, SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' } as Record<string, string>)[k] }, serve: () => {} });
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const user = users[new Headers(init?.headers).get('Authorization') || ''];
      if (String(input) === `${SB}/auth/v1/user` && user) return new Response(JSON.stringify(user), { status: 200 });
      return new Response('{}', { status: 401 });
    }) as typeof fetch;
    shared = await import(`../../supabase/functions/${folder}/supabaseRest.ts`);
  });
  afterAll(() => { globalThis.fetch = realFetch; vi.unstubAllGlobals(); });

  const req = (auth: string) => new Request('https://fn.test/x', { method: 'POST', headers: { Authorization: auth } });

  it('refuses someone with an authenticator who gave only a password', async () => {
    users[passwordOnly] = enrolled;
    expect(shared.secondStepOwed(enrolled, req(passwordOnly))).toBe(true);
    expect(await shared.authUser(req(passwordOnly))).toBeNull();
    const res = shared.secondStepResponse();
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe('mfa_required');
  });

  it('serves them once the code has been given', async () => {
    users[withCode] = enrolled;
    expect(shared.secondStepOwed(enrolled, req(withCode))).toBe(false);
    expect((await shared.authUser(req(withCode)))?.id).toBe('u1');
  });

  it('serves someone who has no authenticator, or only a half-finished one', async () => {
    const plain = { id: 'u2' };
    const halfDone = { id: 'u3', factors: [{ id: 'f2', status: 'unverified' }] };
    users[passwordOnly] = plain;
    expect(shared.secondStepOwed(plain, req(passwordOnly))).toBe(false);
    expect(shared.secondStepOwed(halfDone, req(passwordOnly))).toBe(false);
    expect((await shared.authUser(req(passwordOnly)))?.id).toBe('u2');
  });

  it('treats a token it cannot read as password-only', () => {
    expect(shared.secondStepOwed(enrolled, req('Bearer not-a-token'))).toBe(true);
    expect(shared.secondStepOwed(enrolled, req(''))).toBe(true);
  });
});
