// How a buyer gets in line, in one place: pay in full (front of the line), hold a priority spot, or wait for free.
// The hold is credited to the order: the team takes it off the balance invoice.
// To change the amount: make a new price and Payment Link in Stripe, then update both lines here.
// While holdLink is empty, the hold option stays off the checkout page.
export const hold = 25;
export const holdLink = '';

// The date a paying customer will hear from us by: two business days out, skipping weekends.
export const REPLY_DAYS = 2;
export function replyBy(from = new Date()) {
  const d = new Date(from);
  for (let n = REPLY_DAYS; n > 0;) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() % 6) n -= 1;
  }
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}

// Ties the $25 payment in Stripe to the order saved in the Website inbox, for example HOLD-7K2M9Q.
export function holdCode() {
  const set = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return `HOLD-${[...crypto.getRandomValues(new Uint8Array(6))].map((n) => set[n % set.length]).join('')}`;
}
// A referral code goes in front, the way RefCapture.astro does it, so the holder still gets credit.
export function holdHref(link, code, email, ref = '') {
  const u = new URL(link);
  u.searchParams.set('client_reference_id', ref ? `${ref}__${code}` : code);
  if (email) u.searchParams.set('prefilled_email', email);
  return u.toString();
}

// The firm's real line of work, kept in the portal (work_outlook and work_order in its database).
// The publishable key is safe to show: it can only call what the database allows the public to call.
const URL_ = 'https://kdctghthbbdcnbvkdzdp.supabase.co/rest/v1/rpc/';
const KEY = 'sb_publishable_kyXYvRU076griKm0HCAlGQ_yrt9of90';
const read = (o) => {
  if (!o?.reply_by || !o?.week) return null;
  const at = (d) => new Date(`${d}T12:00:00`);
  return {
    reply: at(o.reply_by).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
    week: at(o.week).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }),
  };
};
async function rpc(name, body) {
  try {
    const r = await fetch(URL_ + name, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    return r.ok ? read(await r.json()) : null;
  } catch {
    return null;
  }
}
// Both return { reply, week } as words, or null if the portal did not answer.
export const outlook = (count) => rpc('work_outlook', { p_count: count });
export const placeOrder = ({ name, email, phone, spot, code, items, body }) => rpc('work_order', {
  p_name: name, p_email: email, p_phone: phone, p_spot: spot, p_code: code, p_items: items, p_body: body, p_ref: window.cvnRef || '',
});
