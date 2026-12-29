// Everything marked "coming soon", in one place. Change the date here and it changes across the site.
export const launch = { iso: '2027-01-10', short: 'January 10', long: 'January 10, 2027', label: 'Opening by January 10' };

// Brands that open on their own date. Anything not listed here uses the date above.
const dates = {
  abob: { short: 'January 31', long: 'January 31, 2027', label: 'Opening January 31, 2027' },
  'another-showroom': { short: 'March 1', long: 'March 1, 2027', label: 'Opening March 1, 2027' },
};
export const launchFor = (id) => dates[id] ?? launch;

// what: what it is. who: who it is for. get: what you will be able to do.
export const upcoming = [
  {
    id: 'digital-key', name: 'Your Place in the Neighborhood', image: '/images/side/digital-key.webp',
    what: 'Your own way into the digital neighborhood. Anyone can sign up, at any level in life.',
    who: 'People who want a job with us, a job somewhere else, help with a business, or a partnership.',
    get: ['Follow your projects and invoices', 'Message and meet with your team', 'Use our self-help tools for your business, venture or career'],
  },
  {
    id: 'insurance', name: 'Insurance + Income Options', lottie: 'insurance', href: '/insurance/', insurance: true,
    what: 'A place to learn about insurance and ways to earn, and to meet licensed professionals who can help.',
    who: 'Neighbors protecting a family or a business, and people curious about an insurance career.',
    get: ['Plain-language guides to the main kinds of coverage', 'An introduction to a licensed insurance professional', 'A look at income opportunities, with the facts up front'],
  },
  {
    id: 'broker', name: 'Hire a Financial Broker', image: '/images/services/broker.webp', photo: true,
    what: 'We introduce you to a financial broker in our network and help you show up ready.',
    who: 'Owners planning funding, investment or the money side of growth.',
    get: ['Help organizing your sales, costs and plans', 'An introduction matched to what you are building', 'The right questions to ask about each funding option'],
  },
  {
    id: 'print', name: 'Print Design + Branding', image: '/images/services/print.webp', photo: true, href: '/services/print/',
    what: 'Business cards, flyers, brochures and signs, designed and ready for the printer.',
    who: 'Anyone handing something to a customer.',
    get: ['Designs that match your brand', 'Print-ready files with the right color settings', 'Help choosing paper and a printer'],
  },
  {
    id: 'abob', name: 'A Box of Businesses', image: '/images/a-box-of-businesses-logo.webp', href: '/invest/',
    what: 'A home for business opportunities, company information and business development resources.',
    who: 'Buyers, investors, entrepreneurs and owners who want to be found.',
    get: ['Browse businesses and ideas looking for owners and partners', 'Read clear company profiles before you talk', 'Find workshops and tools that help a business grow'],
  },
  {
    id: 'another-showroom', name: 'Another Showroom', image: '/images/another-showroom-logo.webp',
    what: 'A live showcase channel for products, services and businesses.',
    who: 'Brands, partners and Kinfolk with something to show.',
    get: ['Watch presentations live or later', 'Book a showcase for your product or business', 'Place an ad between segments'],
  },
  {
    id: 'tpotpc', name: 'TPOTPC', lottie: 'support', href: '/tpotpc/',
    what: 'A peaceful place for every faith, culture and belief, including none, to have the conversation.',
    who: 'Individuals, couples, families, workplaces and communities.',
    get: ['Counseling and family conversations', 'Workplace and community workshops', 'Officiant services for weddings and ceremonies'],
  },
];
export const soonFor = (id) => upcoming.find((u) => u.id === id);
