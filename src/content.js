// Site copy drawn from the ConVo Neighborhood business plan, brand kit and brochure.

export const featured = [
  {
    key: 'branding',
    label: 'Branding',
    title: 'Look great. Be great.',
    body: 'Identity, styling and presentation for founders, artists and public-facing professionals.',
    band: 'orange',
  },
  {
    key: 'consulting',
    label: 'Consulting',
    title: 'Start with the conversation.',
    body: 'We surface the need, clarify the goal and map the path before anything gets built.',
    band: 'espresso',
  },
  {
    key: 'software',
    label: 'Software',
    title: 'Let’s build what comes next.',
    body: 'Websites, web apps, platforms and the next generation of software engineers, trained in-house.',
    band: 'gold',
  },
];

export const steps = [
  {
    title: 'Start the conversation',
    body: 'Call, email or book a time. Tell us where you are and where you want to be. No forms full of jargon.',
  },
  {
    title: 'Understand the need',
    body: 'We ask the questions that matter: what you have, what is missing and what is getting in the way.',
  },
  {
    title: 'Define the opportunity',
    body: 'We turn what we heard into a clear goal and the shortest realistic path to reach it.',
  },
  {
    title: 'Agree on the scope',
    body: 'You get a written scope: what we will deliver, when, and what it costs. Nothing starts until you agree.',
  },
  {
    title: 'Move into action',
    body: 'We build, write, design and launch, and we keep the conversation going while the work happens.',
  },
];

export const departments = [
  {
    id: 'consulting',
    name: 'Business Consulting & Development',
    summary: 'Turn an idea into an organized business, or get an existing one back on track.',
    items: [
      'Original and branded business plans',
      'Business model and startup planning',
      'Strategy and growth consulting',
      'Financial forecasting and startup investment planning',
      'Restructuring, documentation and operational planning',
      'Partnership development',
    ],
  },
  {
    id: 'branding',
    name: 'Branding & Creative Services',
    summary: 'A professional identity and the materials to present it.',
    items: [
      'Brand development and messaging',
      'Logo and visual identity',
      'Company profiles and business presentations',
      'Promotional materials and marketing content',
      'Product packaging',
      'Creative direction and commercial content',
    ],
  },
  {
    id: 'web',
    name: 'Website & Technology Development',
    summary: 'The digital side of your business, built and looked after.',
    items: [
      'Business websites, web apps and online stores',
      'Domain, hosting and website maintenance',
      'Online payments',
      'CRM setup and client portals',
      'Custom platforms and software',
    ],
  },
  {
    id: 'marketing',
    name: 'Marketing & Analytics',
    summary: 'Find your customers, reach them and see what is working.',
    items: [
      'Marketing strategy and campaigns',
      'Social media planning',
      'Search engine optimization',
      'Market and competitor research',
      'Analytics, dashboards and performance reports',
    ],
  },
  {
    id: 'careers',
    name: 'Professional Development & Job Seekers',
    summary: 'Find work today while building toward the work you actually want.',
    items: [
      'Resume and CV support',
      'Job and career research in your city',
      'Interview preparation',
      'Professional profiles and portfolios',
      'Career direction and job exit planning',
    ],
  },
  {
    id: 'events',
    name: 'Events & Business Partnerships',
    summary: 'Put the right people in the same room.',
    items: [
      'Business networking and events',
      'Sponsorship development',
      'Partnership introductions and collaborations',
      'Community projects',
    ],
  },
  {
    id: 'catchuptek',
    name: 'CatchUpTek',
    summary: 'Understand, manage and own your technology.',
    items: [
      'Technology education for people, families and businesses',
      'Phone and remote guidance',
      'Home and business technology guidance',
      'Custom software and system development',
      'Ongoing support through protection policies',
    ],
    note: 'Protection policies cover education, research, guidance and support. They are not insurance and do not include hardware repair or replacement.',
  },
  {
    id: 'stacks-of-wealth',
    name: 'Stacks of Wealth',
    summary: 'Financial education for long-term stability.',
    items: [
      'Financial literacy and budgeting',
      'Personal financial organization',
      'Wealth-building and business financial education',
      'Workshops and training',
    ],
    note: 'Stacks of Wealth is education only. It does not provide licensed financial, investment or securities advice.',
  },
];

