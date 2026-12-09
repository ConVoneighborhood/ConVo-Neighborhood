export const site = {
  name: 'ConVo Neighborhood',
  domain: 'convoneighborhood.com',
  url: 'https://convoneighborhood.com',
  email: 'convoneighborhood@gmail.com',
  phoneDisplay: '+1 (669) 386-7921',
  phoneHref: 'tel:+16693867921',
  city: 'Austin, Texas',
  // Our slogan. Shown as a branded quote (src/components/Slogan.astro) and in the footer.
  slogan: 'We just want to start the conversation… the rest is history!',
  services: ['Branding', 'Consulting', 'Business Development'],
  // A Box of Businesses (ABOB), our public brand. Listed in the business plan; confirm before launch.
  abobUrl: 'https://aboxofbusinesses.com',
  // Home page intro video. A placeholder until our own YouTube channel has videos: swap in the ID
  // (the part after "v=" in a YouTube link) and the title.
  introVideo: { id: 'aqz-KE-bpKQ', title: 'Meet ConVo Neighborhood', placeholder: true },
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

// Hamburger menu, in the order it opens.
export const nav = [
  { href: '/', label: 'Home' },
  { href: '/services/', label: 'Services' },
  { href: '/job-seekers/', label: 'Job Seekers' },
  { href: '/how-we-work/', label: 'How we work' },
  { href: '/neighborhood/', label: 'The Neighborhood' },
  { href: '/login', label: 'Neighborhood Portal' },
  { href: '/register', label: 'Create digital key' },
  { href: '/support/', label: 'Support' },
  { href: '/contact/', label: 'Contact' },
];

// The clickable icon band on the home page. Labels match the original site.
// The gold key now floats on every page instead (src/components/KeyFab.astro).
export const homeIcons = [
  { lottie: 'invest', label: 'Invest', href: 'abob', external: true },
  { lottie: 'neighborhood-portal', label: 'Neighborhood Portal', href: '/login' },
  { lottie: 'insurance', label: 'Insurance + Income Options', href: '/insurance/', comingSoon: true },
  { lottie: 'support', label: 'Support', href: '/support/' },
];

