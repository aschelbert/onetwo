// supabase/functions/_shared/letterstream.ts
// The one place that speaks to LetterStream. Every call is made with the
// *building's* API ID and key, so the job lands in the building's own
// LetterStream account and LetterStream bills the building.
//
// Wire format: LetterStream's "Mail Fulfillment Integration API" guide dated
// November 25, 2026 (My Account → API Information in a LetterStream account).
//   • Every call is a multipart POST to the account's assigned endpoint with
//     a (API ID), t (a numeric id, 10-18 digits, accepted once) and
//     h = md5(base64(last 6 of t + API key + first 6 of t)).
//   • One letter goes out by the "HTTP POST" method (section IV.2): job, from,
//     to[], single_file, pages, mailtype, coversheet, duplex, ink, returnenv.
//     LetterStream caps that method at 50 transactions a day per account.
//   • Answers are XML: <message type="info|error"><code>…</code><details>…
//     Success is -100; -911 means the job is held until the account is funded.
//   • LetterStream only answers IP addresses on the account's whitelist (API
//     Information page), which needs a technical contact on the account first.
// The guide does not show the answers to accountstatus or docstatus, so those
// are read loosely here and LetterStream's own words are passed through.

export const LETTERSTREAM_API_URL = Deno.env.get("LETTERSTREAM_API_URL") || "https://api.letterstream.com/v2";
export const LETTERSTREAM_PORTAL_URL = Deno.env.get("LETTERSTREAM_PORTAL_URL") || "https://secure.letterstream.com/";
/** Where a board goes to open the building's own LetterStream account (our unique partner link). */
export const LETTERSTREAM_PARTNER_URL = Deno.env.get("LETTERSTREAM_PARTNER_URL") || "";
/**
 * LetterStream adds an address coversheet unless told the PDF already fits its
 * window envelopes. Ours is laid out for a #10 window but has not been through
 * LetterStream's PreFlight tool, so the coversheet stays on until it has.
 */
const COVERSHEET = (Deno.env.get("LETTERSTREAM_COVERSHEET") || "Y").toUpperCase() === "N" ? "N" : "Y";

export interface LetterStreamCredentials {
  apiId: string;
  apiKey: string;
}

export type DeliveryMethod = "first-class" | "certified" | "certified-return-receipt" | "certified-electronic-return-receipt";

/**
 * Our delivery methods → LetterStream mail types (guide section V).
 * LetterStream's "certified" always carries the Electronic Return Receipt and
 * "certnoerr" is certified without one; it has no mailed-back green card.
 */
export const MAIL_TYPE: Record<DeliveryMethod, string> = {
  "first-class": "firstclass",
  "certified": "certnoerr",
  "certified-return-receipt": "certified",
  "certified-electronic-return-receipt": "certified",
};

export interface Address {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  zip: string;
}

export interface SubmitJobInput {
  /** Human-readable label shown in the building's LetterStream dashboard. */
  jobName: string;
  deliveryMethod: DeliveryMethod;
  pdf: Uint8Array;
  pdfFileName: string;
  pageCount: number;
  recipient: Address;
  sender: Address;
  includeReturnEnvelope: boolean;
}

export interface SubmitJobResult {
  /** Our document id for the letter: what LetterStream's status and tracking calls are asked by. */
  jobId: string;
  /** LetterStream's own job number, when it gives one. */
  vendorJobId?: string;
  /** "awaiting-payment" when LetterStream is holding the job until the account is funded. */
  status?: string;
  /** What LetterStream said the letter costs, in dollars. */
  cost?: number;
  raw: unknown;
}

export interface JobStatusResult {
  jobId: string;
  status: string;
  trackingNumber?: string;
  mailedAt?: string;
  deliveredAt?: string;
  raw: unknown;
}

export class LetterStreamError extends Error {
  constructor(message: string, readonly httpStatus: number, readonly raw?: unknown, readonly code?: string) {
    super(message);
    this.name = "LetterStreamError";
  }
}

const enc = new TextEncoder();

async function md5Hex(input: string): Promise<string> {
  // WebCrypto has no MD5 in most runtimes; fall back to the pure implementation below.
  try {
    const buf = await crypto.subtle.digest("MD5", enc.encode(input));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return md5Pure(input);
  }
}

function base64(input: string): string {
  let bin = "";
  for (const b of enc.encode(input)) bin += String.fromCharCode(b);
  return btoa(bin);
}

/** A numeric id LetterStream accepts once: the millisecond clock plus four random digits (17 digits). */
export function uniqueId(now: number = Date.now()): string {
  return `${now}${String(Math.floor(Math.random() * 10000)).padStart(4, "0")}`;
}

