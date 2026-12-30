// CVN Mail webhook: Resend calls this when an email arrives, is delivered, bounces or is marked as spam.
// Every call is checked against RESEND_WEBHOOK_SECRET (Supabase > Edge Functions > Secrets), so nobody can fake one.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function genuine(raw: string, h: Headers, secret: string) {
  const id = h.get("svix-id"), ts = h.get("svix-timestamp"), sigs = h.get("svix-signature");
  if (!id || !ts || !sigs || !(Math.abs(Date.now() / 1000 - Number(ts)) < 300)) return false;
  const key = await crypto.subtle.importKey("raw", b64(secret.replace(/^whsec_/, "")), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const data = new TextEncoder().encode(`${id}.${ts}.${raw}`);
  for (const s of sigs.split(" ")) {
    const [v, sig] = s.split(",");
    try { if (v === "v1" && await crypto.subtle.verify("HMAC", key, b64(sig), data)) return true; } catch { /* not a usable signature */ }
  }
  return false;
}
const plain = (h: string) => h.replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d)>/gi, "\n").replace(/<[^>]*>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\n{3,}/g, "\n\n").trim();
const address = (s: string) => (s.match(/<([^<>]+)>\s*$/)?.[1] || s).trim().toLowerCase();
const person = (s: string) => (/<[^<>]+>\s*$/.test(s) ? s.replace(/<[^<>]+>\s*$/, "").replace(/^["\s]+|["\s]+$/g, "") : "").slice(0, 120);

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET") || "";
  const raw = await req.text();
  if (!secret || raw.length > 1_000_000 || !(await genuine(raw, req.headers, secret.trim()))) return new Response("no", { status: 401 });
  const e = JSON.parse(raw), d = e.data || {};
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  if (["email.delivered", "email.bounced", "email.complained"].includes(e.type)) {
    const { error } = await db.rpc("mail_event", { p_provider: d.email_id, p_type: e.type.slice(6), p_at: e.created_at || new Date().toISOString() });
    return new Response(error ? "retry" : "ok", { status: error ? 500 : 200 });
  }
  if (e.type !== "email.received") return new Response("ok");

  // The notice carries no text, so fetch the message itself.
  const key = (Deno.env.get("RESEND_API_KEY") || "").replace(/[^A-Za-z0-9_]/g, "");
  const r = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(d.email_id)}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!r.ok) return new Response("retry", { status: 500 });
  const full = await r.json();
  const to = [...(d.to || []), ...(d.cc || []), ...(d.bcc || [])].map((x: string) => address(String(x)));
  const { data: accounts } = await db.from("mail_accounts").select("id,address,kind,active");
  const list = accounts || [];
  const office = list.find((a: any) => a.kind === "office");
  let hit = list.filter((a: any) => a.active && a.kind !== "marketing" && to.includes(a.address));
  if (!hit.length) hit = [office]; // unknown or closed address, or a reply to marketing: the master office sees it
  const from = String(d.from || full.from || "");
  const body = String(full.text || plain(String(full.html || ""))).replace(/\u0000/g, "").slice(0, 100000);
  for (const a of hit) {
    const { error } = await db.from("mail_messages").insert({ account_id: a.id, direction: "in", status: "received", counterpart: address(from).slice(0, 254), counterpart_name: person(from),
      subject: String(d.subject || "").slice(0, 300), body, provider_id: d.email_id, rfc_message_id: d.message_id || full.message_id || null, has_attachments: !!(d.attachments || []).length });
    if (error && error.code !== "23505") return new Response("retry", { status: 500 }); // 23505: already saved
  }
  return new Response("ok");
});
