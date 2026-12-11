// supabase/functions/_shared/letterstreamCallback.ts
// Reads LetterStream's tracking push (API Information → API Callback Settings).
// Every four hours LetterStream posts four arguments: key, api_version,
// timestamp and json. json holds tracking line items, each with batch_id,
// job_id, doc_id, tracking_id, scan_date, scan_zip, scan_facility, scan_code
// and scan_status. With nothing new to say it posts a heartbeat instead.
// doc_id is the id we gave the letter when it was sent (mail_records.job_id).

export interface Scan {
  docId: string;
  trackingId: string | null;
  /** ISO time of the scan when LetterStream's date parses; else when we received it. */
  at: string;
  status: string;
  code: string | null;
  facility: string | null;
  zip: string | null;
}

const str = (v: unknown): string => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

/** The line items in a push, whether json is a list or wraps one. A heartbeat gives none. */
export function parsePush(json: string, receivedAt = new Date().toISOString()): Scan[] {
  let body: unknown;
  try { body = JSON.parse(json); } catch { return []; }
  const rows: unknown[] = Array.isArray(body)
    ? body
    : body && typeof body === "object"
      ? (Object.values(body as Record<string, unknown>).find(Array.isArray) as unknown[] | undefined) ?? [body]
      : [];
  const out: Scan[] = [];
  for (const r of rows.slice(0, 5000)) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const docId = str(o.doc_id);
    // Our own ids only: nothing that could reach into a query string.
    if (!/^[A-Za-z0-9]{1,20}$/.test(docId)) continue;
    const status = str(o.scan_status).slice(0, 200);
    const code = str(o.scan_code).slice(0, 20) || null;
    if (!status && !code) continue;
    const d = new Date(str(o.scan_date).replace(" ", "T"));
    out.push({
      docId,
      trackingId: /^\d{16,34}$/.test(str(o.tracking_id)) ? str(o.tracking_id) : null,
      at: Number.isNaN(d.getTime()) ? receivedAt : d.toISOString(),
      status,
      code,
      facility: str(o.scan_facility).slice(0, 120) || null,
      zip: str(o.scan_zip).slice(0, 10) || null,
    });
  }
  return out;
}

/** Where a USPS scan leaves the letter, in the app's words. */
export function scanStatus(s: Scan): "delivered" | "returned" | "in-transit" {
  const w = s.status.toLowerCase();
  if (/return|undeliverable|refused|unclaimed/.test(w)) return "returned";
  if (/deliver/.test(w) && !/out for|attempt|notice|available|not deliver|undeliver/.test(w)) return "delivered";
  return "in-transit";
}

// A letter that has been delivered or returned is not moved back by a late scan.
const RANK: Record<string, number> = { "awaiting-payment": 0, submitted: 1, processing: 2, mailed: 3, "in-transit": 4, delivered: 5, returned: 5 };

// deno-lint-ignore no-explicit-any
type Rec = Record<string, any>;

/** The record with these scans written on, or null when they add nothing new. */
export function applyScans<T extends Rec>(record: T, scans: Scan[]): T | null {
  const history: Rec[] = [...(record.statusHistory ?? [])];
  let status: string = record.status;
  let trackingNumber: string | undefined = record.trackingNumber || undefined;
  let deliveredAt: string | undefined = record.deliveredAt || undefined;
  let changed = false;
  for (const s of [...scans].sort((a, b) => a.at.localeCompare(b.at))) {
    const detail = `USPS: ${s.status || s.code}${s.facility ? `, ${s.facility}` : ""}${s.zip ? ` ${s.zip}` : ""}`;
    // The same scan is pushed again until LetterStream marks it sent.
    if (history.some((h) => h.source === "letterstream" && h.timestamp === s.at && h.detail === detail)) continue;
    const next = scanStatus(s);
    if ((RANK[next] ?? 0) >= (RANK[status] ?? 0)) status = next;
    history.push({ status: next, timestamp: s.at, source: "letterstream", detail });
    if (s.trackingId && !trackingNumber) trackingNumber = s.trackingId;
    if (next === "delivered" && !deliveredAt) deliveredAt = s.at;
    changed = true;
  }
  return changed ? { ...record, status, statusHistory: history, trackingNumber, deliveredAt } : null;
}
