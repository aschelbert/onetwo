// supabase/functions/letterstream-callback/index.ts
// Receives LetterStream's tracking push and writes each USPS scan onto the
// building's record of the letter (mail_records), so certified mail shows
// where it is without anyone asking.
//
// LetterStream carries no Supabase sign-in: the proof is the authentication
// string set on its API Callback Settings page, which arrives as `key` and
// must equal the LETTERSTREAM_CALLBACK_KEY secret. LetterStream expects a 200
// with {"success":true} once the data is in.

import { applyScans, parsePush, type Scan } from "../_shared/letterstreamCallback.ts";
import { saveMailRecord } from "../_shared/mailRecords.ts";
import { restGetOne } from "../_shared/supabaseRest.ts";
import { guardOrigin } from "../_shared/origin.ts";

const answer = (success: boolean, reason: string, status = 200) =>
  new Response(JSON.stringify({ success, reason }), { status, headers: { "Content-Type": "application/json" } });

async function sameString(a: string, b: string): Promise<boolean> {
  const h = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = [await h(a), await h(b)];
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

Deno.serve(guardOrigin(async (req) => {
  if (req.method !== "POST") return answer(false, "POST only", 405);
  const expected = Deno.env.get("LETTERSTREAM_CALLBACK_KEY") || "";
  if (expected.length < 16) return answer(false, "Callback is not set up", 503);

  let form: FormData;
  try { form = await req.formData(); } catch { return answer(false, "Expected POST arguments", 400); }
  const key = form.get("key");
  if (typeof key !== "string" || !(await sameString(key, expected))) return answer(false, "Bad key", 401);

  try {
    const json = form.get("json");
    const scans = typeof json === "string" ? parsePush(json) : [];
    if (!scans.length) return answer(true, "Received heartbeat");

    const byDoc = new Map<string, Scan[]>();
    for (const s of scans) byDoc.set(s.docId, [...(byDoc.get(s.docId) ?? []), s]);

    let updated = 0, unknown = 0;
    for (const [docId, list] of byDoc) {
      const row = await restGetOne("mail_records", { "provider": "eq.letterstream", "job_id": `eq.${docId}`, "select": "tenant_id,id,data" });
      if (!row?.data) { unknown++; continue; }
      const next = applyScans({ ...row.data, id: row.id }, list);
      if (!next) continue;
      if (!(await saveMailRecord(row.tenant_id, null, next))) throw new Error(`Could not save letter ${row.id}`);
      updated++;
    }
    console.log(`letterstream-callback: ${scans.length} scans, ${updated} letters updated, ${unknown} not ours`);
    return answer(true, "Received data");
  } catch (err) {
    // Not marked received, so LetterStream sends the same data again.
    console.error("letterstream-callback error:", err);
    return answer(false, "Could not store data", 500);
  }
}));
