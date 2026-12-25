# ConVo Neighborhood

The website for ConVo Neighborhood, a brand and digital consultancy (branding, website and app development, consulting and business development) serving contractors, brand ambassadors and partners worldwide. Business mailing address in Austin, Texas.
Live at [convoneighborhood.com](https://convoneighborhood.com) once the domain is connected.

## How it's built

- [Astro](https://astro.build) static site, hosted on Vercel.
- Look: styled after the original convoneighborhood.com home page: orange header and hero, brown icon band,
  white-rimmed pill buttons, Roboto headlines, Open Sans text and Merriweather labels.
- Logo: the gold handshake coin (`public/images/cvn-coin.png`). Use it unaltered everywhere.
- Animations: [Lottie](https://airbnb.io/lottie/) files in `public/lottie/`, played with lottie-web.

## Where things live

| What | File |
| --- | --- |
| Phone, email, city, menu links | `src/site.js` |
| Services, steps, packages, Neighborhood terms | `src/content.js` |
| Brand colors and fonts | `src/styles/global.css` |
| Pages | `src/pages/` |
| Home icon band (labels, links) and account types | `src/site.js` |
| Services: details, prices and tiers (one page each at `/services/<id>/`) | `src/content.js` (`services`) |
| Master pricing list popup | `src/components/PricingDialog.astro` |
| Floating gold key (sign in / create digital key) | `src/components/KeyFab.astro` |
| Side buttons: the key, Shop / Keep shopping, and Check out (only while an order is started) | `src/components/SideButtons.astro` |
| Hire a Financial Broker landing page (coming soon, not linked yet) | `src/pages/services/broker.astro` |
| Our Workshop (Events) page and its photos | `src/pages/services/workshop.astro`, `public/images/events/` |
| Business consultant animation | `public/lottie/consultant-man.json`, built by `scripts/build-consultant.py` |
| Neighborhood banner at the top of every page | `src/components/HoodBanner.astro` |
| Checkout links for "Buy now" (Stripe Payment Links) | `src/payments.js` |
| Order builder: page buttons, extras, price rules | `src/order.js`, `src/pages/build.astro` |
| Checkout page, and the one-payment function (needs `STRIPE_SECRET_KEY` in Vercel) | `src/pages/checkout.astro`, `api/checkout.js` |
| Logo and images | `public/images/`, `public/favicon.png` |
| Lottie animations | `public/lottie/`, built by `scripts/build-lotties.py` from `design/lottie-src/` |
| Print shop animation (print service and loyalty offer) | `public/lottie/print-shop.json`, built by `scripts/build-print-shop.py` |

## Run it

```bash
npm install
npm run dev
```

`npm run build` writes the finished site to `dist/`.

To rebuild the animations after changing artwork in `design/lottie-src/`:

```bash
python3 scripts/build-lotties.py
```

The website-services animation is built from cut-out parts of the illustration so the man can move. To re-cut them
(needs `pip install opencv-python-headless`):

```bash
python3 scripts/split-web-builder.py
```

The downloadable price list (`public/convo-neighborhood-pricing.pdf`) is printed from the `/pricing/` page. After
changing prices:

```bash
npm run build && node scripts/build-pricing-pdf.cjs && npm run build
```
