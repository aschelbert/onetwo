// supabase/functions/chargebee-webhook/index.ts
// Processes Chargebee webhook events for subscription lifecycle.
// Zero dependencies -- raw fetch to Supabase REST API.

import { reportSignupConversion } from "../_shared/openaiAds.ts";
import { ADDON_MONTHLY, PLAN_MONTHLY as PLAN_DOLLARS } from "../_shared/checkoutPricing.ts";
import { guardOrigin } from "../_shared/origin.ts";

const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
// Trimmed: a secret pasted with a trailing space or line break would
// otherwise never match what Chargebee sends.
const WEBHOOK_USER = (Deno.env.get("CHARGEBEE_WEBHOOK_USER") || "").trim();
const WEBHOOK_PASS = (Deno.env.get("CHARGEBEE_WEBHOOK_PASS") || "").trim();

/**
 * Why a delivery's credentials were refused, for the function log. Says which
 * part is wrong and never what either value is.
 */
function authFailureReason(authHeader: string): string {
  if (!authHeader) return "no Authorization header: basic authentication is not turned on for this webhook in Chargebee";
  if (!authHeader.startsWith("Basic ")) return "the Authorization header is not Basic authentication";
  let decoded = "";
  try { decoded = atob(authHeader.slice(6).trim()); } catch { return "the Basic credentials are not valid base64"; }
  const colon = decoded.indexOf(":");
  if (colon < 0) return "the Basic credentials have no password part";
  const user = decoded.slice(0, colon);
  const pass = decoded.slice(colon + 1);
  const userOk = user === WEBHOOK_USER;
  const passOk = pass === WEBHOOK_PASS;
  if (!userOk && pass === WEBHOOK_USER && user === WEBHOOK_PASS) return "the username and password are swapped";
  if (!userOk && user.trim() === WEBHOOK_USER) return "the username Chargebee sends has a space or line break around it";
  if (!passOk && pass.trim() === WEBHOOK_PASS) return "the password Chargebee sends has a space or line break around it";
  if (!userOk && !passOk) return "neither the username nor the password matches CHARGEBEE_WEBHOOK_USER / CHARGEBEE_WEBHOOK_PASS";
  if (!userOk) return "the password matches but the username does not match CHARGEBEE_WEBHOOK_USER";
  return "the username matches but the password does not match CHARGEBEE_WEBHOOK_PASS";
}

const GOVOPS_URL = Deno.env.get("GOVOPS_SUPABASE_URL") || "";
const GOVOPS_SERVICE_KEY = Deno.env.get("GOVOPS_SUPABASE_SERVICE_ROLE_KEY") || "";

// ── Supabase REST helpers (service role bypasses RLS) ──

