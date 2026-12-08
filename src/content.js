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
    body: 'Websites, platforms and the next generation of software engineers, trained in-house.',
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
      'Business websites and online stores',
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
    meaning: 'Our partners, mentors, outside experts and brand ambassadors.',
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
    name: 'Website Development',
    lottie: 'svc-website',
    blurb: 'A website that works as hard as you do: designed, built, launched and looked after.',
    tiers: tiers(500, 750, 1000),
  },
  {
    id: 'logo',
    name: 'Logo Design + Branding',
    lottie: 'svc-logo',
    blurb: 'A logo and visual identity that people remember, with the files to use it everywhere.',
    tiers: tiers(300, 450, 600),
  },
  {
    id: 'product',
    name: 'Product Design + Branding',
    lottie: 'svc-product',
    blurb: 'Packaging and product branding that looks ready for the shelf, the shop and the screen.',
    tiers: tiers(600, 1300, 2000),
  },
  {
    id: 'apparel',
    name: 'Apparel Design + Mock-Up',
    lottie: 'svc-apparel',
    blurb: 'Shirts, hats and merch designs with realistic mock-ups, ready to print or sell.',
    tiers: tiers(35, 70, 105),
  },
  {
    id: 'social',
    name: 'Social Media Branding',
    lottie: 'svc-social',
    blurb: 'Profiles, banners and post templates that make every account look like one brand.',
    tiers: tiers(50, 425, 800),
  },
  {
    id: 'print',
    name: 'Print Design + Branding',
    lottie: 'svc-print',
    blurb: 'Business cards, flyers, brochures and signs, designed and ready for the printer.',
    tiers: tiers(100, 300, 500),
  },
  {
    id: 'business-plan',
    name: 'Business Plans',
    lottie: 'svc-business-plan',
    blurb: 'Original, branded business plans with the research, numbers and strategy to back them up.',
  },
  {
    id: 'branding-package',
    name: 'Business & Branding Package',
    lottie: 'svc-package',
    blurb: 'Your business plan, brand and launch materials together, packaged and ready to show.',
  },
  {
    id: 'contracts',
    name: 'Custom Contracts',
    lottie: 'svc-contracts',
    blurb: 'Agreements written for how your business actually works.',
  },
  {
    id: 'consultant',
    name: 'Hire a Business Consultant',
    lottie: 'svc-consultant',
    blurb: 'A consultant in your corner to talk through strategy, growth and next steps.',
  },
  {
    id: 'broker',
    name: 'Hire a Financial Broker',
    lottie: 'svc-broker',
    blurb: 'Connect with a broker to plan funding, investment and the money side of growth.',
  },
  {
    id: 'ghostwriter',
    name: 'Ghost Writer: Ghost My Book',
    lottie: 'svc-ghostwriter',
    blurb: 'Your story, your voice, written and shaped into a finished book.',
  },
  {
    id: 'workshop',
    name: 'Our Workshop (Events)',
    lottie: 'svc-workshop',
    blurb: 'Hands-on workshops and events for founders, creatives and job seekers.',
  },
];
