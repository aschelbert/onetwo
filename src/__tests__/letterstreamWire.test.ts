import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

// The LetterStream module is loaded with a stand-in Deno and network to check
// that what it sends and reads matches LetterStream's Integration API guide
// (November 25, 2026): the signature recipe, the HTTP POST fields and the XML
// answers. The hashes below were computed independently with the guide's own
// recipe, md5(base64(last 6 of t + key + first 6 of t)).

// Loaded by a computed path, like the other edge-function tests, so the app's
// type-check does not pull in a Deno file; hence the hand-written shape.
type Fields = Record<string, string>;
interface Ls {
  signature(apiKey: string, t: string): Promise<string>;
  uniqueId(): string;
  newDocId(): string;
  jobFields(input: unknown, docId: string): Fields;
  MAIL_TYPE: Fields;
  submitJob(creds: unknown, input: unknown): Promise<{ jobId: string; vendorJobId?: string; status?: string; cost?: number }>;
  verifyCredentials(creds: unknown): Promise<{ ok: boolean; reason?: string; reachable?: boolean }>;
  jobStatus(creds: unknown, docId: string): Promise<{ status: string; trackingNumber?: string }>;
  normalizeStatus(s: string): string;
}
let ls: Ls;
let sent: { url: string; form: FormData }[] = [];
let reply: { status: number; body: string } = { status: 200, body: '' };

const fakeFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  sent.push({ url: String(input), form: init?.body as FormData });
  return new Response(reply.body, { status: reply.status });
});

const creds = { apiId: 'ABC123', apiKey: 's3cretKey-ABC' };
const letter = {
  jobName: 'Late notice | Unit 4B',
  deliveryMethod: 'certified' as const,
  pdf: new Uint8Array([37, 80, 68, 70]),
  pdfFileName: 'notice.pdf',
  pageCount: 2,
  recipient: { name: 'Dana | Reyes', line1: '12 Maple Ct', line2: 'Unit 4B', city: 'Washington', state: 'dc', zip: '20001' },
  sender: { name: 'Maple Court', line1: '12 Maple Ct', city: 'Washington', state: 'DC', zip: '20001' },
  includeReturnEnvelope: false,
};

beforeAll(async () => {
  vi.stubGlobal('Deno', { env: { get: () => undefined } });
  vi.stubGlobal('fetch', fakeFetch);
  const name = 'letterstream';
  ls = await import(`../../supabase/functions/_shared/${name}.ts`);
});
afterAll(() => { vi.unstubAllGlobals(); });

describe('LetterStream wire format', () => {
  it('signs a request the way the guide does', async () => {
    expect(await ls.signature('s3cretKey-ABC', '17654321098765432')).toBe('52910ca0d70f1d5f60543e54df2b59b8');
    expect(await ls.signature('s3cretKey-ABC', '1765432109')).toBe('3a368a2694a4fe02c9c29ca8a7897d94');
  });

  it('makes a request id that is numeric, 10 to 18 digits, and a document id LetterStream accepts', () => {
    expect(ls.uniqueId()).toMatch(/^\d{10,18}$/);
    expect(ls.newDocId()).toMatch(/^[A-Z0-9]{8,20}$/);
    expect(ls.newDocId()).not.toBe(ls.newDocId());
  });

  it('builds the HTTP POST fields: pipe-delimited addresses, mail types, coversheet on', () => {
    const f = ls.jobFields(letter, 'DOC1');
    expect(f['to[]']).toBe('DOC1|Dana Reyes||12 Maple Ct|Unit 4B|Washington|DC|20001');
    expect(f.from).toBe('Maple Court||12 Maple Ct||Washington|DC|20001');
    expect(f.job).toBe('Late notice Unit 4B DOC1');
    expect(f).toMatchObject({ pages: '2', mailtype: 'certnoerr', coversheet: 'Y', duplex: 'N', ink: 'B', returnenv: 'N' });
    // Certified with a return receipt is LetterStream's plain "certified"; first class is "firstclass".
    expect(ls.MAIL_TYPE['certified-electronic-return-receipt']).toBe('certified');
    expect(ls.MAIL_TYPE['certified-return-receipt']).toBe('certified');
    expect(ls.MAIL_TYPE['first-class']).toBe('firstclass');
  });

  it('sends a letter to the v2 endpoint and reads the success answer', async () => {
    sent = [];
    reply = { status: 200, body: '<?xml version="1.0"?><messages id="ABC123"><message type="info"><code>-100</code><details>Success</details><batch>b1</batch><quantity>1</quantity><cost>6.14</cost><doc><id>1305794309</id><job>117001</job><cost>6.14</cost></doc></message></messages>' };
    const r = await ls.submitJob(creds, letter);
    expect(sent[0].url).toBe('https://api.letterstream.com/v2');
    const form = sent[0].form;
    const t = String(form.get('t'));
    expect(form.get('a')).toBe('ABC123');
    expect(form.get('h')).toBe(await ls.signature(creds.apiKey, t));
    expect(form.get('single_file')).toBeInstanceOf(Blob);
    expect(String(form.get('to[]'))).toContain(`${r.jobId}|Dana Reyes`);
    expect(r).toMatchObject({ vendorJobId: '117001', cost: 6.14 });
    expect(r.status).toBeUndefined();
  });

  it('treats -911 as a letter held for funds, and any other error as a refusal in LetterStream\'s words', async () => {
    reply = { status: 200, body: '<messages id="ABC123"><message type="error"><code>-911</code><details>Warning: Insufficient funding. Items will not be processed until additional funding is added to your account</details></message></messages>' };
    expect((await ls.submitJob(creds, letter)).status).toBe('awaiting-payment');
    reply = { status: 200, body: '<messages id="ABC123"><message type="error"><code>-300</code><details>Invalid zip code</details></message></messages>' };
    await expect(ls.submitJob(creds, letter)).rejects.toThrow('Invalid zip code');
  });

  it('checks credentials with the account-status call and explains a failed verification', async () => {
    sent = [];
    reply = { status: 200, body: 'AUTHOK 121126 08:14:38 <div>Balance: 25.00</div>' };
    expect((await ls.verifyCredentials(creds)).ok).toBe(true);
    expect(sent[0].form.get('accountstatus')).toBe('1');
    reply = { status: 200, body: 'IDOK 121126 08:14:48' };
    expect(await ls.verifyCredentials(creds)).toMatchObject({ ok: false, reachable: true, reason: expect.stringContaining('API key did not match') });
    reply = { status: 200, body: 'BAD 121126 08:14:56' };
    expect(await ls.verifyCredentials(creds)).toMatchObject({ ok: false, reason: 'The API ID is not valid' });
    reply = { status: 403, body: '<html>Forbidden: IP not whitelisted</html>' };
    expect(await ls.verifyCredentials(creds)).toMatchObject({ ok: false, reachable: true, reason: 'Forbidden: IP not whitelisted' });
  });

  it('asks for a letter\'s status by its document id', async () => {
    sent = [];
    reply = { status: 200, body: '<messages><message type="info"><status>Mailed</status><cert>9207190142980468301468</cert></message></messages>' };
    const s = await ls.jobStatus(creds, 'DOC1');
    expect(sent[0].form.get('docstatus')).toBe('DOC1');
    expect(s).toMatchObject({ status: 'Mailed', trackingNumber: '9207190142980468301468' });
    expect(ls.normalizeStatus(s.status)).toBe('mailed');
  });
});
