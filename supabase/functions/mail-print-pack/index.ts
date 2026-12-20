// supabase/functions/mail-print-pack/index.ts
// The print pack of a letter the building prints and posts itself: the
// rendered PDF send-mail kept. The board, the property manager and the
// account owner may open it (action "link": a link that works for a few
// minutes) or email it to whoever posts the building's letters (action
// "email": to the named poster, or to an address given for this one letter).

import { PRINT_PACKS } from "../_shared/letterStorage.ts";
import { canManageMail, getMailRecord, saveMailRecord, validRecordId } from "../_shared/mailRecords.ts";
import { APP_LINK_SECONDS, emailPrintPack, isSelfPosted } from "../_shared/printPack.ts";
import { signLetterUrl } from "../_shared/letterStorage.ts";
import { authUser, cors, jsonResponse, callerMembership, restGetOne } from "../_shared/supabaseRest.ts";
import { guardOrigin } from "../_shared/origin.ts";

Deno.serve(guardOrigin(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const user = await authUser(req);
    if (!user) return jsonResponse({ error: "Unauthorized" }, 401);
    const body = await req.json().catch(() => ({}));
    const tu = await callerMembership(user.id, body.tenantId);
    if (!tu?.tenant_id) return jsonResponse({ error: "You are not a member of a building" }, 403);
    if (!canManageMail(tu)) return jsonResponse({ error: "Only the board and the property manager can open the building's letters" }, 403);
    const tenantId = tu.tenant_id;

    const record = validRecordId(body.recordId) ? await getMailRecord(tenantId, body.recordId) : null;
    if (!record) return jsonResponse({ error: "That letter is not on the building's record" }, 404);
    const path = typeof record.printPackPath === "string" ? record.printPackPath : "";
    // Only this building's own print packs, whatever the record says.
    if (!isSelfPosted(record.mailProvider) || !path.startsWith(`${tenantId}/${PRINT_PACKS}/`) || path.includes("..")) {
      return jsonResponse({ error: "This letter has no print pack" }, 400);
    }

    if (body.action === "email") {
      const acct = await restGetOne("mail_provider_accounts", { "tenant_id": `eq.${tenantId}`, "select": "poster_name,poster_email" });
      const typed = String(body.email || "").trim().toLowerCase().slice(0, 320);
      if (typed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) return jsonResponse({ error: "That email address doesn't look right" }, 400);
      const email = typed || acct?.poster_email;
      if (!email) return jsonResponse({ error: "Name who posts the building's letters, or give an address to send this one to" }, 400);
      const name = typed ? String(body.name || "").trim().slice(0, 120) || undefined : acct?.poster_name || undefined;
      const tenant = await restGetOne("tenants", { "id": `eq.${tenantId}`, "select": "name" });
      const sent = await emailPrintPack({
        to: { email, name }, buildingName: record.sender?.name || tenant?.name || "Your building", subject: record.subject || record.templateName || "Letter",
        recipientName: record.recipient?.name || "the recipient", deliveryMethod: record.deliveryMethod, path, askedBy: user.email || "The board",
      });
      if (!sent.ok) return jsonResponse({ error: sent.optedOut ? `${email} has email from ONE two turned off` : `The email could not be sent${sent.error ? `: ${sent.error}` : ""}` }, 502);
      const ts = new Date().toISOString();
      const saved = { ...record, printPackEmailedTo: name || email, statusHistory: [...(record.statusHistory ?? []), { status: record.status, timestamp: ts, source: "board", detail: `Print pack emailed to ${name || email}` }] };
      await saveMailRecord(tenantId, null, saved);
      return jsonResponse({ success: true, emailedTo: name || email, record: saved });
    }

    return jsonResponse({ success: true, url: await signLetterUrl(path, APP_LINK_SECONDS), expiresInSeconds: APP_LINK_SECONDS });
  } catch (err) {
    console.error("mail-print-pack error:", err);
    return jsonResponse({ error: "Internal server error", detail: String(err) }, 500);
  }
}));
