// supabase/functions/staff-payment/index.ts
// Paying staff through Stripe is switched off.
//
// This function used to create Stripe Express accounts for staff and send
// transfers to them. The transfers were drawn on the platform's own Stripe
// balance, to whatever account id and amount the request named: nothing tied
// the payee to the building, and no building money ever funded a payout. Any
// board member of any building, a new trial included, could move platform
// funds to an account of their choosing.
//
// Until payouts are funded from the building's own money and the payee and
// amount come from records the server holds, every action is refused and the
// function never calls Stripe. Pay runs are recorded as paid outside the
// system (check, bank transfer) from the payroll screen.
import { authUser, cors, jsonResponse } from "../_shared/supabaseRest.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const user = await authUser(req);
  if (!user?.id) return jsonResponse({ error: "Unauthorized" }, 401);

  return jsonResponse({
    error: "Paying staff through Stripe is not available. Record the payment as made outside the system instead.",
    code: "staff_payouts_unavailable",
  }, 403);
});
