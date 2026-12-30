// CVN Mail worker: sends what is waiting in mail_messages through Resend. Runs every minute while something is waiting,
// and from the "Check the connection" button in Mail settings. It never decides who gets email: mail_claim() in the
// database hands it messages inside the daily limit, people first, marketing after, and nothing while marketing is paused.
// Needs one secret (Supabase > Edge Functions > Secrets): RESEND_API_KEY, a Resend key with full access.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://api.resend.com";
const SITE = "https://convoneighborhood.com";
const DOMAINS = ["convoneighborhood.com", "news.convoneighborhood.com"];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: {
  "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" } });
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function html(body: string, foot: string) {
  const text = esc(body).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:#b5461a">${u}</a>`)
    .split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px">${p.replace(/\n/g, "<br>")}</p>`).join("");
  return `<!doctype html><html><body style="margin:0;background:#fff4e6"><div style="max-width:600px;margin:0 auto;padding:24px 16px;font:16px/1.6 Arial,sans-serif;color:#2f2219">` +
    `<img src="${SITE}/images/cvn-coin-256.png" width="56" height="56" alt="ConVo Neighborhood" style="display:block;margin:0 0 16px">` +
    `<div style="background:#fff;border-radius:14px;padding:24px">${text}</div><div style="padding:16px 8px;font-size:13px;color:#5a4a3e">${foot}</div></div></body></html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return json({});
  const key = (Deno.env.get("RESEND_API_KEY") || "").replace(/[^A-Za-z0-9_]/g, "");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: row } = await db.from("cvn_settings").select("value").eq("key", "mail").single();
  const settings = row?.value || {};
  const ask = await req.json().catch(() => ({}));
  const auth = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  if (ask?.check) {
    if (!key) return json({ ok: false, step: "key", message: "The delivery key has not been added yet." });
    const r = await fetch(`${API}/domains`, { headers: auth });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return json({ ok: false, step: "key", message: "The delivery key did not work. It needs full access." });
    const domains = DOMAINS.map((name) => ({ name, status: (d.data || []).find((x: any) => x.name === name)?.status || "not added" }));
    const connected = domains.every((x) => x.status === "verified");
    const { data: fresh } = await db.from("cvn_settings").select("value").eq("key", "mail").single();
    await db.from("cvn_settings").update({ value: { ...(fresh?.value || settings), connected } }).eq("key", "mail");
    return json({ ok: connected, step: connected ? "done" : "domains", domains, webhook: !!Deno.env.get("RESEND_WEBHOOK_SECRET") });
  }

  if (!key || !settings.connected) return json({ ok: false, sent: 0, message: "Outside email is not switched on." });
  const { data: batch, error } = await db.rpc("mail_claim", { p_max: 40 });
  if (error) return json({ ok: false, error: error.message }, 500);
  const { data: accounts } = await db.from("mail_accounts").select("id,address,display_name,kind");
  const from = new Map((accounts || []).map((a: any) => [a.id, a]));
  let sent = 0, failed = 0;
  for (const m of batch || []) {
    const a: any = from.get(m.account_id);
    const headers: Record<string, string> = {};
    let foot = `${esc(a.display_name)} · ConVo Neighborhood · <a href="${SITE}" style="color:#5a4a3e">convoneighborhood.com</a>`;
    let text = m.body;
    if (m.kind === "marketing") {
      const { data: c } = await db.from("mail_contacts").select("token,unsubscribed_at").eq("id", m.contact_id).single();
      if (!c || c.unsubscribed_at) { await db.from("mail_messages").update({ status: "cancelled" }).eq("id", m.id); continue; }
      const stop = `${SITE}/unsubscribe/${c.token}`;
      headers["List-Unsubscribe"] = `<${stop}>`;
      headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
      foot = `You get this because you asked for ConVo Neighborhood news. <a href="${stop}" style="color:#b5461a">Unsubscribe</a><br>ConVo Neighborhood · ${esc(settings.postal_address || "")}`;
      text += `\n\n--\nUnsubscribe: ${stop}\nConVo Neighborhood · ${settings.postal_address || ""}`;
    } else {
      const { data: last } = await db.from("mail_messages").select("rfc_message_id").eq("account_id", m.account_id).eq("counterpart", m.counterpart)
        .not("rfc_message_id", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (last?.rfc_message_id) { headers["In-Reply-To"] = last.rfc_message_id; headers["References"] = last.rfc_message_id; }
    }
    let r: Response, d: any;
    try {
      r = await fetch(`${API}/emails`, { method: "POST", headers: { ...auth, "Idempotency-Key": m.id }, body: JSON.stringify({
        from: `${a.display_name} <${a.address}>`, to: [m.counterpart], reply_to: a.kind === "marketing" ? "conversation@convoneighborhood.com" : a.address,
        subject: m.subject || "(no subject)", text, html: html(m.body, foot), headers }) });
      d = await r.json().catch(() => ({}));
    } catch { await db.from("mail_messages").update({ status: "queued" }).eq("id", m.id); continue; }
    if (r.ok && d.id) { sent++; await db.from("mail_messages").update({ status: "sent", sent_at: new Date().toISOString(), provider_id: d.id, error: null }).eq("id", m.id); }
    else if (r.status === 429 || r.status >= 500) { // busy or over the day's allowance: put it back without using up a try
      await db.from("mail_messages").update({ status: "queued", attempts: Math.max(0, m.attempts - 1), error: String(d?.message || r.status).slice(0, 300) }).eq("id", m.id);
    } else { failed++; await db.from("mail_messages").update({ status: "failed", error: String(d?.message || r.status).slice(0, 300) }).eq("id", m.id); }
    await wait(550);
  }
  return json({ ok: true, sent, failed });
});
