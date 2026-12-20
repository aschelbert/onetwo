// supabase/functions/_shared/supabaseRest.ts
// What every edge function needs to talk to its own project: CORS, a JSON
// answer, the caller's user, and service-role REST reads and writes.

const SB_URL = Deno.env.get("SUPABASE_URL") || "";
const SB_ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SB_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, baggage, sentry-trace",
};

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
}

const serviceHeaders = { "apikey": SB_SERVICE_KEY, "Authorization": `Bearer ${SB_SERVICE_KEY}` };

/** One claim from the bearer token. Only read after the auth server has accepted the token. */
function bearerClaim(authHeader: string, claim: string): unknown {
  try {
    const part = authHeader.replace(/^Bearer\s+/i, "").split(".")[1] || "";
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)))[claim];
  } catch {
    return undefined;
  }
}

/**
 * True when the caller has an authenticator app set up and this session has
 * only given the password. The database refuses such a session (see the
 * mfa_enforcement migration); a function works with the service role, so it
 * has to refuse for itself. `user` is what /auth/v1/user answered for the
 * same bearer token.
 */
// deno-lint-ignore no-explicit-any
export function secondStepOwed(user: any, req: Request): boolean {
  const factors = Array.isArray(user?.factors) ? user.factors : [];
  // deno-lint-ignore no-explicit-any
  if (!factors.some((f: any) => f?.status === "verified")) return false;
  return bearerClaim(req.headers.get("Authorization") || "", "aal") !== "aal2";
}

/** How long after entering an authenticator code a high-risk action goes through without asking again. */
export const RECENT_CODE_SECONDS = 600;

/**
 * True when a high-risk action (a refund, a change to where money is paid
 * out) must wait for a fresh authenticator code: the caller has an
 * authenticator and last gave a code more than RECENT_CODE_SECONDS ago. The
 * token's `amr` claim says when each sign-in method was last used.
 */
// deno-lint-ignore no-explicit-any
export function recentCodeOwed(user: any, req: Request, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  const factors = Array.isArray(user?.factors) ? user.factors : [];
  // deno-lint-ignore no-explicit-any
  if (!factors.some((f: any) => f?.status === "verified")) return false;
  const amr = bearerClaim(req.headers.get("Authorization") || "", "amr");
  const last = (Array.isArray(amr) ? amr : [])
    // deno-lint-ignore no-explicit-any
    .filter((a: any) => typeof a?.method === "string" && a.method.includes("totp") && typeof a?.timestamp === "number")
    // deno-lint-ignore no-explicit-any
    .reduce((m: number, a: any) => Math.max(m, a.timestamp), 0);
  return nowSeconds - last > RECENT_CODE_SECONDS;
}

/** What a function answers when recentCodeOwed. The app asks for the code and sends the request again. */
export function recentCodeResponse(): Response {
  return jsonResponse({ error: "Enter the code from your authenticator app to confirm this", code: "mfa_recent_required" }, 403);
}

/** True for a board member who has not set up an authenticator: they may not do high-risk actions at all. */
// deno-lint-ignore no-explicit-any
export function authenticatorMissing(user: any): boolean {
  const factors = Array.isArray(user?.factors) ? user.factors : [];
  // deno-lint-ignore no-explicit-any
  return !factors.some((f: any) => f?.status === "verified");
}

/**
 * Adds a line to the building's record of sensitive actions. Never throws:
 * a refund that went out is not undone because the note about it failed.
 */
// deno-lint-ignore no-explicit-any
export async function recordAudit(tenantId: string, user: any, role: string, action: string, target: string, details?: string): Promise<void> {
  try {
    const res = await fetch(`${SB_URL}/rest/v1/audit_log`, {
      method: "POST",
      headers: { ...serviceHeaders, "Content-Type": "application/json", "Prefer": "return=minimal" },
      body: JSON.stringify({
        tenant_id: tenantId,
        actor_id: user?.id ?? null,
        actor_name: String(user?.user_metadata?.name || user?.user_metadata?.full_name || user?.email || "Unknown").slice(0, 200),
        actor_role: role || "member",
        action,
        target: String(target ?? "").slice(0, 200),
        details: details ? String(details).slice(0, 500) : null,
      }),
    });
    if (!res.ok) console.error("audit_log write failed:", action, await res.text());
  } catch (err) {
    console.error("audit_log write failed:", action, err);
  }
}

