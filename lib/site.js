// The portal is served through the ConVo Neighborhood website's address (the website forwards the portal's
// pages to this app), so people only ever see one address. All redirects point at the website address.
// When the domain is connected, set NEXT_PUBLIC_SITE_URL in Vercel (or change the fallback below).
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://convo-neighborhood.vercel.app').replace(/\/$/, '');

// This app's own Vercel address. Anyone who lands on it directly is sent to the same page on SITE_URL.
export const PORTAL_HOST = 'convo-neighborhood-portal.vercel.app';
