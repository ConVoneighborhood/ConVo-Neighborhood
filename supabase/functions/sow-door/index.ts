// The door from the CVN portal to Stacks of Wealth: gives a signed-in member a one-time key that signs THEM in at
// stacksofwealth.com. It only ever makes a key for the person who is asking, never for an email sent in the request.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "no" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: { user } } = await db.auth.getUser(token);
  if (!user?.email) return json({ error: "Sign in first." }, 401);
  const [{ data: p }, { data: open }, { data: worker }] = await Promise.all([
    db.from("profiles").select("status,account_type,is_master").eq("id", user.id).maybeSingle(),
    db.rpc("cvn_login_open", { p_email: user.email }),
    db.from("sow_workers").select("id").eq("profile_id", user.id).maybeSingle(),
  ]);
  const team = p && (p.is_master || !["neighbor", "job_seeker"].includes(p.account_type));
  if (p?.status !== "approved" || !open || !(team || worker)) return json({ error: "Not open for this account." }, 403);
  const { data, error } = await db.auth.admin.generateLink({ type: "magiclink", email: user.email });
  if (error || !data?.properties?.hashed_token) return json({ error: "Try again." }, 500);
  return json({ key: data.properties.hashed_token });
});
