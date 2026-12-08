// Checkout links for "Buy now" buttons, keyed as "<service id>/<tier id>".
// Paste a Stripe Payment Link (https://buy.stripe.com/...) for each tier once the Stripe account is set up.
// Until a link is filled in, the button opens the contact form with the service and tier filled in.
export const paymentLinks = {
  'website/essential': '',
  'website/plus': '',
  'website/premium': '',
  'logo/essential': '',
  'logo/plus': '',
  'logo/premium': '',
  'product/essential': '',
  'product/plus': '',
  'product/premium': '',
  'apparel/essential': '',
  'apparel/plus': '',
  'apparel/premium': '',
  'social/essential': '',
  'social/plus': '',
  'social/premium': '',
  'print/essential': '',
  'print/plus': '',
  'print/premium': '',
};

export function checkoutHref(service, tier) {
  const link = paymentLinks[`${service.id}/${tier.id}`];
  if (link) return link;
  const q = new URLSearchParams({ topic: 'order', service: service.name, tier: `${tier.name} ($${tier.price.toLocaleString('en-US')})` });
  return `/contact/?${q}`;
}

export function quoteHref(service) {
  return `/contact/?${new URLSearchParams({ topic: 'quote', service: service.name })}`;
}