/** What a function answers when secondStepOwed. */
export function secondStepResponse(): Response {
  return jsonResponse({ error: "Enter the code from your authenticator app to continue", code: "mfa_required" }, 401);
}

/**
 * The signed-in user behind the request's bearer token, or null. Someone who
 * still owes their authenticator code is not signed in yet.
 */
export async function authUser(req: Request): Promise<{ id: string; email?: string } | null> {
  const auth = req.headers.get("Authorization") || "";
  const res = await fetch(`${SB_URL}/auth/v1/user`, { headers: { "Authorization": auth, "apikey": SB_ANON } });
  if (!res.ok) return null;
  const user = await res.json();
  return secondStepOwed(user, req) ? null : user;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The caller's membership of the building a request is for, or null when the
 * request may not act on one. `tenantId` is whatever the request sent, so it
 * is checked before it goes near a query: something that is not a building id
 * is refused, never ignored. A request that names no building is served only
 * for someone who belongs to exactly one (the same rule as the database's
 * current_tenant_id()), so nobody acts on a building picked for them.
 */
export async function callerMembership(userId: string, tenantId: unknown): Promise<{ tenant_id: string; role: string; is_account_owner?: boolean } | null> {
  if (tenantId === undefined || tenantId === null || tenantId === "") return await membershipIn(userId);
  if (typeof tenantId !== "string" || !UUID.test(tenantId)) return null;
  return await membershipIn(userId, tenantId);
}

/**
 * The caller's membership of one building, or null when they are not an
 * active member of it. A person can belong to several buildings, so anything
 * that acts on a building named in the request must check that building, not
 * whichever row comes back first. With no tenantId, answers only when the
 * caller belongs to exactly one building.
 */
export async function membershipIn(userId: string, tenantId?: string): Promise<{ tenant_id: string; role: string; is_account_owner?: boolean } | null> {
  const url = new URL(`${SB_URL}/rest/v1/tenant_users`);
  url.searchParams.set("user_id", `eq.${userId}`);
  url.searchParams.set("status", "eq.active");
  url.searchParams.set("select", "tenant_id,role,is_account_owner");
  url.searchParams.set("limit", "2");
  if (tenantId) url.searchParams.set("tenant_id", `eq.${tenantId}`);
  const res = await fetch(url.toString(), { headers: { ...serviceHeaders, "Accept": "application/json" } });
  if (!res.ok) return null;
  const rows = await res.json();
  return Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
}

/** Board members, property managers and the account owner run the building's money and mail. */
export const canManageBuilding = (tu: { role: string; is_account_owner?: boolean } | null): boolean =>
  !!tu && (tu.role === "board_member" || tu.role === "property_manager" || !!tu.is_account_owner);

/** Text from a request, made safe to place in an HTML email. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

/**
 * The building's mail vendor API key. It is kept encrypted (see the
 * mail_keys_in_vault migration); mail_provider_accounts.api_key is always
 * empty, and this is the only way to read the key. Empty when there is none.
 */
export async function mailAccountKey(tenantId: string): Promise<string> {
  const res = await fetch(`${SB_URL}/rest/v1/rpc/mail_account_key`, {
    method: "POST",
    headers: { ...serviceHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ p_tenant_id: tenantId }),
  });
  if (!res.ok) return "";
  const key = await res.json().catch(() => null);
  return typeof key === "string" ? key : "";
}

/** One row, or null when there is none. */
// deno-lint-ignore no-explicit-any
export async function restGetOne(table: string, params: Record<string, string>): Promise<any | null> {
  const url = new URL(`${SB_URL}/rest/v1/${table}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString(), { headers: { ...serviceHeaders, "Accept": "application/vnd.pgrst.object+json" } });
  return res.ok ? await res.json() : null;
}

/** A write (POST, PATCH, DELETE) to a table path that may carry its own query string. Answers whether it succeeded. */
export async function restWrite(method: "POST" | "PATCH" | "DELETE", tableAndQuery: string, body?: unknown, prefer = "return=minimal"): Promise<boolean> {
  const res = await fetch(`${SB_URL}/rest/v1/${tableAndQuery}`, {
    method,
    headers: { ...serviceHeaders, "Content-Type": "application/json", "Prefer": prefer },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) console.error(`${method} ${tableAndQuery} failed:`, res.status, (await res.text()).slice(0, 200));
  return res.ok;
}
