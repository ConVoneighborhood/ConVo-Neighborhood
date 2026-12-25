// The buyer's order: one set of rules used by the builder, the checkout page and the payment function (api/checkout.js).
// Every price comes from src/content.js (the master price sheet). Nothing here sets a price.
import { billingCycles, managementPlans, services } from './content.js';
import { checkoutHref, paymentLinks } from './payments.js';

export const money = (n) => `$${n.toLocaleString('en-US')}`;
export const website = services.find((s) => s.id === 'website');
export const designServices = services.filter((s) => s.tiers && s.id !== 'website' && !s.comingSoon);
export const quoteServices = services.filter((s) => !s.tiers && !s.external && !s.comingSoon);

// Page buttons for the website builder. Add or rename pages here.
export const pageOptions = [
  ['home', 'Home'], ['home2', 'Home 2'], ['about', 'About'], ['bio', 'Bio'], ['services', 'Services'],
  ['contact', 'Contact'], ['pricing', 'Pricing'], ['booking', 'Booking'], ['gallery', 'Gallery'], ['portfolio', 'Portfolio'],
  ['reviews', 'Reviews'], ['faq', 'FAQ'], ['blog', 'Blog'], ['events', 'Events'], ['team', 'Team'],
  ['shop', 'Shop'], ['careers', 'Careers'], ['press', 'Press'], ['resources', 'Resources'], ['policies', 'Policies'],
];
// Extras, and the lowest website level that includes each one (0 Starter, 1 Essential, 2 Plus, 3 Premium), from the price sheet.
export const featureOptions = [
  ['forms', 'Contact forms', 0], ['seo', 'SEO setup', 0],
  ['store', 'Online store', 2], ['cms', 'Content manager', 2], ['payments', 'Online payments', 2],
  ['bookings', 'Booking system', 2], ['automation', 'Email automation', 2], ['connect', 'Connect my tools', 2],
  ['logins', 'Logins and roles', 3], ['dashboards', 'Dashboards', 3], ['portal', 'Client portal', 3],
  ['database', 'Database', 3], ['ai', 'AI workflows', 3],
];
export const pageLimits = [3, 7, 15, Infinity]; // Starter up to 3 pages, Essential up to 7, Plus up to 15, Premium 16 and up
export const MAX_EXTRA = 40;

const known = (list, opts) => [...new Set(Array.isArray(list) ? list : [])].filter((x) => opts.some(([id]) => id === x));

// Cleans anything read from storage or sent to the server, so only real options and prices are ever used.
export function clean(o) {
  const order = { website: null, design: {}, quotes: [] };
  if (o?.website) {
    const w = o.website;
    order.website = {
      pages: known(w.pages, pageOptions),
      extra: Math.min(MAX_EXTRA, Math.max(0, Math.floor(Number(w.extra)) || 0)),
      features: known(w.features, featureOptions),
      cycle: billingCycles.some((c) => c.id === w.cycle) ? w.cycle : 'monthly',
    };
  }
  for (const s of designServices) if (s.tiers.some((t) => t.id === o?.design?.[s.id])) order.design[s.id] = o.design[s.id];
  order.quotes = quoteServices.map((s) => s.id).filter((id) => Array.isArray(o?.quotes) && o.quotes.includes(id));
  return order;
}

export function priceWebsite(w) {
  const pages = w.pages.length + w.extra;
  const byPages = pageLimits.findIndex((max) => pages <= max);
  const byFeatures = Math.max(0, ...w.features.map((f) => featureOptions.find(([id]) => id === f)[2]));
  const level = Math.max(byPages, byFeatures);
  const tier = website.tiers[level];
  const plan = managementPlans[tier.plan];
  const cycle = billingCycles.find((c) => c.id === w.cycle);
  return { pages, level, tier, plan, cycle, build: tier.price, recurring: plan[w.cycle], today: tier.price + plan[w.cycle] };
}

const label = (list, opts) => list.map((id) => opts.find(([x]) => x === id)[1]);

export function lines(order) {
  const out = [];
  if (order.website) {
    const p = priceWebsite(order.website);
    const names = label(order.website.pages, pageOptions);
    if (order.website.extra) names.push(`${order.website.extra} more`);
    const extras = label(order.website.features, featureOptions);
    // A reference Stripe keeps with the payment, so the pages picked travel with it (letters, numbers, - and _ only).
    const ref = ['web', order.website.pages.join('-'), `x${order.website.extra}`, order.website.features.join('-')].join('_').slice(0, 200);
    out.push({
      key: 'website', id: 'website', name: website.name, level: p.tier.name, today: p.today, recurring: p.recurring, per: p.cycle.per, website: p,
      notes: [`${p.pages} ${p.pages === 1 ? 'page' : 'pages'}: ${names.join(', ') || 'none picked yet'}`, ...(extras.length ? [`Extras: ${extras.join(', ')}`] : []), `Ready in ${p.tier.days} business days`],
      // No Stripe link for this level yet: the contact form opens with the service and level filled in.
      ...(paymentLinks[`website/${p.tier.id}/${p.cycle.id}`]
        ? { link: `${paymentLinks[`website/${p.tier.id}/${p.cycle.id}`]}?client_reference_id=${ref}` }
        : { link: checkoutHref(website, p.tier, p.cycle.id), byContact: true }),
    });
  }
  for (const s of designServices) {
    const t = s.tiers.find((x) => x.id === order.design[s.id]);
    if (t) out.push({ key: `design:${s.id}`, id: s.id, name: s.name, level: t.name, today: t.price, notes: [], link: checkoutHref(s, t), byContact: !paymentLinks[`${s.id}/${t.id}`] });
  }
  for (const id of order.quotes) out.push({ key: `quote:${id}`, id, name: services.find((s) => s.id === id).name, quote: true, notes: [] });
  return out;
}

export const dueToday = (list) => list.reduce((sum, l) => sum + (l.today || 0), 0);

export function summary(order) {
  const list = lines(order);
  return list.map((l) => `- ${l.name}${l.quote ? ' (quote please)' : `, ${l.level}, ${money(l.today)} today${l.recurring ? `, then ${money(l.recurring)}${l.per}` : ''}`}${l.notes.length ? `\n  ${l.notes.join('\n  ')}` : ''}`).join('\n')
    + `\nTotal today: ${money(dueToday(list))}`;
}

// The order is kept on the buyer's own device until they pay or clear it.
const KEY = 'cvn-order';
let memory = null;
export function load() {
  try { return clean(JSON.parse(localStorage.getItem(KEY)) || memory); } catch { return clean(memory); }
}
export function save(order) {
  memory = clean(order);
  try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch { /* private mode: kept for this page only */ }
  // Tells the side buttons (SideButtons.astro) that the order changed.
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('cvn-order', { detail: memory }));
  return memory;
}
export function remove(order, key) {
  const next = clean(order);
  const [kind, id] = key.split(':');
  if (kind === 'website') next.website = null;
  if (kind === 'design') delete next.design[id];
  if (kind === 'quote') next.quotes = next.quotes.filter((q) => q !== id);
  return next;
}
