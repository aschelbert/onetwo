// supabase/functions/chargebee-checkout/index.ts
// Creates a Chargebee Hosted Page checkout session.
// Two modes: new building (onboarding) and existing tenant (upgrade from free/trial).
// Zero dependencies -- raw fetch to Chargebee API + Supabase REST/Auth.

import { secondStepOwed, secondStepResponse } from "../_shared/supabaseRest.ts";
import { guardOrigin } from "../_shared/origin.ts";

const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const CHARGEBEE_SITE = Deno.env.get("CHARGEBEE_SITE") || "";
const CHARGEBEE_API_KEY = Deno.env.get("CHARGEBEE_API_KEY") || "";
const SITE_URL = Deno.env.get("SITE_URL") || "https://app.getonetwo.com";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, baggage, sentry-trace",
};

// ── Chargebee item-price IDs ──
// Production site uses "Compliance-Pro" for self-managed; test site uses "Self-Managed"
const SM_PREFIX = CHARGEBEE_SITE.includes("test") ? "Self-Managed" : "Compliance-Pro";
// Production Chargebee has a typo in the custom field name; test site uses the correct spelling.
const CF_TENANT_ID = CHARGEBEE_SITE.includes("test") ? "cf_tenant_id" : "cf_tenent_id";

type PlanId = "self_managed" | "facilities";
type Interval = "monthly" | "annual";

function planPriceId(plan: PlanId, interval: Interval): string {
  const map: Record<string, string> = {
    self_managed_monthly: `${SM_PREFIX}-USD-Monthly`,
    self_managed_annual: `${SM_PREFIX}-USD-Yearly`,
    facilities_monthly: "Plus-Facilities-USD-Monthly",
    facilities_annual: "Plus-Facilities-USD-Yearly",
  };
  return map[`${plan}_${interval}`];
}

function onCallPriceId(_plan: PlanId, interval: Interval): string {
  return interval === "annual" ? "On-Call-USD-Yearly" : "On-Call-USD-Monthly";
}

function pmSeatPriceId(interval: Interval): string {
  return interval === "annual" ? "PM-Seat-USD-Yearly" : "PM-Seat-USD-Monthly";
}

function setupPriceId(_plan: PlanId): string {
  return "Setup-Fee-USD";
}

/** The signup page on the site the visitor used, or null if origin isn't a web origin. */
function signupPageUrl(origin: string | undefined): string | null {
  if (!origin) return null;
  try {
    const u = new URL(origin);
    return u.protocol === "https:" || u.protocol === "http:" ? `${u.origin}/login` : null;
  } catch {
    return null;
  }
}

/**
 * Identifies a building within one person's signups. A retried checkout for
 * the same building yields the same key, so it reuses the same reserved
 * building id, and a key equal to one of the account's existing buildings
 * means it already owns this one.
 *
 * Street + ZIP when both are given. Without a ZIP the street alone is too
 * weak to go on (a half-filled address such as "123" matches far too much),
 * so the name is part of the key. With no street, the name alone.
 */
