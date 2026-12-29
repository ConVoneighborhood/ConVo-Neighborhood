// One payment for the whole order. Turns on when STRIPE_SECRET_KEY is set in Vercel; until then the checkout page
// uses the existing Payment Links, one per service. Prices are always worked out here, never taken from the browser.
import { clean, dueToday, lines } from '../src/order.js';

const SITES = ['https://convoneighborhood.com', 'https://www.convoneighborhood.com', 'https://convo-neighborhood.vercel.app'];
const recurring = { monthly: ['month', 1], quarterly: ['month', 3], yearly: ['year', 1] };

// A referral code (for example neighbor-3) is passed to Stripe so the sale is credited to its holder every time they pay.
const refOf = (v) => (/^(neighbor|kinfolk|resident|team)-\d+$/.test(String(v || '')) ? String(v) : '');

export function sessionParams(order, site, ref = '') {
  const list = lines(order).filter((l) => !l.quote);
  const p = new URLSearchParams();
  const items = [];
  for (const l of list) {
    if (l.website) {
      const w = l.website;
      items.push([`${l.name}, ${w.tier.name}: build fee`, w.build], [w.plan.name, w.recurring, recurring[w.cycle.id]]);
    } else items.push([`${l.name}, ${l.level}`, l.today]);
  }
  items.forEach(([name, dollars, every], i) => {
    const at = `line_items[${i}]`;
    p.set(`${at}[quantity]`, '1');
    p.set(`${at}[price_data][currency]`, 'usd');
    p.set(`${at}[price_data][unit_amount]`, String(Math.round(dollars * 100)));
    p.set(`${at}[price_data][product_data][name]`, name);
    if (every) {
      p.set(`${at}[price_data][recurring][interval]`, every[0]);
      p.set(`${at}[price_data][recurring][interval_count]`, String(every[1]));
    }
  });
  p.set('mode', items.some((i) => i[2]) ? 'subscription' : 'payment');
  p.set('allow_promotion_codes', 'true');
  p.set('success_url', `${site}/checkout/?paid=1`);
  p.set('cancel_url', `${site}/checkout/`);
  p.set('metadata[brand]', 'ConVo Neighborhood');
  if (ref) { p.set('client_reference_id', ref); p.set('metadata[referral_code]', ref); }
  list.forEach((l, i) => p.set(`metadata[item_${i + 1}]`, [l.name, l.level, ...l.notes].join(' | ').slice(0, 500)));
  return { params: p, total: dueToday(list), count: items.length };
}

export default async function handler(req, res) {
  const key = process.env.STRIPE_SECRET_KEY;
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'GET') return res.status(200).json({ ready: !!key });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Not allowed' });
  if (!key) return res.status(503).json({ error: 'Not set up yet' });
  if (!SITES.includes(req.headers.origin)) return res.status(403).json({ error: 'Not allowed' });
  let order, ref;
  try { const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; order = clean(body); ref = refOf(body?.ref); } catch { return res.status(400).json({ error: 'Bad order' }); }
  const { params, count } = sessionParams(order, req.headers.origin, ref);
  if (!count) return res.status(400).json({ error: 'Nothing to pay for' });
  try {
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
    });
    const session = await r.json();
    if (!r.ok) { console.error('Stripe:', session.error?.message); return res.status(502).json({ error: 'Payment could not start' }); }
    return res.status(200).json({ url: session.url });
  } catch (e) {
    console.error('Stripe:', e.message);
    return res.status(502).json({ error: 'Payment could not start' });
  }
}
