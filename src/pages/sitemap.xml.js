// The list of public pages that search engines (Google, Bing) read: https://convoneighborhood.com/sitemap.xml
// Pages marked noindex (Careers, Pricing) and the private Neighborhood Portal are left out on purpose.
import { site } from '../site.js';
import { services } from '../content.js';

const pages = [
  '/', '/services/', '/our-work/', '/coming-soon/', '/build/', '/how-we-work/', '/neighborhood/', '/events/', '/job-seekers/', '/insurance/',
  '/support/', '/support/lifestyle/', '/tpotpc/', '/invest/', '/contact/', '/create-key/', '/privacy/', '/terms/',
  ...services.filter((s) => !s.external && !s.locked).map((s) => `/services/${s.id}/`),
];

export function GET() {
  const today = new Date().toISOString().slice(0, 10);
  const urls = pages
    .map((p) => {
      const priority = p === '/' ? '1.0' : p.startsWith('/services') ? '0.8' : p === '/privacy/' || p === '/terms/' ? '0.3' : '0.6';
      return `  <url><loc>${new URL(p, site.url).href}</loc><lastmod>${today}</lastmod><priority>${priority}</priority></url>`;
    })
    .join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
}
