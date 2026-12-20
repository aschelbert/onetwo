// supabase/functions/staff-payment/index.ts
// Stripe Express accounts for a building's staff, and transfers to them.
// Actions: create_staff_account, check_staff_status, process_payment
//
// Nothing in the request chooses where money goes or how much. The request
// names a staff record or a pay run by id; the caller must be a board member
// of the building it belongs to; the Stripe account comes from that building's
// payroll_staff row and the amount from its payroll_pay_runs row. This function
// is also the only writer of payroll_staff.stripe_account_id,
// payroll_staff.stripe_onboarding_complete and payroll_pay_runs.stripe_transfer_id
// (a trigger keeps signed-in users from changing them: see
// 20261224120000_staff_payout_columns.sql).
//
// WHERE THE MONEY COMES FROM: a transfer made here leaves the PLATFORM's Stripe
// balance, not the building's connected account. A board writes its own staff
// and pay runs, so the checks above stop one building reaching another's
// accounts but do not stop a building paying itself out of the platform's
// money. Until payouts are funded by the building, process_payment stays off:
// it answers 403 unless STAFF_PAYOUTS_ENABLED is "true" for the project.

import { authUser, cors, jsonResponse, membershipIn, restGetOne, restWrite } from "../_shared/supabaseRest.ts";

const STRIPE_KEY = Deno.env.get("STRIPE_SECRET_KEY") || "";
const SITE_URL = Deno.env.get("SITE_URL") || "https://app.getonetwo.com";
const PAYOUTS_ENABLED = Deno.env.get("STAFF_PAYOUTS_ENABLED") === "true";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const STRIPE_ACCOUNT = /^acct_[A-Za-z0-9]+$/;
const RETURN_URL = `${SITE_URL}/association-team?tab=payroll`;

function stripe(path: string, params?: Record<string, string>, idempotencyKey?: string): Promise<Response> {
  const headers: Record<string, string> = { "Authorization": `Bearer ${STRIPE_KEY}` };
  if (params) headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  return fetch(`https://api.stripe.com/v1/${path}`, {
    method: params ? "POST" : "GET",
    headers,
    body: params ? new URLSearchParams(params).toString() : undefined,
  });
}

async function onboardingLink(account: string): Promise<string | null> {
  const res = await stripe("account_links", { account, refresh_url: RETURN_URL, return_url: RETURN_URL, type: "account_onboarding" });
  if (!res.ok) {
    console.error("Staff account link creation failed:", await res.text());
    return null;
  }
  return (await res.json()).url || null;
}