export const packages = [
  {
    name: 'Foundation',
    for: 'For ideas becoming businesses.',
    body: 'Planning, structure and the brand basics you need to open your doors with confidence.',
  },
  {
    name: 'Launch',
    for: 'For businesses getting ready to go to market.',
    body: 'Brand, website and a marketing plan working together, so the launch reaches real customers.',
  },
  {
    name: 'Career Growth',
    for: 'For professionals building their next chapter.',
    body: 'Ongoing guidance on positioning, presentation and growth, with a team in your corner all year.',
  },
];

export const terms = [
  {
    word: 'Neighbors',
    meaning: 'Our clients, customers and everyone who comes to us with an idea.',
  },
  {
    word: 'Residents',
    meaning: 'The independent contractors and professionals who do the work alongside us.',
  },
  {
    word: 'Kinfolks',
    meaning: 'Our partners, outside experts and brand ambassadors.',
  },
];

// Purchasable services. Prices come from the "Our Services" tab of the OCD spreadsheet
// (Minimum / Mid / High). Services without prices there are quoted after a conversation.
const tiers = (a, b, c) => [
  { id: 'essential', name: 'Essential', price: a, note: 'Our starting option.' },
  { id: 'plus', name: 'Plus', price: b, note: 'A step up in scope.', popular: true },
  { id: 'premium', name: 'Premium', price: c, note: 'Our most complete option.' },
];

