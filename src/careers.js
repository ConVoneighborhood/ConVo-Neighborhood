// Careers page content, drawn from the ConVo Neighborhood Contractor Handbook
// (Position Ladder, Advancement Map, Mentor titles, "What CVN invests in").

// Positions people can apply for at any time. Everyone new starts at the first rung with a mentor; professionals can
// apply straight to a mentor position. No set amount of experience is required for any role.
export const openings = [
  {
    id: 'assistant-web-developer',
    title: 'Assistant Web Developer',
    track: 'Website & Technology',
    level: 'Entry level',
    summary:
      'Build and look after the websites, online stores and client portals our clients run their businesses on.',
    duties: [
      'Build pages and features for client websites from approved designs',
      'Set up domains, hosting, online payments and website maintenance',
      'Test sites on phones, tablets and computers before launch, and fix what you find',
      'Help set up CRMs, client portals and the tools inside our own portal',
      'Keep each project’s notes and updates current so the team always knows where it stands',
    ],
    bring: [
      'Working knowledge of HTML and CSS, or a portfolio of sites you have built',
      'Comfort learning new tools quickly',
      'Care for detail: a button out of place bothers you',
    ],
  },
  {
    id: 'branding-assistant',
    title: 'Branding & Design Assistant',
    track: 'Branding & Creative',
    level: 'Entry level',
    summary: 'Help give businesses a look people remember, from the logo to the packaging and the print.',
    duties: [
      'Create logo concepts, color palettes and brand guides with the creative lead',
      'Design product packaging, apparel, flyers, business cards and signage',
      'Prepare company profiles and business presentations',
      'Get files ready for print and for the web, at the right sizes and formats',
      'Present options to clients and turn their feedback into revisions',
    ],
    bring: [
      'A portfolio, even a small one, of design work',
      'Experience with Adobe tools, Canva or similar',
      'An eye for type, color and layout',
    ],
  },
  {
    id: 'marketing-assistant',
    title: 'Marketing & Analytics Assistant',
    track: 'Marketing & Analytics',
    level: 'Entry level',
    summary: 'Help clients find their customers and show them, with numbers, what is working.',
    duties: [
      'Plan and schedule social media content for client brands',
      'Write captions, posts and short campaign copy',
      'Track campaign results and put together simple weekly reports',
      'Research competitors and audiences for new clients',
      'Suggest what to try next based on what the numbers say',
    ],
    bring: [
      'Strong writing and an ear for a brand’s voice',
      'Familiarity with the major social platforms and their analytics',
      'Comfort with spreadsheets',
    ],
  },
  {
    id: 'consulting-assistant',
    title: 'Business Consulting Assistant',
    track: 'Business Consulting & Development',
    level: 'Entry level',
    summary: 'Help entrepreneurs turn ideas into organized, fundable businesses.',
    duties: [
      'Research markets, competitors and startup costs for business plans',
      'Draft sections of business plans, proposals and company documents',
      'Build simple financial forecasts with the consulting lead',
      'Take notes in client consultations and turn them into next steps',
      'Keep client files, contracts and deadlines organized',
    ],
    bring: [
      'Clear, organized writing',
      'Interest in business, startups and finance',
      'Comfort talking with clients',
    ],
  },
  {
    id: 'events-assistant',
    title: 'Events & Workshops Assistant',
    track: 'Events & Community',
    level: 'Entry level',
    summary: 'Bring people together at our workshops, community events and coworking days.',
    duties: [
      'Plan workshop schedules, venues, supplies and sign-ups',
      'Promote events and follow up with everyone who attended',
      'Run check-in and keep events moving on the day',
      'Gather feedback and report what to keep and what to change',
    ],
    bring: [
      'Organization and follow-through',
      'Friendly, confident with people',
      'Some availability for in-person events in the Austin area',
    ],
  },
  {
    id: 'technology-mentor',
    title: 'Technology Mentor',
    track: 'Website & Technology',
    level: 'Mentor role',
    summary: 'Lead technology projects and develop the developers coming up behind you.',
    duties: [
      'Lead website, platform and software projects from plan to launch',
      'Review code and set the standards the team builds to',
      'Mentor assistant developers week to week and guide their training',
      'Advise clients on the right tools for their business',
    ],
    bring: [
      'Development skills, from work, school or projects of your own',
      'Projects you can show us, of any size',
      'Patience and enjoyment in teaching',
    ],
  },
  {
    id: 'brand-development-mentor',
    title: 'Brand Development Mentor',
    track: 'Branding & Creative',
    level: 'Mentor role',
    summary: 'Set the creative direction for client brands and grow our design team.',
    duties: [
      'Lead brand strategy and identity projects',
      'Give creative direction on logos, packaging, content and campaigns',
      'Review work before it reaches the client',
      'Mentor design assistants through their training',
    ],
    bring: [
      'A strong brand and design portfolio',
      'A love of leading creative work',
      'Clear, kind feedback',
    ],
  },
  {
    id: 'marketing-mentor',
    title: 'Marketing Mentor',
    track: 'Marketing & Analytics',
    level: 'Mentor role',
    summary: 'Own marketing strategy for client brands and teach the team to read the results.',
    duties: [
      'Build marketing plans and campaigns for clients',
      'Set the goals and reports the team tracks',
      'Mentor marketing assistants and review their work',
      'Present results and recommendations to clients',
    ],
    bring: [
      'Campaigns or content you can talk us through',
      'Comfort reading the numbers',
      'A wish to teach and develop others',
    ],
  },
  {
    id: 'business-development-mentor',
    title: 'Business Development Mentor',
    track: 'Business Consulting & Development',
    level: 'Mentor role',
    summary: 'Guide clients from idea to launch and grow the people who do it with you.',
    duties: [
      'Lead business plan, startup and growth consulting engagements',
      'Build partnerships that open doors for our clients',
      'Mentor consulting assistants and review their plans and forecasts',
      'Help shape the services we offer',
    ],
    bring: [
      'A head for business, whether you have run one or are learning how',
      'Strong financial and planning skills',
      'A network you are happy to put to work for clients',
    ],
  },
  {
    id: 'operations-mentor',
    title: 'Operations Mentor',
    track: 'Operations',
    level: 'Mentor role',
    summary: 'Keep projects, deadlines and the team running smoothly across departments.',
    duties: [
      'Plan weekly project loads and keep deadlines on track',
      'Improve how work moves through the portal',
      'Coach team members on workflow and communication',
      'Report on department performance to leadership',
    ],
    bring: [
      'A knack for organizing projects and people',
      'Comfort with systems, schedules and numbers',
      'Calm under deadlines',
    ],
  },
  {
    id: 'financial-development-mentor',
    title: 'Financial Development Mentor',
    track: 'Finance',
    level: 'Mentor role',
    summary: 'Teach financial discipline across the firm and help clients plan their money.',
    duties: [
      'Advise on budgets, forecasts and startup investment plans',
      'Train team members in finance and trading fundamentals',
      'Support financial planning for client businesses',
      'Help prepare the firm’s own financial reports',
    ],
    bring: [
      'Interest and skill in finance, accounting or trading',
      'Skill explaining money matters in plain words',
      'Strong integrity',
    ],
  },
  {
    id: 'people-development-mentor',
    title: 'People Development Mentor',
    track: 'People',
    level: 'Mentor role',
    summary: 'Help every team member grow, from their first week to their next promotion.',
    duties: [
      'Run onboarding and the first 90 days for new team members',
      'Plan training and track each person’s progress up the ladder',
      'Coach mentors on how to develop people',
      'Gather feedback and improve how the team works together',
    ],
    bring: [
      'A gift for training, coaching or looking after people',
      'Genuine interest in people’s goals',
      'Strong organization',
    ],
  },
];

