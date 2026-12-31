export const site = {
  name: 'ConVo Neighborhood',
  domain: 'convoneighborhood.com',
  url: 'https://convoneighborhood.com',
  email: 'convoneighborhood@gmail.com',
  // What we are, shown under the business name in the header and everywhere the brand appears.
  tagline: 'Brand and Digital Consultancy',
  // Who we serve.
  audience: 'Serving business owners, job seekers, contractors and partners worldwide',
  phoneDisplay: '(404) 579-5849',
  phoneIntl: '+1 (404) 579-5849',
  phoneHref: 'tel:+14045795849',
  // The text link opens the phone's messages app with a short note filled in (works on iPhone and Android).
  smsHref: 'sms:+14045795849?&body=' + encodeURIComponent('Hi ConVo Neighborhood! I am notifying a consultant for service interest purposes.'),
  // Austin is a business mailing address only: we have no walk-in office.
  // Fill in mailingStreet (for example a P.O. Box) when it is ready; it then shows on Contact, Terms and Privacy.
  mailingStreet: '',
  mailingCity: 'Austin, TX',
  city: 'Austin, Texas',
  // Our slogan. Shown as a branded quote (src/components/Slogan.astro) and in the footer.
  slogan: 'We just want to start the conversation… the rest is history!',
  services: ['Branding', 'Website & App Development', 'Consulting', 'Business Development'],
  // A Box of Businesses (ABOB), our public brand. Listed in the business plan; confirm before launch.
  abobUrl: 'https://aboxofbusinesses.com',
  // Our intro video, hosted on this site (public/video/). It plays on the home page and on every service page
  // that has no video of its own. To use YouTube instead, replace src and poster with
  // id: 'the part after "v=" in the YouTube link'.
  introVideo: { src: '/video/meet-convo-neighborhood.mp4', poster: '/video/meet-convo-neighborhood.jpg', title: 'Meet ConVo Neighborhood' },
};

// The four developer photos, animated (public/lottie/photo-*.json), used as brand imagery around the site.
export const studioPhotos = [
  { lottie: 'photo-equipment', title: 'The design studio', short: 'Design', text: 'Logos, products, apparel and print, made by hand and by machine.', href: '/services/logo/' },
  { lottie: 'photo-tech', title: 'The web lab', short: 'Web Lab', text: 'Websites and digital tools, built and tested in-house.', href: '/services/website/' },
  { lottie: 'photo-typing', title: 'The writing desk', short: 'Writing', text: 'Business plans, contracts and ghostwriting, drafted with care.', href: '/services/business-plan/' },
  { lottie: 'photo-professional', title: 'The consulting room', short: 'Consulting', text: 'One-on-one strategy with a consultant who knows your business.', href: '/services/consultant/' },
];

// The firm's logo (the gold handshake coin). Use it everywhere, unaltered.
// cvn-coin-256.png is the same artwork at a lighter file size; cvn-coin.png is the original.
export const logo = { src: '/images/cvn-coin-256.png', alt: 'ConVo Neighborhood' };

// Our social media. Tumblr is the main one and is shown first and largest.
// Paste each account's link into href when the account is ready; until then it shows as "coming soon".
// WhatsApp already works: it opens a chat with our business number.
export const social = [
  { id: 'tumblr', label: 'Tumblr', main: true, href: '' },
  { id: 'whatsapp', label: 'WhatsApp', href: 'https://wa.me/14045795849' },
  { id: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/convoneighborhood/' },
  { id: 'x', label: 'X (Twitter)', href: '' },
  { id: 'facebook', label: 'Facebook', href: '' },
  { id: 'tiktok', label: 'TikTok', href: '' },
];

// Hamburger menu, in the order it opens. The gold key (sign up, no words on it), Build Your Order (the silver wrench) and Check Out
// (the golden ticket) are buttons under the list, in src/components/Header.astro.
export const nav = [
  { href: '/', label: 'Home' },
  { href: '/how-we-work/', label: 'How We Work' },
  { href: '/neighborhood/', label: 'The Digital Neighborhood', caption: 'Neighbors: our clients' },
  { href: '/careers/', label: 'Residents', caption: 'Our contractors' },
  { href: '/neighborhood/#join', label: 'Kinfolk', caption: 'Our partners' },
  { href: '/events/', label: 'Our Workshop' },
  { href: '/services/', label: 'Services' },
  { href: '/login', label: 'Neighborhood Portal' },
  { href: '/support/', label: 'Support' },
  { href: '/contact/', label: 'Contact' },
];

// Every page stays reachable from the bottom of the site.
export const footerNav = [
  { href: '/services/', label: 'Services' },
  { href: '/our-work/', label: 'Our Work' },
  { href: '/coming-soon/', label: 'Coming Soon' },
  { href: '/build/', label: 'Build Your Order' },
  { href: '/checkout/', label: 'Check Out' },
  { href: '/how-we-work/', label: 'How We Work' },
  { href: '/neighborhood/', label: 'The Digital Neighborhood' },
  { href: '/events/', label: 'Our Workshop (Events)' },
  { href: '/login', label: 'Neighborhood Portal' },
  { href: '/register', label: 'Sign up for the Neighborhood' },
  { href: '/support/', label: 'Support' },
  { href: '/contact/', label: 'Contact' },
];

// The clickable icon band on the home page. Labels match the original site.
// The gold key now floats on every page instead (src/components/KeyFab.astro).
export const homeIcons = [
  { lottie: 'invest', label: 'Invest', href: '/invest/' },
  { lottie: 'neighborhood-portal', label: 'Neighborhood Portal', href: '/login' },
  { lottie: 'insurance', label: 'Insurance + Income Options', href: '/insurance/', comingSoon: true },
  { lottie: 'support', label: 'Support', href: '/support/' },
];