/** Request signature (guide table 3.1): md5(base64(last 6 of t + API key + first 6 of t)). */
export async function signature(apiKey: string, t: string): Promise<string> {
  return await md5Hex(base64(`${t.slice(-6)}${apiKey}${t.slice(0, 6)}`));
}

/** Our id for one letter: alphanumeric, at most 20 characters, unique across the account's jobs. */
export function newDocId(now: number = Date.now()): string {
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(6))).map(b => (b % 36).toString(36)).join("");
  return `${now.toString(36)}${rand}`.toUpperCase().slice(0, 20);
}

/** One part of LetterStream's pipe-delimited address string: no pipes, no line breaks. */
const part = (s: string | undefined) => (s || "").replace(/[|\r\n]+/g, " ").replace(/\s+/g, " ").trim();

/** Sender: name_1|name_2|address_1|address_2|city|state|zip (guide table 4.2.2). */
export function fromString(a: Address): string {
  return [a.name, "", a.line1, a.line2, a.city, a.state.toUpperCase().slice(0, 2), a.zip].map(part).join("|");
}

/** Recipient: the sender layout with the document id in front. */
export function toString(docId: string, a: Address): string {
  return `${docId}|${fromString(a)}`;
}

/** The form fields for one letter by the HTTP POST method (guide table 4.2.1), without the file. */
export function jobFields(input: SubmitJobInput, docId: string): Record<string, string> {
  return {
    // The job name must be unique across the account, so the document id rides along.
    job: `${part(input.jobName).slice(0, 60)} ${docId}`.trim(),
    from: fromString(input.sender),
    "to[]": toString(docId, input.recipient),
    pages: String(input.pageCount),
    mailtype: MAIL_TYPE[input.deliveryMethod],
    coversheet: COVERSHEET,
    duplex: "N",
    ink: "B",
    returnenv: input.includeReturnEnvelope ? "Y" : "N",
  };
}

export interface ParsedReply {
  /** LetterStream's response code, e.g. "-100". */
  code: string | null;
  /** "info" or "error", from the message element. */
  type: string | null;
  details: string | null;
  /** The first document's LetterStream job number. */
  job: string | null;
  cost: number | null;
  /** The verification word LetterStream adds with debug on: AUTHOK, IDOK, DUP or BAD. */
  auth: "AUTHOK" | "IDOK" | "DUP" | "BAD" | null;
}

const tag = (xml: string, name: string): string | null => {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : null;
};