// The CVN Position Ladder, first rung to last.
export const ladder = [
  { title: 'Intern / Assistant', text: 'Learn the system, support the team, and understand the workflow and how we communicate.' },
  { title: 'Analyst Coordinator', text: 'Track data, help with reports and start reading performance numbers.' },
  { title: 'Senior Coordinator', text: 'Oversee small projects, make sure work is accurate and on time, and understand how the department performs.' },
  { title: 'Supervisor of Operations', text: 'Supervise team members, keep work flowing and watch operational performance.' },
  { title: 'Manager of Operations', text: 'Manage the department’s output, align it with goals and learn budgeting basics.' },
  { title: 'Head of Department', text: 'Lead the whole department, own its profit and structure, and begin training in trading fundamentals.' },
  { title: 'Director', text: 'Oversee several departments, make high-level decisions and train actively as a trader.' },
  { title: 'Executive Director', text: 'Carry out trading strategy for the firm and manage capital with discipline.' },
  { title: 'Junior Vice President', text: 'Trade for the firm and help scale its capital and strategy.' },
  { title: 'Senior Vice President', text: 'Lead trading strategy and oversee risk and portfolio decisions.' },
  { title: 'Vice President', text: 'Set the direction of trading and make executive financial decisions.' },
  { title: 'President', text: 'Oversee the growth of the whole firm and align trading with its vision.' },
  { title: 'Chief Financial Officer', text: 'Manage the firm’s financial structure and its trading capital strategy.' },
  { title: 'Chief Operating Officer', text: 'Make sure operations keep pace with financial growth and support trading at scale.' },
  { title: 'Board of Directors', text: 'The highest oversight: guide strategy, advanced trading and how capital is governed.' },
  { title: 'Shareholder', text: 'Own a share of what you helped build, when eligible.' },
];

// What the firm invests in for its contractors.
export const investments = [
  { title: 'Company devices', text: 'A MacBook, an iPad, a phone line and a Bluetooth headset.', soon: true },
  { title: 'Your own portal', text: 'One place for your projects, deadlines, training and pay.' },
  { title: 'Built-in tools', text: 'A virtual call center and STACKS, connected right inside the portal.' },
  { title: 'Mentorship and training', text: 'A mentor from day one and training at every rung of the ladder.' },
  { title: 'Pay that grows', text: 'Salary and bonuses tied to your rank, your performance and the market.', soon: true },
  { title: 'Equity', text: 'Shareholding opportunities as you grow with the firm.', soon: true },
  { title: 'Insurance', text: 'Life, health, dental and vision, fully covered.', soon: true },
  { title: 'Fringe benefits', text: 'Travel, room and board, meals and vacation.', soon: true },
  { title: 'Wealth building', text: 'Private banking partnerships, franchise programs and mortgage protection.', soon: true },
  { title: 'A place to work together', text: 'A ConVo coworking space for workshops and teamwork.', soon: true },
];
