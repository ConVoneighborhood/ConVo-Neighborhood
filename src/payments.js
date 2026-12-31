// Checkout links for "Buy now" buttons, keyed as "<service id>/<tier id>".
// Live Stripe Payment Links (created December 2026; each product in Stripe carries metadata cvn_key = this key).
// To change a price: make a new price and Payment Link in Stripe, then paste the new link here.
// Until a link is filled in, the button opens the contact form with the service and tier filled in.
export const paymentLinks = {
  // Website & App Development: build fee + management plan, one link per billing choice.
  'website/starter/monthly': 'https://buy.stripe.com/fZucN5aMv04Egbs0XvbQY0y',
  'website/starter/quarterly': 'https://buy.stripe.com/4gM7sL4o7bNmgbsbC9bQY0z',
  'website/starter/yearly': 'https://buy.stripe.com/9B600j4o718I5wO49HbQY0A',
  'website/essential/monthly': 'https://buy.stripe.com/5kQ5kD4o73gQ1gy8pXbQY0p',
  'website/essential/quarterly': 'https://buy.stripe.com/5kQ6oH6wfaJi4sK49HbQY0q',
  'website/essential/yearly': 'https://buy.stripe.com/aFa28r3k37x68J049HbQY0r',
  'website/plus/monthly': 'https://buy.stripe.com/8x27sLdYHg3C5wOcGdbQY0s',
  'website/plus/quarterly': 'https://buy.stripe.com/8x27sL5sb3gQ6AScGdbQY0t',
  'website/plus/yearly': 'https://buy.stripe.com/6oU9AT6wf6t22kCay5bQY0u',
  'website/premium/monthly': 'https://buy.stripe.com/6oUcN5dYH18I5wO8pXbQY0v',
  'website/premium/quarterly': 'https://buy.stripe.com/7sY28r3k38Ba2kC5dLbQY0w',
  'website/premium/yearly': 'https://buy.stripe.com/5kQ28rf2LcRq0cufSpbQY0x',
  'logo/starter': 'https://buy.stripe.com/dRm4gz7Aj8Ba8J021zbQY0B',
  'logo/essential': 'https://buy.stripe.com/fZu5kDbQz4kUgbs7lTbQY0a',
  'logo/plus': 'https://buy.stripe.com/fZu28r7Aj6t20cu9u1bQY0b',
  'logo/premium': 'https://buy.stripe.com/aFa4gzcUD3gQ7EW8pXbQY0c',
  'product/starter': 'https://buy.stripe.com/7sY9AT2fZ9FegbsfSpbQY0C',
  'product/essential': 'https://buy.stripe.com/eVqdR98Eng3C8J021zbQY0d',
  'product/plus': 'https://buy.stripe.com/aFa9AT07RbNm2kCeOlbQY0e',
  'product/premium': 'https://buy.stripe.com/aFa14nbQz7x6gbs7lTbQY0f',
  'apparel/essential': 'https://buy.stripe.com/14A5kD4o704E5wO5dLbQY0g',
  'apparel/plus': 'https://buy.stripe.com/4gM7sL07R3gQ6ASgWtbQY0h',
  'apparel/premium': 'https://buy.stripe.com/7sYbJ107R18I6AS21zbQY0i',
  'social/essential': 'https://buy.stripe.com/3cIfZh9Irg3C3oG9u1bQY0j',
  'social/plus': 'https://buy.stripe.com/eVq9AT3k38BaaR8bC9bQY0k',
  'social/premium': 'https://buy.stripe.com/28E14nf2LcRqe3kgWtbQY0l',
  'print/essential': 'https://buy.stripe.com/3cIaEX6wf5oY6AS9u1bQY0m',
  'print/plus': 'https://buy.stripe.com/eVq3cvf2LcRq7EWgWtbQY0n',
  'print/premium': 'https://buy.stripe.com/dRm5kD3k38Ba7EWfSpbQY0o',
};

// Card payments on the website. While this is false, prices still show and people can order everything, but nothing is
// charged: orders go in line and are invoiced later. Turn it on after Texas sales tax is set up in Stripe
// (Owner and Admin checklist) and every link above collects it.
export const payNow = false;

export function checkoutHref(service, tier, cycle) {
  if (service.comingSoon) return '/contact/';
  if (!payNow) return `/build/#${service.id}`;
  const link = paymentLinks[cycle ? `${service.id}/${tier.id}/${cycle}` : `${service.id}/${tier.id}`];
  if (link) return link;
  const q = new URLSearchParams({ topic: 'order', service: service.name, tier: `${tier.name} ($${tier.price.toLocaleString('en-US')})` });
  return `/contact/?${q}`;
}