function buildingKey(b: { name?: string; address?: { street?: string; zip?: string } }): string {
  const norm = (v: string | undefined) => (v || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const street = norm(b.address?.street);
  const zip = (b.address?.zip || "").replace(/\D/g, "").slice(0, 5);
  if (street && zip) return `addr:${street}|${zip}`;
  if (street) return `addr:${street}|name:${norm(b.name)}`;
  return `name:${norm(b.name)}`;
}

/** Keep only the known attribution fields, as trimmed, length-capped strings. */
function cleanAttribution(input: unknown): Record<string, string> | null {
  if (!input || typeof input !== "object") return null;
  const limits: Record<string, number> = {
    utm_source: 100, utm_medium: 100, utm_campaign: 100, utm_term: 100, utm_content: 100,
    first_landing_url: 500,
  };
  const out: Record<string, string> = {};
  for (const [key, max] of Object.entries(limits)) {
    const v = (input as Record<string, unknown>)[key];
    if (typeof v === "string" && v.trim()) out[key] = v.trim().slice(0, max);
  }
  return Object.keys(out).length ? out : null;
}

// ── Supabase helpers ──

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

// ── Chargebee API helper ──

async function chargebeeRequest(path: string, params: URLSearchParams) {
  const url = `https://${CHARGEBEE_SITE}.chargebee.com/api/v2/${path}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(CHARGEBEE_API_KEY + ":"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });
  const data = await res.json();
  if (!res.ok) {
    const msg = data?.message || data?.error_msg || JSON.stringify(data);
    throw new Error(`Chargebee ${path} failed (${res.status}): ${msg}`);
  }
  return data;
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
    // ── Auth: verify user via Supabase Auth API ──
    const auth = req.headers.get("Authorization") || "";
    const userRes = await fetch(`${SB_URL}/auth/v1/user`, {
      headers: { Authorization: auth, apikey: SB_ANON },
    });
    // deno-lint-ignore no-explicit-any
    let user: any = userRes.ok ? await userRes.json() : null;
    if (user && secondStepOwed(user, req)) return secondStepResponse();

    const body = await req.json();

    // Not signed in. Allowed in one case only: a new building for an email
    // that already has an account, where the person chose to sign in after
    // paying instead of before. The building is attached to that account by
    // the webhook; this request gets no session and no access to the account,
    // so nothing here needs the account's password. Every other caller,
    // including the existing-tenant mode below, must be signed in.
    if (!user?.id) {
      const existingEmail = typeof body.existingEmail === "string" ? body.existingEmail.trim().toLowerCase() : "";
      if (!body.building || body.tenantId || !existingEmail) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      const lookup = await fetch(`${SB_URL}/rest/v1/rpc/user_id_for_email`, {
        method: "POST",
        headers: {
          apikey: SB_SERVICE_KEY,
          Authorization: `Bearer ${SB_SERVICE_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ p_email: existingEmail }),
      });
      const existingId = lookup.ok ? await lookup.json() : null;
      if (typeof existingId !== "string" || !existingId) {
        return jsonResponse({ error: "Unauthorized" }, 401);
      }
      user = { id: existingId, email: existingEmail };
    }
    const {
      plan,
      interval,
      onCall,
      setup,
      pmSeat,
      origin,
    }: {
      plan: PlanId;
      interval: Interval;
      onCall?: boolean;
      setup?: boolean;
      pmSeat?: boolean;
      origin?: string;
    } = body;

    if (!plan || !interval) {
      return jsonResponse({ error: "plan and interval are required" }, 400);
    }
    if (plan !== "self_managed" && plan !== "facilities") {
      return jsonResponse({ error: "Invalid plan" }, 400);
    }
    if (interval !== "monthly" && interval !== "annual") {
      return jsonResponse({ error: "Invalid interval" }, 400);
    }

    const returnBase = origin || SITE_URL;

    // ── Build Chargebee checkout params ──
    const p = new URLSearchParams();
    // Set when the checkout asks Chargebee to skip the trial (trial turned off).
    let noTrial = false;
    // embed=true is required for Chargebee Drop-in (in-app) checkout
    p.append("embed", "true");
    let itemIdx = 0;

    // Plan price
    p.append(`subscription_items[item_price_id][${itemIdx}]`, planPriceId(plan, interval));
    p.append(`subscription_items[quantity][${itemIdx}]`, "1");
    itemIdx++;

    // On Call addon
    if (onCall) {
      p.append(`subscription_items[item_price_id][${itemIdx}]`, onCallPriceId(plan, interval));
      p.append(`subscription_items[quantity][${itemIdx}]`, "1");
      itemIdx++;
    }

    // ── Determine mode: new building vs existing tenant ──
    if (body.tenantId) {
      // ═══ EXISTING TENANT MODE ═══
      const tenantId: string = body.tenantId;
      const pmSeat: boolean = body.pmSeat || false;

      // Authz: caller must be board_member for this tenant
      const tu = await sbQuery("GET", "tenant_users", {
        user_id: `eq.${user.id}`,
        tenant_id: `eq.${tenantId}`,
        role: "eq.board_member",
        select: "tenant_id",
      });
      if (!tu?.tenant_id) {
        return jsonResponse(
          { error: "Only board members can create checkout sessions" },
          403,
        );
      }

      // Check tenant does not already have a chargebee subscription
      const sub = await sbQuery("GET", "subscriptions", {
        tenant_id: `eq.${tenantId}`,
        select: "chargebee_subscription_id",
      });
      if (sub?.chargebee_subscription_id) {
        return jsonResponse(
          { error: "Tenant already has an active Chargebee subscription" },
          409,
        );
      }

      // PM Seat addon
      if (pmSeat) {
        p.append(`subscription_items[item_price_id][${itemIdx}]`, pmSeatPriceId(interval));
        p.append(`subscription_items[quantity][${itemIdx}]`, "1");
        itemIdx++;
      }

      // Setup fee (addon with billing_cycles=1, charges once)
      if (setup) {
        p.append(`subscription_items[item_price_id][${itemIdx}]`, setupPriceId(plan));
        p.append(`subscription_items[quantity][${itemIdx}]`, "1");
        itemIdx++;
      }

      // Customer
      p.append("customer[id]", `cb_tenant_${tenantId}`);
      p.append("customer[email]", user.email || "");

      // Custom field: link to tenant
      p.append(`subscription[${CF_TENANT_ID}]`, tenantId);

      // Redirect
      p.append("redirect_url", `${returnBase}/subscription?billing=1`);
      p.append("cancel_url", `${returnBase}/subscription?canceled=1`);
    } else if (body.building) {
      // ═══ NEW BUILDING MODE ═══
      // Collect credit card via Chargebee hosted checkout page.
      // Building data is saved to pending_checkouts; the chargebee-webhook
      // handler provisions the tenant after checkout completes.
      const building = body.building as {
        name: string;
        subdomain?: string;
        address?: { street?: string; city?: string; state?: string; zip?: string };
        totalUnits?: number;
        contactName?: string;
        boardTitle?: string;
        marAddressId?: string;
        ssl?: string;
        ward?: string;
        // HO-18: extended fields
        role?: string;
        roleKey?: string;
        firstName?: string;
        lastName?: string;
        addressFlag?: string;
      };

      if (!building.name) {
        return jsonResponse({ error: "building.name is required" }, 400);
      }

      // An account can own several buildings, but not the same one twice.
      // The signup page checks this too when it has a session; this covers
      // the sign-in-later path and anything that skips the page.
      const ownedRes = await fetch(
        `${SB_URL}/rest/v1/tenant_users?user_id=eq.${user.id}&select=tenants(name,address)`,
        { headers: { apikey: SB_SERVICE_KEY, Authorization: `Bearer ${SB_SERVICE_KEY}` } },
      );
      if (ownedRes.ok) {
        const owned = (await ownedRes.json()) as { tenants?: { name?: string; address?: { street?: string; zip?: string } } | null }[];
        const wanted = buildingKey(building);
        if (owned.some((o) => o.tenants && buildingKey(o.tenants) === wanted)) {
          return jsonResponse(
            { error: "This account already has this building. Sign in to open it." },
            409,
          );
        }
      }

      // Fetch trial days for the hosted checkout page
      const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
      const supabaseAdmin = createClient(SB_URL, SB_SERVICE_KEY);
      const { data: trialDaysVal } = await supabaseAdmin.rpc('get_trial_days');
      const trialDays = typeof trialDaysVal === 'number' && trialDaysVal >= 0 ? trialDaysVal : 21;

      const pendingHeaders = {
        apikey: SB_SERVICE_KEY,
        Authorization: `Bearer ${SB_SERVICE_KEY}`,
      };

      // Each building is its own Chargebee customer (cb_tenant_<building id>),
      // the same naming the existing-tenant mode uses. The building does not
      // exist yet, so its id is only *reserved* here: it lives in the
      // pending_checkouts row and nowhere else until the webhook provisions
      // the building after payment. Nothing has to be undone if checkout is
      // abandoned or fails.
      //
      // Coming back to change the plan or add-ons, or retrying after a failed
      // card, is the same building: reuse its reserved id and customer rather
      // than minting new ones.
      const key = buildingKey(building);
      let tenantId: string | null = null;
      const priorRes = await fetch(
        `${SB_URL}/rest/v1/pending_checkouts?user_id=eq.${user.id}&select=payload&order=created_at.desc`,
        { headers: pendingHeaders },
      );
      if (priorRes.ok) {
        const prior = (await priorRes.json()) as { payload?: { tenantId?: string; buildingKey?: string } }[];
        tenantId = prior.find((r) => r.payload?.tenantId && r.payload?.buildingKey === key)?.payload?.tenantId ?? null;
      }
      if (tenantId) {
        // A reserved id whose building already exists (provisioned, but its
        // pending row was left behind) must not be reused for a new checkout.
        const taken = await sbQuery("GET", "tenants", { id: `eq.${tenantId}`, select: "id" });
        if (taken?.id) tenantId = null;
      }
      if (!tenantId) tenantId = crypto.randomUUID();

      // Get or create the building's Chargebee customer
      const customerId = `cb_tenant_${tenantId}`;
      const cp = new URLSearchParams();
      cp.append('email', user.email || '');
      cp.append('first_name', building.firstName || building.contactName || '');
      cp.append('last_name', building.lastName || '');
      try {
        // Try to create new customer
        cp.append('id', customerId);
        await chargebeeRequest('customers', cp);
      } catch (e: any) {
        if (e.message?.includes('already present')) {
          // Customer exists from a previous attempt — update and continue
          const up = new URLSearchParams();
          up.append('email', user.email || '');
          up.append('first_name', building.firstName || building.contactName || '');
          up.append('last_name', building.lastName || '');
          await chargebeeRequest(`customers/${customerId}`, up);
        } else {
          throw e;
        }
      }

      // Save building data for the webhook to provision after checkout.
      // A retried checkout replaces the earlier pending row: the webhook reads
      // exactly one row per customer, and the latest details should win.
      await fetch(
        `${SB_URL}/rest/v1/pending_checkouts?chargebee_customer_id=eq.${encodeURIComponent(customerId)}`,
        { method: 'DELETE', headers: pendingHeaders },
      );
      const pendingBody = {
        chargebee_customer_id: customerId,
        user_id: user.id,
        payload: {
          // Reserved building id and the key it was reserved under
          tenantId,
          buildingKey: key,
          name: building.name,
          subdomain: building.subdomain || null,
          address: building.address || {},
          totalUnits: building.totalUnits || 0,
          contactName: building.contactName || '',
          contactEmail: user.email || '',
          boardTitle: building.boardTitle || 'President',
          plan,
          userId: user.id,
          // Shared with the browser pixel so OpenAI Ads dedupes the conversion
          conversionEventId: typeof body.conversionEventId === 'string'
            ? body.conversionEventId.slice(0, 128)
            : null,
          // Visitor's browser sent Global Privacy Control: no ad measurement
          adMeasurementOptOut: body.adMeasurementOptOut === true,
          // Page the signup happened on, reported to OpenAI Ads as source_url
          signupUrl: signupPageUrl(origin),
          // ChatGPT ad click reference (oppref), reported to OpenAI Ads
          adClickRef: typeof body.adClickRef === 'string' && body.adClickRef.trim()
            ? body.adClickRef.trim().slice(0, 512)
            : null,
          // Which ad sent this visitor (UTM tags), saved on the tenants row
          attribution: cleanAttribution(body.attribution),
          // HO-18 extended fields
          role: building.role || 'board_member',
          roleKey: building.roleKey || null,
          firstName: building.firstName || null,
          lastName: building.lastName || null,
          marAddressId: building.marAddressId || null,
          ssl: building.ssl || null,
          ward: building.ward || null,
          addressFlag: building.addressFlag || null,
        },
      };
      const pendingRes = await fetch(`${SB_URL}/rest/v1/pending_checkouts`, {
        method: 'POST',
        headers: {
          ...pendingHeaders,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(pendingBody),
      });
      if (!pendingRes.ok) {
        // Without this row the webhook cannot provision the building, so stop
        // before the visitor pays rather than after.
        throw new Error(`Saving pending checkout failed (${pendingRes.status}): ${await pendingRes.text()}`);
      }

      // PM Seat addon
      if (pmSeat) {
        p.append(`subscription_items[item_price_id][${itemIdx}]`, pmSeatPriceId(interval));
        p.append(`subscription_items[quantity][${itemIdx}]`, "1");
        itemIdx++;
      }

      if (trialDays === 0) {
        // The trial is turned off in the Admin Console. trial_end = 0 tells
        // Chargebee to start the subscription with no trial, whatever trial
        // the plan price carries.
        p.append("subscription[trial_end]", "0");
        noTrial = true;
      } else {
        // Trial period shown on the hosted checkout page
        p.append("subscription[trial_period]", String(trialDays));
        p.append("subscription[trial_period_unit]", "day");
      }

      // Customer (pre-created above)
      p.append("customer[id]", customerId);
      p.append("customer[email]", user.email || "");

      // Custom field: set to "pending" — the webhook will update after provisioning
      p.append(`subscription[${CF_TENANT_ID}]`, "pending");

      // Billing address for tax calculation
      if (building.address) {
        if (building.address.street) p.append("billing_address[line1]", building.address.street);
        if (building.address.city) p.append("billing_address[city]", building.address.city);
        if (building.address.state) p.append("billing_address[state_code]", building.address.state);
        if (building.address.zip) p.append("billing_address[zip]", building.address.zip);
        p.append("billing_address[country]", "US");
      }

      // Redirect URLs — ?provisioned=1 triggers the AuthPage polling flow
      // that waits for the webhook to provision the tenant, then auto-logs in
      p.append("redirect_url", `${returnBase}/login?provisioned=1`);
      p.append("cancel_url", `${returnBase}/login?checkout=canceled`);
    } else {
      return jsonResponse(
        { error: "Either building (new) or tenantId (existing) must be provided" },
        400,
      );
    }

    // ── Call Chargebee ──
    let result;
    try {
      result = await chargebeeRequest("hosted_pages/checkout_new_for_items", p);
    } catch (e) {
      if (!noTrial) throw e;
      // Never block a signup over the no-trial instruction: fall back to the
      // plan's own trial and leave a record that the override was refused.
      console.error("chargebee-checkout: no-trial checkout refused, retrying with the plan's trial:", e);
      p.delete("subscription[trial_end]");
      result = await chargebeeRequest("hosted_pages/checkout_new_for_items", p);
    }
    const hostedPage = result.hosted_page;

    return jsonResponse({ hosted_page: hostedPage, url: hostedPage.url, hostedPageId: hostedPage.id });
  } catch (err) {
    console.error("chargebee-checkout error:", err);
    return jsonResponse({ error: String(err) }, 500);
  }
}));
