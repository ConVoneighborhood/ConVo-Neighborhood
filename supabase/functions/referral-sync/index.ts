// Referral sync: reads paid Stripe checkouts and invoices and credits the referral code that brought the buyer.
// - A checkout paid with ?client_reference_id=<code> earns the code holder the reward percentage of that payment.
// - If that checkout started a subscription (a managed plan), every renewal payment earns it again.
// Runs every hour (see the referral_sync_hourly schedule) and can be started from the Referrals page.
// Needs one secret, added by the Owner in Supabase (Edge Functions > Secrets): STRIPE_REFERRAL_KEY,
// a Stripe restricted key with READ access to Checkout Sessions, Invoices and Subscriptions.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function stripeList(key: string, path: string, params: Record<string, string>) {
  const out: any[] = [];
  let after = "";
  for (let page = 0; page < 20; page++) {
    const q = new URLSearchParams({ ...params, limit: "100", ...(after ? { starting_after: after } : {}) });
    const r = await fetch(`https://api.stripe.com/v1/${path}?${q}`, { headers: { Authorization: `Bearer ${key}` } });
    const d = await r.json();
    if (!r.ok) throw new Error(d?.error?.message || `Stripe error ${r.status}`);
    out.push(...d.data);
    if (!d.has_more || !d.data.length) break;
    after = d.data[d.data.length - 1].id;
  }
  return out;
}

Deno.serve(async () => {
  // Copying a key can pick up spaces, line breaks, quotes or invisible characters; keep only what a Stripe key can contain.
  const raw = Deno.env.get("STRIPE_REFERRAL_KEY") || "";
  const key = raw.replace(/[^A-Za-z0-9_]/g, "");
  if (!key) return json({ configured: false, message: "Add the STRIPE_REFERRAL_KEY secret to turn on automatic referral tracking." });
  if (!/^(rk|sk)_(live|test)_[A-Za-z0-9]{20,}$/.test(key)) {
    // Describe the shape only, never the key itself.
    return json({ configured: true, ok: false, error: "The saved secret does not look like a Stripe secret or restricted key.",
      shape: { length: key.length, startsWith: key.slice(0, 3), removedCharacters: raw.length - key.length } }, 400);
  }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: setting } = await db.from("cvn_settings").select("value").eq("key", "referral_sync").maybeSingle();
  const now = Math.floor(Date.now() / 1000);
  const since = Math.max(0, (setting?.value?.last ?? now - 45 * 86400) - 3600); // overlap an hour; events are de-duplicated

  const { data: codes } = await db.from("referral_codes").select("id, code, status");
  const byCode = new Map((codes || []).filter((c) => c.status === "active").map((c) => [c.code, c.id]));
  let purchases = 0, renewals = 0;

  try {
    // 1. New checkouts that carried a referral code.
    const sessions = await stripeList(key, "checkout/sessions", { "created[gte]": String(since), status: "complete" });
    for (const s of sessions) {
      // "<code>" or "<code>__web_..." (the second part lists the pages picked for a website order).
      const code = String(s.client_reference_id || s.metadata?.referral_code || "").toLowerCase().split("__")[0];
      const codeId = byCode.get(code);
      if (!codeId || s.payment_status === "unpaid") continue;
      const { error } = await db.from("referral_events").insert({
        code_id: codeId, kind: "purchase", customer_name: s.customer_details?.name || null,
        customer_email: s.customer_details?.email || null, description: s.subscription ? "First payment (build fee and plan)" : "Purchase",
        amount_cents: s.amount_total ?? 0, external_ref: s.id, note: "Recorded automatically from Stripe",
      });
      if (!error) purchases++;
      if (s.subscription) {
        await db.from("referral_subscriptions").upsert({ stripe_subscription_id: String(s.subscription), code_id: codeId, stripe_customer_id: s.customer ? String(s.customer) : null });
      }
    }

    // 2. Renewal payments on subscriptions that began with a code.
    const { data: subs } = await db.from("referral_subscriptions").select("stripe_subscription_id, code_id");
    const bySub = new Map((subs || []).map((x) => [x.stripe_subscription_id, x.code_id]));
    if (bySub.size) {
      const invoices = await stripeList(key, "invoices", { "created[gte]": String(since), status: "paid" });
      for (const inv of invoices) {
        const sub = String(inv.subscription || inv.parent?.subscription_details?.subscription || "");
        const codeId = bySub.get(sub);
        if (!codeId || inv.billing_reason === "subscription_create" || !inv.amount_paid) continue; // first payment counted above
        const { error } = await db.from("referral_events").insert({
          code_id: codeId, kind: "purchase", customer_name: inv.customer_name || null, customer_email: inv.customer_email || null,
          description: "Renewal payment", amount_cents: inv.amount_paid, external_ref: inv.id, note: "Recorded automatically from Stripe",
        });
        if (!error) renewals++;
      }
    }
  } catch (e) {
    return json({ configured: true, ok: false, error: String((e as Error).message) }, 502);
  }

  await db.from("cvn_settings").upsert({ key: "referral_sync", value: { last: now, purchases, renewals } });
  return json({ configured: true, ok: true, purchases, renewals });
});
