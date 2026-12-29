// The loyalty offer on Print Design + Branding: change the amount or the levels here and it changes everywhere,
// including the ads in the portal (they read /prices.json).
// Packaging is a separate service (Product Design + Branding). It is always full price and never discounted.
export const loyalty = { service: 'print', off: 100, tiers: ['plus', 'premium'] };
export const afterLoyalty = (t) => t.price - (loyalty.tiers.includes(t.id) ? loyalty.off : 0);
