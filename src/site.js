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
  // The Neighborhood Portal app (Supabase accounts, Google sign-in). Change to the portal's own domain once connected.
  portalUrl: 'https://convo-neighborhood-portal.vercel.app',
  // Home page intro video. A placeholder until our own YouTube channel has videos: swap in the ID
  // (the part after "v=" in a YouTube link) and the title.
  introVideo: { id: 'aqz-KE-bpKQ', title: 'Meet ConVo Neighborhood', placeholder: true },
};

// The four developer photos, animated (public/lottie/photo-*.json), used as brand imagery around the site.
export const studioPhotos = [
  { lottie: 'photo-equipment', title: 'The design studio', text: 'Logos, products, apparel and print, made by hand and by machine.', href: '/services/logo/' },
  { lottie: 'photo-tech', title: 'The web lab', text: 'Websites and digital tools, built and tested in-house.', href: '/services/website/' },
  { lottie: 'photo-typing', title: 'The writing desk', text: 'Business plans, contracts and ghostwriting, drafted with care.', href: '/services/business-plan/' },
  { lottie: 'photo-professional', title: 'The consulting room', text: 'One-on-one strategy with a consultant who knows your business.', href: '/services/consultant/' },
];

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
// Our own words come with their everyday meaning so first-time visitors know which to pick.
export const accountTypes = [
  { value: 'neighbor', label: 'Neighbor – also known as prospect, customer or client', short: 'Neighbor',
    about: 'You came to us with an idea or a project. Your home portal: project status, files, invoices and messages.' },
  { value: 'job-seeker', label: 'Job Seeker', short: 'Job Seeker',
    about: 'You want help finding work or changing careers. Your home portal: career plan, vision board, coaching sessions and applications.' },
  { value: 'resident', label: 'Resident – also known as contractor', short: 'Resident',
    about: 'You do the work with us as an independent contractor. Your home portal: task board, training hub, mentor and deadlines. Opens after approval.' },
  { value: 'kinfolk', label: 'Kinfolk – also known as partner or brand ambassador', short: 'Kinfolk',
    about: 'You partner with us, mentor or represent the brand. Your home portal: partnership board, referrals and shared projects. Opens after approval.' },
  { value: 'admin-assistant', label: 'Admin Assistant', short: 'Admin Assistant',
    about: 'You support the Owner on the firm team. Your home portal: approvals, member registry, calendar and meeting log. Approved by the Owner.' },
  { value: 'mentor', label: 'Mentor', short: 'Mentor', signup: false,
    about: 'You train and grade Residents. Your home portal: grading queue, Resident progress and reviews. Set by the Owner.' },
  { value: 'supervisor', label: 'Supervisor', short: 'Supervisor', signup: false,
    about: 'You lead a team of Residents. Your home portal: grading queue, Resident progress and reviews. Set by the Owner.' },
  { value: 'c-suite', label: 'C-Suite', short: 'C-Suite',
    about: 'You are an executive officer. Your home portal: department dashboards and team performance. Approved by the Owner.' },
  { value: 'board', label: 'Board of Directors', short: 'Board',
    about: 'You sit on the board. Your home portal: company reports, board votes and meeting records. Approved by the Owner.' },
  { value: 'part-owner', label: 'Part Owner', short: 'Part Owner',
    about: 'You co-own the firm. Your home portal: most owner panels, as the Owner allows. Approved by the Owner.' },
  { value: 'admin', label: 'Admin', short: 'Admin', signup: false,
    about: 'You administer the firm. Your home portal: approvals, member registry and roles. Set by the Owner.' },
  { value: 'owner', label: 'Owner', short: 'Owner', signup: false,
    about: 'The firm’s Owner. Your home portal: every dashboard, approvals, money and settings.' },
];
