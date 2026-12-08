// Prints dist/pricing/index.html to public/convo-neighborhood-pricing.pdf.
// Run after `npm run build` whenever prices change, then build again so the PDF ships:
//   npm run build && node scripts/build-pricing-pdf.cjs && npm run build
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'dist');
const out = path.join(__dirname, '..', 'public', 'convo-neighborhood-pricing.pdf');
const types = { '.html': 'text/html', '.png': 'image/png', '.css': 'text/css', '.js': 'text/javascript' };

const server = http
  .createServer((req, res) => {
    let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(root) || !fs.existsSync(file)) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  })
  .listen(0, async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(`http://localhost:${server.address().port}/pricing/`, { waitUntil: 'networkidle' });
    await page.pdf({ path: out, format: 'Letter', printBackground: true, preferCSSPageSize: true });
    await browser.close();
    server.close();
    console.log('wrote', path.relative(process.cwd(), out));
  });
