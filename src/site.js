export const site = {
  name: 'ConVo Neighborhood',
  domain: 'convoneighborhood.com',
  url: 'https://convoneighborhood.com',
  email: 'convoneighborhood@gmail.com',
  phoneDisplay: '+1 (669) 386-7921',
  phoneHref: 'tel:+16693867921',
  city: 'Austin, Texas',
  services: ['Branding', 'Consulting', 'Business Development'],
  // A Box of Businesses (ABOB), our public brand. Listed in the business plan; confirm before launch.
  abobUrl: 'https://aboxofbusinesses.com',
};

// The firm's logo (the gold handshake coin). Use it everywhere, unaltered.
// cvn-coin-256.png is the same artwork at a lighter file size; cvn-coin.png is the original.
export const logo = { src: '/images/cvn-coin-256.png', alt: 'ConVo Neighborhood' };

// Hamburger menu, in the order it opens.
export const nav = [
  { href: '/', label: 'Home' },
  { href: '/services/', label: 'Services' },
  { href: '/how-we-work/', label: 'How we work' },
  { href: '/neighborhood/', label: 'The Neighborhood' },
  { href: '/portal/', label: 'Neighborhood Portal' },
  { href: '/create-key/', label: 'Create digital key' },
  { href: '/support/', label: 'Support' },
  { href: '/contact/', label: 'Contact' },
];

// The clickable icon band on the home page. Labels match the original site.
// The gold key now floats on every page instead (src/components/KeyFab.astro).
export const homeIcons = [
  { lottie: 'invest', label: 'Invest', href: 'abob', external: true },
  { lottie: 'neighborhood-portal', label: 'Neighborhood Portal', href: '/portal/' },
  { lottie: 'insurance', label: 'Insurance + Income Options', href: '/insurance/', comingSoon: true },
  { lottie: 'support', label: 'Support', href: '/support/' },
];

// Account types for the Neighborhood Portal and digital keys (from the Portal Login Map).
export const accountTypes = [
  { value: 'neighbor', label: 'Neighbor' },
  { value: 'kinfolk', label: 'Kinfolk' },
  { value: 'resident', label: 'Resident' },
  { value: 'job-seeker', label: 'Job Seeker' },
  { value: 'admin-assistant', label: 'Admin Assistant' },
  { value: 'board', label: 'Board of Directors' },
  { value: 'c-suite', label: 'C-Suite' },
  { value: 'part-owner', label: 'Part Owner' },
  { value: 'owner', label: 'Owner' },
];