async function sbQuery(
  method: string,
  table: string,
  params?: Record<string, string>,
  // deno-lint-ignore no-explicit-any
  body?: any,
) {
  const url = new URL(`${SB_URL}/rest/v1/${table}`);
  if (params)
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers: Record<string, string> = {
    apikey: SB_SERVICE_KEY,
    Authorization: `Bearer ${SB_SERVICE_KEY}`,
    "Content-Type": "application/json",
    Prefer: method === "POST" ? "return=representation" : "return=minimal",
  };
  if (method === "GET") headers["Accept"] = "application/vnd.pgrst.object+json";
  const res = await fetch(url.toString(), {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (method === "GET" || headers["Prefer"] === "return=representation") {
    return res.ok ? await res.json() : null;
  }
  return res.ok;
}

async function sbRpc(fn: string, args: Record<string, unknown>) {
  const res = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: SB_SERVICE_KEY,
      Authorization: `Bearer ${SB_SERVICE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`RPC ${fn} failed: ${err}`);
  }
  return await res.json();
}

// ── Price-ID parsing helpers ──

type PlanId = "self_managed" | "facilities";
type Interval = "monthly" | "annual";

interface ParsedSubscription {
  plan: PlanId;
  interval: Interval;
  onCall: boolean;
  pmSeat: boolean;
  monthlyRate: number;
}

// Prices in cents
const PLAN_MONTHLY: Record<PlanId, number> = {
  self_managed: PLAN_DOLLARS.self_managed * 100,
  facilities: PLAN_DOLLARS.facilities * 100,
};
const ON_CALL_MONTHLY: Record<PlanId, number> = {
  self_managed: ADDON_MONTHLY.on_call.self_managed * 100,
  facilities: ADDON_MONTHLY.on_call.facilities * 100,
};
const PM_SEAT_MONTHLY: Record<PlanId, number> = {
  self_managed: ADDON_MONTHLY.pm_seat.self_managed * 100,
  facilities: ADDON_MONTHLY.pm_seat.facilities * 100,
};

function parseSubscriptionItems(
  // deno-lint-ignore no-explicit-any
  items: any[],
): ParsedSubscription {
  let plan: PlanId = "self_managed";
  let interval: Interval = "monthly";
  let onCall = false;
  let pmSeat = false;

  for (const item of items) {
    const priceId: string = item.item_price_id || "";

    // Plan detection (Chargebee PC 2.0 item price IDs)
    // Legacy IDs: "Compliance-Pro-*", "Plus-Facilities-*" (with "Yearly" for annual)
    // Current IDs: "Self-Managed-USD-*", "Facilities-USD-*" (with "Annual" for annual)
    if (priceId.startsWith("Compliance-Pro") || priceId.startsWith("Self-Managed")) {
      plan = "self_managed";
      interval = (priceId.includes("Yearly") || priceId.includes("Annual")) ? "annual" : "monthly";
    } else if (priceId.startsWith("Plus-Facilities") || priceId.startsWith("Facilities")) {
      plan = "facilities";
      interval = (priceId.includes("Yearly") || priceId.includes("Annual")) ? "annual" : "monthly";
    }

    // On Call detection — legacy "On-Call-*", current "OnCall-*"
    if (priceId.startsWith("On-Call") || priceId.startsWith("OnCall")) {
      onCall = true;
    }

    // PM Seat detection
    if (priceId.startsWith("PM-Seat")) {
      pmSeat = true;
    }
  }

  let monthlyRate = PLAN_MONTHLY[plan];
  if (onCall) monthlyRate += ON_CALL_MONTHLY[plan];
  if (pmSeat) monthlyRate += PM_SEAT_MONTHLY[plan];

  return { plan, interval, onCall, pmSeat, monthlyRate };
}

// Map Chargebee status to local status
function mapStatus(cbStatus: string): string {
  const m: Record<string, string> = {
    in_trial: "trialing",
    active: "active",
    cancelled: "canceled",
    non_renewing: "active",
    paused: "past_due",
  };
  return m[cbStatus] || cbStatus;
}

// ── Sync to admin console (govops) ──

async function syncGovopsStatus(tenantId: string, fields: Record<string, unknown>) {
  if (!GOVOPS_URL || !GOVOPS_SERVICE_KEY) return;
  try {
    await fetch(`${GOVOPS_URL}/rest/v1/tenancies?id=eq.${tenantId}`, {
      method: "PATCH",
      headers: {
        apikey: GOVOPS_SERVICE_KEY,
        Authorization: `Bearer ${GOVOPS_SERVICE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(fields),
    });
  } catch (e) {
    console.error("Govops sync error:", e);
  }
}

/**
 * Create the building's row in the admin console. The console lists
 * `tenancies` from its own database, and syncGovopsStatus only updates a row
 * that already exists, so without this a new signup never shows up there.
 * An upsert, so a redelivered event leaves one row.
 */