/** A staff record of this building, or null: never another building's. */
function staffOf(tenantId: string, staffId: string) {
  return restGetOne("payroll_staff", {
    "id": `eq.${staffId}`,
    "tenant_id": `eq.${tenantId}`,
    "select": "id,name,stripe_account_id,stripe_onboarding_complete",
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  try {
    const user = await authUser(req);
    if (!user?.id) return jsonResponse({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const { action } = body;

    // Which building, and may they run its payroll? Board members only, the
    // same people the payroll tables let write.
    if (body.tenantId !== undefined && body.tenantId !== null && !isUuid(body.tenantId)) {
      return jsonResponse({ error: "Invalid tenantId" }, 400);
    }
    const tu = await membershipIn(user.id, body.tenantId || undefined);
    if (tu?.role !== "board_member") {
      return jsonResponse({ error: "Only board members can manage staff payments" }, 403);
    }
    const tenantId = tu.tenant_id;

    // ═══ ACTION: create_staff_account ═══
    // Creates a Stripe Express account for one of the building's staff, records
    // it on the staff row, and answers with an onboarding link.
    if (action === "create_staff_account") {
      if (!isUuid(body.staffId)) return jsonResponse({ error: "staffId is required" }, 400);
      const staff = await staffOf(tenantId, body.staffId);
      if (!staff) return jsonResponse({ error: "Staff member not found" }, 404);

      let stripeAccountId: string = staff.stripe_account_id || "";
      if (!stripeAccountId) {
        const params: Record<string, string> = {
          "type": "express",
          "metadata[tenant_id]": tenantId,
          "metadata[staff_id]": staff.id,
        };
        if (staff.name) params["business_profile[name]"] = staff.name;
        const acctRes = await stripe("accounts", params, `staff-account-${staff.id}`);
        if (!acctRes.ok) {
          console.error("Stripe staff account creation failed:", await acctRes.text());
          return jsonResponse({ error: "Failed to create Stripe account" }, 500);
        }
        stripeAccountId = (await acctRes.json()).id;
        const saved = await restWrite(
          "PATCH",
          `payroll_staff?id=eq.${staff.id}&tenant_id=eq.${tenantId}&stripe_account_id=is.null`,
          { stripe_account_id: stripeAccountId, stripe_onboarding_complete: false, updated_at: new Date().toISOString() },
        );
        if (!saved) return jsonResponse({ error: "Failed to record Stripe account" }, 500);
      }

      const onboardingUrl = await onboardingLink(stripeAccountId);
      if (!onboardingUrl) return jsonResponse({ error: "Failed to create onboarding link" }, 500);
      return jsonResponse({ success: true, stripeAccountId, onboardingUrl });
    }

    // ═══ ACTION: check_staff_status ═══
    // Asks Stripe whether a staff member's account can receive payouts, and
    // records the answer. The account is the one on the staff row.
    if (action === "check_staff_status") {
      if (!isUuid(body.staffId)) return jsonResponse({ error: "staffId is required" }, 400);
      const staff = await staffOf(tenantId, body.staffId);
      if (!staff) return jsonResponse({ error: "Staff member not found" }, 404);
      const stripeAccountId: string = staff.stripe_account_id || "";
      if (!STRIPE_ACCOUNT.test(stripeAccountId)) return jsonResponse({ error: "Staff member has no Stripe account" }, 409);

      const acctRes = await stripe(`accounts/${stripeAccountId}`);
      if (!acctRes.ok) {
        console.error("Stripe staff account lookup failed for:", stripeAccountId);
        return jsonResponse({ error: "Stripe account not found" }, 404);
      }
      const account = await acctRes.json();
      const payoutsEnabled = !!account.payouts_enabled;
      const detailsSubmitted = !!account.details_submitted;
      const onboardingComplete = payoutsEnabled && detailsSubmitted;

      if (onboardingComplete !== !!staff.stripe_onboarding_complete) {
        await restWrite(
          "PATCH",
          `payroll_staff?id=eq.${staff.id}&tenant_id=eq.${tenantId}`,
          { stripe_onboarding_complete: onboardingComplete, updated_at: new Date().toISOString() },
        );
      }

      const onboardingUrl = onboardingComplete ? null : await onboardingLink(stripeAccountId);
      return jsonResponse({ success: true, stripeAccountId, onboardingComplete, payoutsEnabled, detailsSubmitted, onboardingUrl });
    }

    // ═══ ACTION: process_payment ═══
    // Pays one of the building's pay runs: its net pay, to its staff member's
    // recorded account, once.
    if (action === "process_payment") {
      if (!PAYOUTS_ENABLED) {
        return jsonResponse({ error: "Paying staff through Stripe is not available yet. Record the payment as manual.", code: "payouts_disabled" }, 403);
      }
      if (!isUuid(body.payRunId)) return jsonResponse({ error: "payRunId is required" }, 400);

      const run = await restGetOne("payroll_pay_runs", {
        "id": `eq.${body.payRunId}`,
        "tenant_id": `eq.${tenantId}`,
        "select": "id,staff_id,net_pay,status,stripe_transfer_id,period_start,period_end",
      });
      if (!run) return jsonResponse({ error: "Pay run not found" }, 404);
      if (run.stripe_transfer_id || run.status === "paid") {
        return jsonResponse({ error: "This pay run has already been paid", transferId: run.stripe_transfer_id || null }, 409);
      }

      const cents = Math.round(Number(run.net_pay) * 100);
      if (!Number.isFinite(cents) || cents <= 0) return jsonResponse({ error: "Pay run has nothing to pay" }, 409);
      // A caller that states an amount must mean the pay run's.
      if (body.amount !== undefined && body.amount !== null && Math.round(Number(body.amount) * 100) !== cents) {
        return jsonResponse({ error: "Amount does not match the pay run" }, 409);
      }

      const staff = await staffOf(tenantId, run.staff_id);
      const destination: string = staff?.stripe_account_id || "";
      if (!staff || !STRIPE_ACCOUNT.test(destination) || !staff.stripe_onboarding_complete) {
        return jsonResponse({ error: "Staff member has not finished connecting Stripe" }, 409);
      }
      // A caller that names an account must mean the staff member's.
      if (body.stripeAccountId !== undefined && body.stripeAccountId !== null && body.stripeAccountId !== destination) {
        return jsonResponse({ error: "Account does not match the pay run's staff member" }, 403);
      }

      // Funded from the platform balance: see the note at the top of this file.
      const transferRes = await stripe("transfers", {
        "destination": destination,
        "amount": String(cents),
        "currency": "usd",
        "transfer_group": `pay_run_${run.id}`,
        "metadata[tenant_id]": tenantId,
        "metadata[pay_run_id]": run.id,
        "metadata[staff_id]": staff.id,
        "metadata[staff_name]": String(staff.name || ""),
        "metadata[period_start]": String(run.period_start || ""),
        "metadata[period_end]": String(run.period_end || ""),
      }, `staff-pay-run-${run.id}`);
      if (!transferRes.ok) {
        console.error("Stripe transfer failed:", await transferRes.text());
        return jsonResponse({ error: "Failed to process transfer" }, 500);
      }
      const transfer = await transferRes.json();

      const recorded = await restWrite(
        "PATCH",
        `payroll_pay_runs?id=eq.${run.id}&tenant_id=eq.${tenantId}`,
        {
          stripe_transfer_id: transfer.id,
          status: "paid",
          payment_method: "stripe",
          paid_date: new Date().toISOString().slice(0, 10),
          updated_at: new Date().toISOString(),
        },
      );
      if (!recorded) console.error("Transfer made but not recorded:", transfer.id, "pay run", run.id);

      return jsonResponse({ success: true, transferId: transfer.id, amount: cents / 100, recorded });
    }

    return jsonResponse({ error: "Invalid action. Use: create_staff_account, check_staff_status, process_payment" }, 400);
  } catch (err) {
    console.error("staff-payment error:", err);
    return jsonResponse({ error: "Something went wrong" }, 500);
  }
});
