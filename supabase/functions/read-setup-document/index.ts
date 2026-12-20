import { guardOrigin } from "../_shared/origin.ts";
// read-setup-document: retired. Building setup imports spreadsheets in the browser and files
// other documents; nothing is sent to an AI service. Kept as a stub that never calls an API
// until the function is deleted from the Supabase dashboard.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(guardOrigin((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  return new Response(JSON.stringify({ error: "Document reading has been retired.", configured: false }), {
    status: 410,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}));