async function createGovopsTenancy(tenancy: {
  id: string;
  name: string;
  subdomain: string;
  // deno-lint-ignore no-explicit-any
  address: any;
  totalUnits: number;
  plan: PlanId;
  interval: Interval;
  trialEndsAt: string | null;
}) {
  if (!GOVOPS_URL || !GOVOPS_SERVICE_KEY) {
    console.log("Govops sync not configured, tenancy not added to the admin console");
    return;
  }
  const addr = tenancy.address || {};
  try {
    const res = await fetch(`${GOVOPS_URL}/rest/v1/tenancies?on_conflict=id`, {
      method: "POST",
      headers: {
        apikey: GOVOPS_SERVICE_KEY,
        Authorization: `Bearer ${GOVOPS_SERVICE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        id: tenancy.id,
        name: tenancy.name,
        slug: tenancy.subdomain,
        address: addr.street || "",
        city: addr.city || "",
        state: addr.state || "",
        zip: addr.zip || "",
        units: tenancy.totalUnits,
        subscription_id: tenancy.plan === "facilities" ? "plus-facilities" : "self-managed",
        status: "trial",
        billing_cycle: tenancy.interval === "annual" ? "yearly" : "monthly",
        trial_ends_at: tenancy.trialEndsAt,
        board_members: 1,
      }),
    });
    if (!res.ok) console.error(`Govops tenancy create failed: ${res.status} ${await res.text()}`);
  } catch (e) {
    console.error("Govops tenancy create error:", e);
  }
}

// ── Update webhook event status ──

async function markEvent(eventId: string, status: string, errorMessage?: string) {
  // deno-lint-ignore no-explicit-any
  const body: any = { status, processed_at: new Date().toISOString() };
  if (errorMessage) body.error_message = errorMessage;
  await sbQuery("PATCH", `chargebee_webhook_events?event_id=eq.${eventId}`, {}, body);
}

Deno.serve(guardOrigin(async (req) => {
  // ── Basic auth check ──
  const authHeader = req.headers.get("Authorization") || "";
  if (WEBHOOK_USER && WEBHOOK_PASS) {
    const expected = "Basic " + btoa(`${WEBHOOK_USER}:${WEBHOOK_PASS}`);
    if (authHeader !== expected) {
      console.warn(`chargebee-webhook: refused a delivery, ${authFailureReason(authHeader)}`);
      // The challenge header matters: a client that only sends its
      // credentials once asked for them never would without it.
      return new Response("Unauthorized", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="chargebee-webhook"' },
      });
    }
  }

  // deno-lint-ignore no-explicit-any
  let event: any;
  try {
    event = await req.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const eventId: string = event.id || "";
  const eventType: string = event.event_type || "";

  if (!eventId || !eventType) {
    return new Response("Missing event id or type", { status: 400 });
  }

  console.log(`Chargebee event: ${eventType} (${eventId})`);

  // ── Idempotency: insert event record (conflict = already processed) ──
  const insertRes = await fetch(`${SB_URL}/rest/v1/chargebee_webhook_events`, {
    method: "POST",
    headers: {
      apikey: SB_SERVICE_KEY,
      Authorization: `Bearer ${SB_SERVICE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      event_id: eventId,
      event_type: eventType,
      status: "processing",
      payload: event,
    }),
  });

  if (insertRes.status === 409) {
    // Check if the previous attempt succeeded — only skip if so
    const prev = await sbQuery("GET", "chargebee_webhook_events", {
      event_id: `eq.${eventId}`,
      select: "status",
    });
    if (prev?.status === "success") {
      console.log(`Event ${eventId} already processed successfully, skipping`);
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    // Previous attempt failed — delete old record and re-process
    console.log(`Event ${eventId} previously failed, retrying`);
    await fetch(`${SB_URL}/rest/v1/chargebee_webhook_events?event_id=eq.${eventId}`, {
      method: "DELETE",
      headers: {
        apikey: SB_SERVICE_KEY,
        Authorization: `Bearer ${SB_SERVICE_KEY}`,
      },
    });
    // Re-insert as processing
    await fetch(`${SB_URL}/rest/v1/chargebee_webhook_events`, {
      method: "POST",
      headers: {
        apikey: SB_SERVICE_KEY,
        Authorization: `Bearer ${SB_SERVICE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        event_id: eventId,
        event_type: eventType,
        status: "processing",
        payload: event,
      }),
    });
  }
  if (!insertRes.ok) {
    console.error("Failed to insert webhook event:", await insertRes.text());
    // Process anyway to avoid losing events
  }

  try {
    const content = event.content || {};
    const subscription = content.subscription || {};
    const customer = content.customer || {};
    const subscriptionItems = subscription.subscription_items || [];
    const cfTenantId: string | undefined = subscription.cf_tenent_id || subscription.cf_tenant_id;
    const cfTenantPending: string | undefined = subscription.cf_tenant_pending;

    switch (eventType) {
      // ═══ SUBSCRIPTION CREATED ═══
      case "subscription_created": {
        const parsed = parseSubscriptionItems(subscriptionItems);

        if (cfTenantId && cfTenantId !== "pending") {
          // ── Existing tenant: link subscription ──
          console.log(`Linking subscription to tenant ${cfTenantId}`);

          await sbRpc("link_chargebee_subscription", {
            p_tenant_id: cfTenantId,
            p_customer_id: customer.id || null,
            p_subscription_id: subscription.id,
            p_plan: parsed.plan,
            p_on_call: parsed.onCall,
            p_pm_seat: parsed.pmSeat,
            p_interval: parsed.interval,
            p_status: subscription.status || "active",
            p_trial_ends_at: subscription.trial_end
              ? new Date(subscription.trial_end * 1000).toISOString()
              : null,
            p_period_start: subscription.current_term_start
              ? new Date(subscription.current_term_start * 1000).toISOString()
              : null,
            p_period_end: subscription.current_term_end
              ? new Date(subscription.current_term_end * 1000).toISOString()
              : null,
          });

          // Update event with tenant_id
          await sbQuery(
            "PATCH",
            `chargebee_webhook_events?event_id=eq.${eventId}`,
            {},
            { tenant_id: cfTenantId },
          );

          await syncGovopsStatus(cfTenantId, {
            status: subscription.status === "in_trial" ? "trial" : "active",
          });
        } else {
          // ── New building: look up pending checkout data from Supabase ──
          const customerId = customer.id || "";
          const pendingRow = customerId
            ? await sbQuery("GET", "pending_checkouts", {
                chargebee_customer_id: `eq.${customerId}`,
                select: "id,payload",
                order: "created_at.desc",
                // Newest wins if a retried checkout left more than one row;
                // a single-object read of several rows would fail outright.
                limit: "1",
              })
            : null;

          // Also check cf_tenant_pending as fallback
          let pending = pendingRow?.payload || null;
          if (!pending && cfTenantPending) {
            try {
              pending = JSON.parse(cfTenantPending);
            } catch {
              // ignore parse errors
            }
          }

          if (!pending) {
            console.log(`subscription_created: no pending checkout data for customer ${customerId}, skipping`);
            break;
          }

          // Clean up this customer's pending_checkouts rows
          if (pendingRow?.id) {
            await fetch(`${SB_URL}/rest/v1/pending_checkouts?chargebee_customer_id=eq.${encodeURIComponent(customerId)}`, {
              method: "DELETE",
              headers: {
                apikey: SB_SERVICE_KEY,
                Authorization: `Bearer ${SB_SERVICE_KEY}`,
              },
            });
          }

          console.log(`Provisioning new tenant: ${pending.name}`);

          const result = await sbRpc("provision_tenant", {
            p_name: pending.name,
            p_address: pending.address || {},
            p_total_units: pending.totalUnits || 0,
            p_year_built: null,
            p_plan: pending.plan || parsed.plan,
            p_contact_name: pending.contactName || "",
            p_contact_email: pending.contactEmail || "",
            p_contact_phone: "",
            p_user_id: pending.userId,
            p_on_call: parsed.onCall,
            p_pm_seat: parsed.pmSeat,
            p_billing_interval: parsed.interval,
            p_chargebee_customer_id: customer.id || null,
            p_chargebee_subscription_id: subscription.id || null,
            p_board_title: pending.boardTitle || "President",
            p_subdomain: pending.subdomain || null,
            // HO-18 extended fields
            p_role: pending.role || "board_member",
            p_role_key: pending.roleKey || null,
            p_first_name: pending.firstName || null,
            p_last_name: pending.lastName || null,
            p_mar_address_id: pending.marAddressId || null,
            p_ssl: pending.ssl || null,
            p_ward: pending.ward || null,
            p_address_flag: pending.addressFlag || null,
            // Building id reserved at checkout (the customer is cb_tenant_<id>).
            // Absent on checkouts started before per-building customers.
            ...(pending.tenantId ? { p_tenant_id: pending.tenantId } : {}),
          });

          console.log("Provisioned:", JSON.stringify(result));

          // Update event with tenant_id
          if (result?.tenant_id) {
            await sbQuery(
              "PATCH",
              `chargebee_webhook_events?event_id=eq.${eventId}`,
              {},
              { tenant_id: result.tenant_id },
            );

            // provision_tenant works the monthly rate out from its own
            // price table. Record the rate of the items Chargebee actually
            // holds, so the building's subscription shows what it is billed.
            await sbQuery("PATCH", "subscriptions", { tenant_id: `eq.${result.tenant_id}` }, {
              monthly_rate: parsed.monthlyRate,
            }).catch(() => false);

            // The one-page signup no longer asks which board seat the person
            // holds; provision_tenant would record them as President. Leave
            // the seat unset instead (a null board_title means "not confirmed
            // yet"), so My Account asks them to confirm it.
            if (pending.seatUnconfirmed === true && pending.userId) {
              await sbQuery("PATCH", "tenant_users", {
                tenant_id: `eq.${result.tenant_id}`,
                user_id: `eq.${pending.userId}`,
              }, { board_title: null, role_key: null }).catch(() => false);
              await sbQuery("DELETE", "board_members", {
                tenant_id: `eq.${result.tenant_id}`,
                email: `eq.${pending.contactEmail || ""}`,
              }).catch(() => false);
            }

            // Record which ad sent this signup. Best effort: a failure here
            // must not undo a provisioned building.
            const attr = pending.attribution;
            if (attr && typeof attr === "object") {
              const saved = await sbQuery("PATCH", "tenants", { id: `eq.${result.tenant_id}` }, {
                utm_source: attr.utm_source || null,
                utm_medium: attr.utm_medium || null,
                utm_campaign: attr.utm_campaign || null,
                utm_term: attr.utm_term || null,
                utm_content: attr.utm_content || null,
                first_landing_url: attr.first_landing_url || null,
              }).catch(() => false);
              if (!saved) console.error(`attribution: could not save UTM tags for tenant ${result.tenant_id}`);
            }

            // Add the building to the admin console
            await createGovopsTenancy({
              id: result.tenant_id,
              name: pending.name,
              subdomain: result.subdomain || pending.subdomain || result.tenant_id,
              address: pending.address,
              totalUnits: pending.totalUnits || 0,
              plan: result.plan === "facilities" || result.plan === "self_managed" ? result.plan : parsed.plan,
              interval: parsed.interval,
              trialEndsAt: result.trial_ends_at || null,
            });

            // provision_tenant records every new building as trialing with
            // the trial's extras switched on. When the trial is turned off,
            // Chargebee starts the subscription active: record what it says,
            // so the building is active on the plan it is paying for.
            if (subscription.status && subscription.status !== "in_trial") {
              await sbRpc("link_chargebee_subscription", {
                p_tenant_id: result.tenant_id,
                p_customer_id: customer.id || null,
                p_subscription_id: subscription.id,
                p_plan: parsed.plan,
                p_on_call: parsed.onCall,
                p_pm_seat: parsed.pmSeat,
                p_interval: parsed.interval,
                p_status: subscription.status,
                p_trial_ends_at: null,
                p_period_start: subscription.current_term_start
                  ? new Date(subscription.current_term_start * 1000).toISOString()
                  : null,
                p_period_end: subscription.current_term_end
                  ? new Date(subscription.current_term_end * 1000).toISOString()
                  : null,
              });
              await syncGovopsStatus(result.tenant_id, { status: mapStatus(subscription.status) });
            }

            // Tell OpenAI Ads a paid trial signup completed (never throws),
            // unless the visitor opted out with Global Privacy Control
            if (pending.adMeasurementOptOut === true) {
              console.log("openai-ads: visitor opted out (Global Privacy Control), skipping conversion report");
            } else {
              await reportSignupConversion({
                id: pending.conversionEventId || `signup_${subscription.id || customer.id || eventId}`,
                email: pending.contactEmail || customer.email || null,
                userId: pending.userId || null,
                adClickRef: pending.adClickRef || null,
                occurredAtSeconds: event.occurred_at || null,
                sourceUrl: pending.signupUrl || undefined,
              });
            }
          }
        }
        break;
      }

      // ═══ SUBSCRIPTION CHANGED / REACTIVATED ═══
      case "subscription_changed":
      case "subscription_reactivated": {
        const parsed = parseSubscriptionItems(subscriptionItems);

        // Find tenant by chargebee_subscription_id
        const sub = await sbQuery("GET", "subscriptions", {
          chargebee_subscription_id: `eq.${subscription.id}`,
          select: "tenant_id,tier",
        });
        if (!sub?.tenant_id) {
          console.log(`No tenant found for subscription ${subscription.id}`);
          break;
        }
        const tenantId = sub.tenant_id;

        // Update subscription
        await sbQuery("PATCH", `subscriptions?tenant_id=eq.${tenantId}`, {}, {
          tier: parsed.plan,
          addon_on_call: parsed.onCall,
          pm_addon: parsed.pmSeat,
          billing_interval: parsed.interval,
          monthly_rate: parsed.monthlyRate,
          chargebee_status: subscription.status,
          status: mapStatus(subscription.status),
          current_period_start: subscription.current_term_start
            ? new Date(subscription.current_term_start * 1000).toISOString()
            : undefined,
          current_period_end: subscription.current_term_end
            ? new Date(subscription.current_term_end * 1000).toISOString()
            : undefined,
        });

        // Update tenant_features
        await sbQuery("PATCH", `tenant_features?tenant_id=eq.${tenantId}`, {}, {
          facilities: parsed.plan === "facilities",
          on_call: parsed.onCall,
        });

        // Audit
        await sbQuery("POST", "audit_log", {}, {
          tenant_id: tenantId,
          actor_name: "Chargebee",
          actor_role: "system",
          action: `subscription.${eventType}`,
          target: subscription.id,
          details: `Plan: ${parsed.plan} | On Call: ${parsed.onCall} | PM: ${parsed.pmSeat} | Interval: ${parsed.interval} | Rate: $${(parsed.monthlyRate / 100).toFixed(2)}/mo`,
        });

        // Update event with tenant_id
        await sbQuery(
          "PATCH",
          `chargebee_webhook_events?event_id=eq.${eventId}`,
          {},
          { tenant_id: tenantId },
        );

        await syncGovopsStatus(tenantId, { status: mapStatus(subscription.status) });
        break;
      }

      // ═══ SUBSCRIPTION CANCELLED ═══
      case "subscription_cancelled": {
        const sub = await sbQuery("GET", "subscriptions", {
          chargebee_subscription_id: `eq.${subscription.id}`,
          select: "tenant_id,status",
        });
        if (!sub?.tenant_id) break;
        const tenantId = sub.tenant_id;

        // Determine if this is a trial-end cancellation
        const cancelReason: string = subscription.cancel_reason || "";
        const wasTrial = sub.status === "trialing" ||
          cancelReason === "no_card" ||
          cancelReason === "not_paid";
        let isTrialEnd = wasTrial;

        if (!isTrialEnd && subscription.trial_end) {
          const trialEnd = new Date(subscription.trial_end * 1000);
          const cancelledAt = new Date();
          if (Math.abs(cancelledAt.getTime() - trialEnd.getTime()) < 86400000) {
            isTrialEnd = true;
          }
        }

        if (isTrialEnd) {
          // Trial-end cancellation: use mark_trial_expired (does NOT touch tenants.status)
          await sbRpc("mark_trial_expired", {
            p_subscription_id: subscription.id,
          });

          await sbQuery("POST", "audit_log", {}, {
            tenant_id: tenantId,
            actor_name: "Chargebee",
            actor_role: "system",
            action: "subscription.trial_expired",
            target: subscription.id,
            details: `Trial ended without payment. Reason: ${cancelReason || "trial_end"}`,
          });

          await syncGovopsStatus(tenantId, { status: "trial_expired" });
        } else {
          // User-initiated cancellation
          await sbQuery("PATCH", `subscriptions?tenant_id=eq.${tenantId}`, {}, {
            status: "canceled",
            chargebee_status: "cancelled",
          });

          await sbQuery("POST", "audit_log", {}, {
            tenant_id: tenantId,
            actor_name: "Chargebee",
            actor_role: "system",
            action: "subscription.canceled",
            target: subscription.id,
            details: `Subscription cancelled by user. Reason: ${cancelReason || "user"}`,
          });

          await syncGovopsStatus(tenantId, { status: "churned" });
        }

        await sbQuery(
          "PATCH",
          `chargebee_webhook_events?event_id=eq.${eventId}`,
          {},
          { tenant_id: tenantId },
        );
        break;
      }

      // ═══ PAYMENT SUCCEEDED / INVOICE GENERATED ═══
      case "payment_succeeded":
      case "invoice_generated": {
        const invoice = content.invoice || {};
        const invSubId: string = invoice.subscription_id || subscription.id || "";

        if (!invSubId) {
          console.log(`${eventType} without subscription_id, skipping`);
          break;
        }

        const sub = await sbQuery("GET", "subscriptions", {
          chargebee_subscription_id: `eq.${invSubId}`,
          select: "tenant_id,status",
        });
        if (!sub?.tenant_id) {
          console.log(`No tenant for subscription ${invSubId}`);
          break;
        }
        const tenantId = sub.tenant_id;

        // Total amount in cents
        const amountCents: number = invoice.total || invoice.amount_due || 0;
        const invoiceStatus = eventType === "payment_succeeded" ? "paid" : "pending";
        const invoiceDate = invoice.date
          ? new Date(invoice.date * 1000).toISOString().split("T")[0]
          : new Date().toISOString().split("T")[0];
        const dueDate = invoice.due_date
          ? new Date(invoice.due_date * 1000).toISOString().split("T")[0]
          : null;

        // Insert invoice record
        await sbQuery("POST", "invoices", {}, {
          tenant_id: tenantId,
          provider_invoice_id: invoice.id || null,
          amount: amountCents,
          status: invoiceStatus,
          invoice_date: invoiceDate,
          due_date: dueDate,
          paid_date: eventType === "payment_succeeded" ? new Date().toISOString().split("T")[0] : null,
        });

        if (eventType === "payment_succeeded") {
          // Set subscription active
          await sbQuery("PATCH", `subscriptions?tenant_id=eq.${tenantId}`, {}, {
            status: "active",
            chargebee_status: "active",
          });

          // Transition onboarding -> active on first payment
          await sbQuery("PATCH", `tenants?id=eq.${tenantId}&status=eq.onboarding`, {}, {
            status: "active",
          });

          // Check for setup line item
          const lineItems = invoice.line_items || [];
          for (const line of lineItems) {
            const lpId: string = line.item_price_id || "";
            if (lpId.startsWith("Setup-")) {
              const setupAmount = line.amount || 0;
              await sbQuery("PATCH", `subscriptions?tenant_id=eq.${tenantId}`, {}, {
                setup_paid_at: new Date().toISOString(),
                setup_amount: setupAmount,
              });
              console.log(`Setup charge recorded: ${setupAmount} cents`);
              break;
            }
          }

          await syncGovopsStatus(tenantId, { status: "active" });
        }

        await sbQuery(
          "PATCH",
          `chargebee_webhook_events?event_id=eq.${eventId}`,
          {},
          { tenant_id: tenantId },
        );
        break;
      }

      // ═══ PAYMENT FAILED ═══
      case "payment_failed": {
        const invoice = content.invoice || {};
        const invSubId: string = invoice.subscription_id || subscription.id || "";

        if (!invSubId) break;

        const sub = await sbQuery("GET", "subscriptions", {
          chargebee_subscription_id: `eq.${invSubId}`,
          select: "tenant_id",
        });
        if (!sub?.tenant_id) break;
        const tenantId = sub.tenant_id;

        await sbQuery("PATCH", `subscriptions?tenant_id=eq.${tenantId}`, {}, {
          status: "past_due",
          chargebee_status: "active", // Chargebee keeps it active but dunning
        });

        const amountCents: number = invoice.total || invoice.amount_due || 0;
        const invoiceDate = invoice.date
          ? new Date(invoice.date * 1000).toISOString().split("T")[0]
          : new Date().toISOString().split("T")[0];
        const dueDate = invoice.due_date
          ? new Date(invoice.due_date * 1000).toISOString().split("T")[0]
          : null;

        await sbQuery("POST", "invoices", {}, {
          tenant_id: tenantId,
          provider_invoice_id: invoice.id || null,
          amount: amountCents,
          status: "overdue",
          invoice_date: invoiceDate,
          due_date: dueDate,
        });

        await sbQuery("POST", "audit_log", {}, {
          tenant_id: tenantId,
          actor_name: "Chargebee",
          actor_role: "system",
          action: "invoice.payment_failed",
          target: invoice.id || "",
          details: `Payment of $${(amountCents / 100).toFixed(2)} failed`,
        });

        await sbQuery(
          "PATCH",
          `chargebee_webhook_events?event_id=eq.${eventId}`,
          {},
          { tenant_id: tenantId },
        );
        break;
      }

      // ═══ TRIAL END REMINDER ═══
      case "subscription_trial_end_reminder": {
        const sub = await sbQuery("GET", "subscriptions", {
          chargebee_subscription_id: `eq.${subscription.id}`,
          select: "tenant_id",
        });
        if (!sub?.tenant_id) break;

        await sbQuery("POST", "audit_log", {}, {
          tenant_id: sub.tenant_id,
          actor_name: "Chargebee",
          actor_role: "system",
          action: "subscription.trial_end_reminder",
          target: subscription.id,
          details: `Trial ending soon for subscription ${subscription.id}`,
        });

        // Invoke trial-reminder function
        try {
          const subRow = await sbQuery("GET", "subscriptions", {
            chargebee_subscription_id: `eq.${subscription.id}`,
            select: "tenant_id",
          });
          if (subRow?.tenant_id) {
            await fetch(`${SB_URL}/functions/v1/trial-reminder`, {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${SB_SERVICE_KEY}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({ tenant_id: subRow.tenant_id, subscription_id: subscription.id }),
            });
          }
        } catch (e) {
          console.error('trial-reminder invocation error:', e);
        }

        await sbQuery(
          "PATCH",
          `chargebee_webhook_events?event_id=eq.${eventId}`,
          {},
          { tenant_id: sub.tenant_id },
        );
        break;
      }

      // ═══ SUBSCRIPTION ACTIVATED (trial -> paid) ═══
      case "subscription_activated": {
        const parsed = parseSubscriptionItems(subscriptionItems);

        // Find tenant by chargebee_subscription_id
        const sub = await sbQuery("GET", "subscriptions", {
          chargebee_subscription_id: `eq.${subscription.id}`,
          select: "tenant_id",
        });
        if (!sub?.tenant_id) {
          console.log(`No tenant found for subscription ${subscription.id}`);
          break;
        }
        const tenantId = sub.tenant_id;

        // Update tenant_features: set from actual plan (not trial-all-on)
        await sbQuery("PATCH", `tenant_features?tenant_id=eq.${tenantId}`, {}, {
          facilities: parsed.plan === "facilities",
          on_call: parsed.onCall,
        });

        // Update subscription — clear trial_expired_at on reactivation
        await sbQuery("PATCH", `subscriptions?tenant_id=eq.${tenantId}`, {}, {
          status: "active",
          chargebee_status: "active",
          tier: parsed.plan,
          addon_on_call: parsed.onCall,
          pm_addon: parsed.pmSeat,
          billing_interval: parsed.interval,
          monthly_rate: parsed.monthlyRate,
          trial_expired_at: null,
        });

        // Audit
        await sbQuery("POST", "audit_log", {}, {
          tenant_id: tenantId,
          actor_name: "Chargebee",
          actor_role: "system",
          action: "subscription.activated",
          target: subscription.id,
          details: `Trial converted to paid. Plan: ${parsed.plan} | On Call: ${parsed.onCall} | PM: ${parsed.pmSeat} | Interval: ${parsed.interval} | Rate: $${(parsed.monthlyRate / 100).toFixed(2)}/mo`,
        });

        // Update event with tenant_id
        await sbQuery(
          "PATCH",
          `chargebee_webhook_events?event_id=eq.${eventId}`,
          {},
          { tenant_id: tenantId },
        );

        // Sync govops status=active
        await syncGovopsStatus(tenantId, { status: "active" });
        break;
      }

      default:
        console.log(`Unhandled Chargebee event: ${eventType}`);
    }

    // Mark event as success
    await markEvent(eventId, "success");
  } catch (err) {
    console.error(`Error processing ${eventType}:`, err);
    await markEvent(eventId, "failed", String(err));
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}));
