// Checkout links for "Buy now" buttons, keyed as "<service id>/<tier id>".
// Live Stripe Payment Links (created December 2026; each product in Stripe carries metadata cvn_key = this key).
// To change a price: make a new price and Payment Link in Stripe, then paste the new link here.
// Until a link is filled in, the button opens the contact form with the service and tier filled in.
export const paymentLinks = {
  'website/essential': 'https://buy.stripe.com/5kQfZh8En9Fe5wOay5bQY07',
  'website/plus': 'https://buy.stripe.com/3cI14n8Eng3C4sK9u1bQY08',
  'website/premium': 'https://buy.stripe.com/4gMfZh5sbbNm3oG5dLbQY09',
  'logo/essential': 'https://buy.stripe.com/fZu5kDbQz4kUgbs7lTbQY0a',
  'logo/plus': 'https://buy.stripe.com/fZu28r7Aj6t20cu9u1bQY0b',
  'logo/premium': 'https://buy.stripe.com/aFa4gzcUD3gQ7EW8pXbQY0c',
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

export function checkoutHref(service, tier) {
  if (service.comingSoon) return '/contact/';
  const link = paymentLinks[`${service.id}/${tier.id}`];
  if (link) return link;
  const q = new URLSearchParams({ topic: 'order', service: service.name, tier: `${tier.name} ($${tier.price.toLocaleString('en-US')})` });
  return `/contact/?${q}`;
}

export function quoteHref(service) {
  return `/contact/?${new URLSearchParams({ topic: 'quote', service: service.name })}`;
}
