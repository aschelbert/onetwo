// supabase/functions/refund-unit-payment/index.ts
// Zero dependencies — raw fetch to Stripe API + Supabase REST API
// Refunds a paid unit invoice: the Stripe refund, then the database function
// refund_unit_invoice posts the same entries the app posts (the charge was
// wrong: Dr income / Cr bank, anything still open cancelled, invoice void).

import { authenticatorMissing, callerMembership, recentCodeOwed, recentCodeResponse, recordAudit, secondStepOwed, secondStepResponse } from "../_shared/supabaseRest.ts";
import { guardOrigin } from "../_shared/origin.ts";
import { buildingStripeAccount } from "../_shared/stripeAccount.ts";

const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const STRIPE_KEY = Deno.env.get("STRIPE_SECRET_KEY") || "";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, baggage, sentry-trace",
};

async function sbQuery(method: string, table: string, params?: Record<string, string>, body?: unknown) {
  const url = new URL(`${SB_URL}/rest/v1/${table}`);
  if (params) for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers: Record<string, string> = {
    "apikey": SB_SERVICE_KEY,
    "Authorization": `Bearer ${SB_SERVICE_KEY}`,
    "Content-Type": "application/json",
    "Prefer": method === "POST" ? "return=representation" : "return=minimal",
  };
  if (method === "GET") headers["Accept"] = "application/vnd.pgrst.object+json";
  const res = await fetch(url.toString(), { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (method === "GET" || headers["Prefer"] === "return=representation") {
    return res.ok ? await res.json() : null;
  }
  return res.ok;
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(guardOrigin(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  try {
    // Auth: verify user via Supabase Auth API
    const auth = req.headers.get("Authorization") || "";
    const userRes = await fetch(`${SB_URL}/auth/v1/user`, {
      headers: { "Authorization": auth, "apikey": SB_ANON },
    });
    if (!userRes.ok) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    const user = await userRes.json();
    if (secondStepOwed(user, req)) return secondStepResponse();

    // Authz: confirm caller is a board_member
    const body = await req.json().catch(() => ({}));
    const tu = await callerMembership(user.id, body.tenantId);
    if (tu?.role !== "board_member") {
      return jsonResponse({ error: "Only board members can process refunds" }, 403);
    }
    const tenantId = tu.tenant_id;
    // Money leaving the building: the authenticator code must be fresh.
    if (authenticatorMissing(user)) return jsonResponse({ error: "Set up two-step sign-in before refunding a payment", code: "mfa_setup_required" }, 403);
    if (recentCodeOwed(user, req)) return recentCodeResponse();

    const { invoiceId, reason } = body;
    if (!invoiceId) {
      return jsonResponse({ error: "invoiceId is required" }, 400);
    }

    // Lookup invoice
    const invoice = await sbQuery("GET", "unit_invoices", {
      "id": `eq.${invoiceId}`,
      "tenant_id": `eq.${tenantId}`,
      "select": "id,tenant_id,unit_number,amount,paid_amount,status,type,stripe_payment_intent_id,stripe_checkout_session_id",
    });

    if (!invoice?.id) {
      return jsonResponse({ error: "Invoice not found" }, 404);
    }

    if (invoice.status === "void") {
      return jsonResponse({ error: "This invoice was already refunded or cancelled" }, 400);
    }
    if (invoice.status !== "paid" && !(invoice.paid_amount > 0)) {
      return jsonResponse({ error: `Nothing has been paid on this invoice (status '${invoice.status}'); void it instead of refunding` }, 400);
    }

    let stripeRefundId: string | null = null;

    // A payment taken through Stripe was a charge on the building's own account, so that is where it is
    // refunded. With no verified account there is nowhere to refund it from: nothing is called and
    // nothing is posted. A refund never goes out on ONE two's own account.
    if (invoice.stripe_payment_intent_id && STRIPE_KEY) {
      const stripeAccount = await buildingStripeAccount(tenantId);
      if (!stripeAccount) {
        return jsonResponse({ error: "This payment was taken online, and online payments are not on for this building now, so it cannot be refunded here. Reconnect Stripe under Funds, Online payments, or refund it from the association's Stripe dashboard.", code: "payments_not_connected" }, 409);
      }
      const refundParams = new URLSearchParams();
      refundParams.append("payment_intent", invoice.stripe_payment_intent_id);

      const stripeHeaders: Record<string, string> = {
        "Authorization": `Bearer ${STRIPE_KEY}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Stripe-Account": stripeAccount,
      };

      const refundRes = await fetch("https://api.stripe.com/v1/refunds", {
        method: "POST",
        headers: stripeHeaders,
        body: refundParams.toString(),
      });

      if (refundRes.ok) {
        const refund = await refundRes.json();
        stripeRefundId = refund.id;
        console.log("Stripe refund created:", stripeRefundId);
      } else {
        const errBody = await refundRes.text();
        console.error("Stripe refund error:", refundRes.status, errBody);
        return jsonResponse({ error: `Stripe refund failed: ${errBody.slice(0, 200)}` }, 500);
      }
    }

    // Post it: income reversed, cash returned, anything still open cancelled, invoice void.
    const rpcRes = await fetch(`${SB_URL}/rest/v1/rpc/refund_unit_invoice`, {
      method: "POST",
      headers: { "apikey": SB_SERVICE_KEY, "Authorization": `Bearer ${SB_SERVICE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_invoice_id: invoice.id, p_reason: reason || "Board-initiated refund", p_stripe_refund_id: stripeRefundId }),
    });
    if (!rpcRes.ok) {
      const err = await rpcRes.text();
      console.error("refund_unit_invoice failed:", err);
      return jsonResponse({ error: `The refund went out but could not be posted to the ledger: ${err.slice(0, 200)}`, stripeRefundId }, 500);
    }
    const posted = await rpcRes.json();
    await recordAudit(tenantId, user, tu.role, "payment.refunded", String(invoice.id), `Refunded ${posted?.refund_amount ?? invoice.amount}${reason ? `: ${reason}` : ""}`);

    return jsonResponse({
      success: true,
      invoiceId: invoice.id,
      refundAmount: posted?.refund_amount ?? invoice.amount,
      stripeRefundId,
      glEntryId: posted?.gl_entry_id ?? null,
    });

  } catch (err) {
    console.error("refund-unit-payment error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
}));
