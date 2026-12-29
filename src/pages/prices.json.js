// Public price list for the portal's ads, so every ad shows the same prices as this website. Source: src/content.js.
import { managementPlans, services } from '../content.js';
import { launch } from '../launch.js';
import { loyalty } from '../loyalty.js';

export function GET() {
  const list = Object.fromEntries(services.filter((s) => s.tiers).map((s) => [s.id, {
    name: s.name, soon: !!s.comingSoon,
    tiers: s.tiers.map((t) => ({ id: t.id, name: t.name, price: t.price, ...(t.plan ? { monthly: managementPlans[t.plan].monthly } : {}) })),
  }]));
  return new Response(JSON.stringify({ services: list, loyalty, launch: launch.label }), { headers: { 'Content-Type': 'application/json' } });
}