/** Read LetterStream's XML answer (guide table 4.3.1) and the debug verification word. */
export function parseReply(text: string): ParsedReply {
  const type = text.match(/<message\s+type=["']([a-z]+)["']/i)?.[1]?.toLowerCase() ?? null;
  const auth = (text.match(/\b(AUTHOK|IDOK|DUP|BAD)\b(?=\s+\d{6}\s+\d{2}:\d{2}:\d{2})/)?.[1] ?? text.match(/^\s*(AUTHOK|IDOK|DUP|BAD)\b/)?.[1] ?? null) as ParsedReply["auth"];
  const doc = text.match(/<doc>([\s\S]*?)<\/doc>/i)?.[1] ?? "";
  const cost = tag(text.replace(/<doc>[\s\S]*?<\/doc>/gi, ""), "cost") ?? tag(doc, "cost");
  return { code: tag(text, "code"), type, details: tag(text, "details"), job: tag(doc, "job"), cost: cost && !isNaN(Number(cost)) ? Number(cost) : null, auth };
}

const AUTH_FAILURE: Record<string, string> = {
  IDOK: "The API ID was found but the API key did not match it",
  BAD: "The API ID is not valid",
  DUP: "LetterStream had already seen this request id; try again",
};

/** The job is in the account but held until it is funded (guide table 4.3.1). */
const HELD_FOR_FUNDS = "-911";

async function call(creds: LetterStreamCredentials, fields: Record<string, string>, file?: { field: string; name: string; bytes: Uint8Array }): Promise<{ text: string; reply: ParsedReply }> {
  const t = uniqueId();
  const form = new FormData();
  for (const [k, v] of Object.entries({ a: creds.apiId, h: await signature(creds.apiKey, t), t, debug: "3", ...fields })) form.append(k, v);
  if (file) form.append(file.field, new Blob([file.bytes as BlobPart], { type: "application/pdf" }), file.name);

  let res: Response;
  try {
    res = await fetch(LETTERSTREAM_API_URL, { method: "POST", body: form });
  } catch (e) {
    throw new LetterStreamError(`LetterStream could not be reached: ${String(e)}`, 0);
  }
  const text = await res.text();
  const reply = parseReply(text);

  if (reply.auth && reply.auth !== "AUTHOK") throw new LetterStreamError(AUTH_FAILURE[reply.auth], res.status || 401, text, reply.auth);
  if (reply.type === "error" && reply.code !== HELD_FOR_FUNDS) {
    throw new LetterStreamError(reply.details || `LetterStream answered ${reply.code ?? res.status}`, res.ok ? 422 : res.status, text, reply.code ?? undefined);
  }
  if (!res.ok) {
    const words = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
    throw new LetterStreamError(words || `LetterStream answered ${res.status}`, res.status, text);
  }
  return { text, reply };
}

/**
 * Check that the building's credentials work, with the account-status call:
 * it is free and creates nothing in the account.
 */
export async function verifyCredentials(creds: LetterStreamCredentials): Promise<{ ok: true; raw: unknown } | { ok: false; reason: string; reachable: boolean }> {
  try {
    const { text } = await call(creds, { accountstatus: "1" });
    return { ok: true, raw: text };
  } catch (e) {
    if (e instanceof LetterStreamError) return { ok: false, reason: e.message, reachable: e.httpStatus !== 0 };
    return { ok: false, reason: String(e), reachable: false };
  }
}

/** Push one letter into the building's LetterStream account. It sits there until the building pays for it (or has a prepaid balance). */
export async function submitJob(creds: LetterStreamCredentials, input: SubmitJobInput): Promise<SubmitJobResult> {
  const docId = newDocId();
  const { text, reply } = await call(creds, jobFields(input, docId), { field: "single_file", name: input.pdfFileName, bytes: input.pdf });
  const held = reply.code === HELD_FOR_FUNDS;
  if (!held && reply.code !== "-100") {
    throw new LetterStreamError(reply.details || "LetterStream did not confirm the letter", 502, text, reply.code ?? undefined);
  }
  return { jobId: docId, vendorJobId: reply.job ?? undefined, status: held ? "awaiting-payment" : undefined, cost: reply.cost ?? undefined, raw: text };
}

/** Ask LetterStream where a letter stands, by the document id it was sent under. */
export async function jobStatus(creds: LetterStreamCredentials, docId: string): Promise<JobStatusResult> {
  const { text } = await call(creds, { docstatus: docId });
  const words = text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return {
    jobId: docId,
    status: tag(text, "status") ?? tag(text, "details") ?? (words.slice(0, 80) || "unknown"),
    // USPS certified numbers are 20 or 22 digits (guide, "USPS tracking numbers").
    trackingNumber: tag(text, "cert") ?? tag(text, "tracking") ?? words.match(/\b\d{22}\b|\b\d{20}\b/)?.[0] ?? undefined,
    raw: text,
  };
}

/** Map LetterStream's status words onto the app's MailStatus. Unknown words fall through unchanged. */
export function normalizeStatus(s: string): string {
  const w = s.toLowerCase();
  if (/await|unpaid|cart|payment|funding/.test(w)) return "awaiting-payment";
  if (/deliver/.test(w)) return "delivered";
  if (/return/.test(w)) return "returned";
  if (/transit/.test(w)) return "in-transit";
  if (/cancel|delet|fail|error|reject/.test(w)) return "failed";
  if (/mailed|complete/.test(w)) return "mailed";
  if (/production|processing|printing|proof/.test(w)) return "processing";
  if (/test|pending|received|submitted|queued/.test(w)) return "submitted";
  return w;
}

export function maskApiId(apiId: string): string {
  if (apiId.length <= 4) return "••••";
  return `${"•".repeat(Math.max(2, apiId.length - 4))}${apiId.slice(-4)}`;
}

// ─── Pure MD5 fallback (RFC 1321), only used where WebCrypto lacks MD5 ─────
function md5Pure(str: string): string {
  const bytes = enc.encode(str);
  const K = new Uint32Array(64);
  const S = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32);
  const padLen = (((bytes.length + 8) >> 6) + 1) << 6;
  const msg = new Uint8Array(padLen);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const bitLen = bytes.length * 8;
  new DataView(msg.buffer).setUint32(padLen - 8, bitLen >>> 0, true);
  new DataView(msg.buffer).setUint32(padLen - 4, Math.floor(bitLen / 2 ** 32), true);
  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  const M = new Uint32Array(16);
  const dv = new DataView(msg.buffer);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) M[i] = dv.getUint32(off + i * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  const out = new Uint8Array(16);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, a0, true); ov.setUint32(4, b0, true); ov.setUint32(8, c0, true); ov.setUint32(12, d0, true);
  return Array.from(out).map(b => b.toString(16).padStart(2, "0")).join("");
}
