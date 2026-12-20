// supabase/functions/_shared/origin.ts
// Which web pages may call an edge function. A browser sends the calling
// page's address as the Origin header; a request from a page that is not
// ours is refused before the function runs. Requests with no Origin (Stripe
// and Chargebee webhooks, calendar apps, the database's own triggers, server
// code) are not browser pages and pass through to the function's own checks.

const ROOT = "getonetwo.com";
/** The production project. Everywhere else also serves local and preview builds. */
const PRODUCTION_REF = "eaalfhrrytnmtzqjruxg";

// deno-lint-ignore no-explicit-any
const env = (name: string): string => { try { return (globalThis as any).Deno?.env?.get(name) || ""; } catch { return ""; } };

export function originAllowed(origin: string, supabaseUrl = env("SUPABASE_URL"), extra = env("ALLOWED_ORIGINS")): boolean {
  let url: URL;
  try { url = new URL(origin); } catch { return false; }
  const host = url.hostname.toLowerCase();
  if (extra.split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean).includes(url.origin)) return true;
  if (url.protocol === "https:" && (host === ROOT || host.endsWith(`.${ROOT}`))) return true;
  if (supabaseUrl.includes(PRODUCTION_REF)) return false;
  if (host === "localhost" || host === "127.0.0.1") return true;
  return url.protocol === "https:" && host.endsWith(".vercel.app");
}

type Handler = (req: Request) => Response | Promise<Response>;

/**
 * Wraps a function's handler. A browser page that is not ours gets 403 and
 * the handler never runs; one of ours gets its own address back in
 * Access-Control-Allow-Origin in place of "*".
 */
export function guardOrigin(handler: Handler): Handler {
  return async (req) => {
    const origin = req.headers.get("Origin");
    if (origin && !originAllowed(origin)) {
      return new Response(JSON.stringify({ error: "This site may not call ONE two" }), { status: 403, headers: { "Content-Type": "application/json", "Vary": "Origin" } });
    }
    const res = await handler(req);
    if (!res.headers.has("Access-Control-Allow-Origin")) return res;
    const headers = new Headers(res.headers);
    if (origin) { headers.set("Access-Control-Allow-Origin", origin); headers.append("Vary", "Origin"); }
    else headers.delete("Access-Control-Allow-Origin");
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  };
}