export const services = [
  {
    id: 'website',
    name: 'Website & App Development',
    lottie: 'svc-website',
    blurb: 'Websites and web apps that work as hard as you do: designed, built, launched and looked after.',
    tiers: tiers(500, 750, 1000),
    photo: 'photo-tech',
    forWho: 'Small businesses, contractors, creators and founders who need a site or web app that looks professional and is easy to update.',
    includes: [
      'A custom design in your brand colors and fonts',
      'Mobile-friendly pages that load fast',
      'Contact form, maps and social links',
      'Basic search engine setup so people can find you',
      'Launch on your domain, plus a walkthrough of how to update it',
    ],
  },
  {
    id: 'logo',
    name: 'Logo & Brand Identity',
    lottie: 'svc-logo',
    blurb: 'A logo and visual identity that people remember, with the files to use it everywhere.',
    tiers: tiers(300, 450, 600),
    photo: 'photo-equipment',
    forWho: 'New businesses and brands ready to look established.',
    includes: [
      'Logo concepts based on a short brand conversation',
      'Revisions until it feels right',
      'Color palette and font pairing',
      'Files for print, web and social (PNG, JPG, SVG and PDF)',
      'Simple guide on how to use your logo',
    ],
  },
  {
    id: 'product',
    name: 'Product Design + Branding',
    lottie: 'svc-product',
    blurb: 'Packaging and product branding that looks ready for the shelf, the shop and the screen.',
    tiers: tiers(600, 1300, 2000),
    photo: 'photo-equipment',
    forWho: 'Makers and sellers getting a product ready for shelves, shops and online stores.',
    includes: [
      'Packaging and label design',
      'Product mock-ups for your website and social media',
      'Brand styling that matches your logo',
      'Print-ready files for your manufacturer or printer',
    ],
  },
  {
    id: 'apparel',
    name: 'Apparel Design + Mock-Up',
    lottie: 'svc-apparel',
    blurb: 'Shirts, hats and merch designs with realistic mock-ups, ready to print or sell.',
    tiers: tiers(35, 70, 105),
    photo: 'photo-equipment',
    forWho: 'Brands, events and teams putting their name on shirts, hats and merch.',
    includes: [
      'Apparel graphics in your brand style',
      'Realistic mock-ups on shirts, hoodies or hats',
      'Print-ready files sized for screen print or DTG',
      'Color options for different garments',
    ],
  },
  {
    id: 'social',
    name: 'Social Media Branding',
    lottie: 'svc-social',
    blurb: 'Profiles, banners and post templates that make every account look like one brand.',
    tiers: tiers(50, 425, 800),
    photo: 'photo-equipment',
    forWho: 'Businesses that want every social account to look like one brand.',
    includes: [
      'Profile pictures and banners sized for each platform',
      'Post and story templates you can reuse',
      'Highlight covers and bio guidance',
      'A simple style guide for future posts',
    ],
  },
  {
    id: 'print',
    name: 'Print Design + Branding',
    lottie: 'svc-print',
    blurb: 'Business cards, flyers, brochures and signs, designed and ready for the printer.',
    // Coming soon: no purchases, quotes or bookings until launch. Its Stripe Payment Links are switched off too.
    comingSoon: true,
    tiers: tiers(100, 300, 500),
    photo: 'photo-equipment',
    forWho: 'Anyone handing something to a customer: cards, flyers, menus, signs.',
    includes: [
      'Business cards, flyers, brochures or signs',
      'Designs that match your brand',
      'Print-ready files with bleed and correct color settings',
      'Help choosing paper and a printer if you need it',
    ],
  },
  {
    id: 'business-plan',
    name: 'Business Plans',
    lottie: 'svc-business-plan',
    blurb: 'Original, branded business plans with the research, numbers and strategy to back them up.',
    photo: 'photo-typing',
    forWho: 'Founders preparing to launch, apply for funding or pitch investors.',
    includes: [
      'An original business plan written around your idea',
      'Market and competitor research',
      'Financial forecasts and startup costs',
      'Branded design so the plan looks as strong as it reads',
      'Revisions after your review',
    ],
  },
  {
    id: 'branding-package',
    name: 'Business & Branding Package',
    lottie: 'svc-package',
    blurb: 'Your business plan, brand and launch materials together, packaged and ready to show.',
    photo: 'photo-professional',
    forWho: 'Businesses that want the plan, the brand and the launch materials done together.',
    includes: [
      'Business plan and brand strategy',
      'Logo, colors and brand style',
      'Website or landing page',
      'Marketing materials to launch with',
      'One team and one conversation for all of it',
    ],
  },
  {
    id: 'contracts',
    name: 'Custom Contracts',
    lottie: 'svc-contracts',
    blurb: 'Agreements written for how your business actually works.',
    photo: 'photo-typing',
    forWho: 'Businesses that need clear agreements with clients, contractors or partners.',
    includes: [
      'Agreements written around how you actually work',
      'Service, contractor and partnership agreements',
      'Plain-language terms your clients can understand',
      'Templates you can reuse',
    ],
  },
  {
    id: 'consultant',
    name: 'Hire a Business Consultant',
    lottie: 'svc-consultant',
    blurb: 'A consultant in your corner to talk through strategy, growth and next steps.',
    photo: 'photo-professional',
    forWho: 'Owners who want an experienced partner to think through what comes next.',
    includes: [
      'One-on-one strategy sessions',
      'A clear look at what is working and what is not',
      'Action plans with next steps',
      'Follow-up check-ins to keep momentum',
    ],
  },
  {
    id: 'broker',
    name: 'Hire a Financial Broker',
    lottie: 'svc-broker',
    blurb: 'Connect with a broker to plan funding, investment and the money side of growth.',
    photo: 'photo-professional',
    forWho: 'Owners planning funding, investment or the money side of growth.',
    includes: [
      'An introduction to a financial broker in our network',
      'Help organizing your numbers before the meeting',
      'Guidance on funding options to explore',
    ],
  },
  {
    id: 'ghostwriter',
    name: 'Ghost Writer: Ghost My Book',
    lottie: 'svc-ghostwriter',
    blurb: 'Your story, your voice, written and shaped into a finished book.',
    photo: 'photo-typing',
    forWho: 'Leaders, founders and storytellers with a book in them.',
    includes: [
      'Interviews to capture your story and voice',
      'Outline, chapters and full manuscript',
      'Edits and revisions with you',
      'Guidance on publishing your finished book',
    ],
  },
  {
    id: 'workshop',
    name: 'Our Workshop (Events)',
    lottie: 'svc-workshop',
    blurb: 'Hands-on workshops and events for founders, creatives and job seekers.',
    photo: 'photo-tech',
    forWho: 'Founders, creatives and job seekers who learn best in the room.',
    includes: [
      'Hands-on workshops on business, branding and careers',
      'Group events and networking',
      'Custom workshops for your team or organization',
    ],
  },
];
