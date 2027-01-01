// Careers page content. Sources (Google Drive): "CVN Primary Position List" (positions), the
// "CVN Career Ladder" tab of the (OCD) Operations Compliance Dashboard (ladder), and the Contractor
// Handbook ("What CVN invests in").

// Positions, from the Google Doc "CVN Primary Position List" (Drive). "open" marks the roles that
// document labels OPEN POSITION, plus Domestic Manufacturer (added from its own documents). Descriptions are the document's "What the role covers" text.
export const floater = {
  title: 'Floater',
  summary:
    'Every new contractor starts as a Floater. For your first 4 months you will be undergoing software engineering training plus training in your chosen lead role, while working in every department to learn how the firm runs.',
};

// Said once on the Positions page, for every role.
export const everyRole = {
  title: 'Every role works for the firm and for the people we serve',
  text:
    'Whatever your role, you do the work for ConVo Neighborhood and for the businesses, partners, clients and prospects we work with: what they need for their websites, flyers, social media and their branding as a whole. Roles are what they are, and each one is developed by the individual professional through their own personal and business network.',
  noCap:
    'We develop every role within the firm, along with influencers and public figures, with no cap: you can make as much money as you want and go as far as you want to go, because we fully support you.',
};

export const openings = [
  // From the Google Docs "Domestic Product Development & Manufacturing Agreement", its Offer Letter and
  // "Partnership Options for Domestic Manufacturers". Rates and profit percentages stay off the public page.
  { id: 'domestic-manufacturer', title: 'Domestic Manufacturer', area: 'Products & Packaging', open: true,
    summary:
      'Help us develop, assemble and package our products from home. Your home becomes a workstation: we send you the materials, you run the assembly line, and we pay you for every approved project.',
    does: 'Receives shipments of CVN products and materials, then assembles, fills, packages, labels and prepares orders to ship. Packages the firm’s branded and marketing pieces, tests products, and helps develop new ones.',
    details: [
      { title: 'Where you work', text: 'From home, in a clean, separate workspace. Materials ship to you, and your team works with you online.' },
      { title: 'How you are paid', text: 'By the project or batch, not by the hour. Your rate is agreed in writing before each project begins, and you are paid when the finished work is delivered.' },
      { title: 'What we cover', text: 'For CVN products we pay for 100% of the ingredients, packaging, shipping supplies and equipment. Equipment we buy stays CVN’s.' },
      { title: 'Licensing', text: 'We help you get the right licensing for the products you make, before you make them. What you need depends on the product and your state. We handle product registrations, required testing, label review and product liability insurance for CVN products.' },
    ],
    optionsTitle: 'Three ways to partner with us',
    options: [
      { title: 'Option A: Production Partner', text: 'You work only on CVN products, with our equipment and materials, and earn pay for each project.' },
      { title: 'Option B: Brand Partner', text: 'You also build your own brand. We invest in your products and promote them, and we share the profits on what we invest in. You keep your formulas and your brand.' },
      { title: 'Option C: Independent Brand', text: 'You also build your own brand, pay for your own ingredients and development, rent our equipment and keep 100% of your brand’s profits.' },
    ],
    applyNote: 'When you apply, tell us your state, your workspace, any products you already make, and which option interests you.' },
  { id: 'business-branding-consultant', title: 'Business & Branding Consultant', area: 'Business & Branding', open: false,
    summary: 'Business development, branding, business models, positioning and client strategy.',
    does: 'Builds business models, positioning and brand strategy for the firm and for the businesses, partners, clients and prospects we work with, so every brand shows up clearly on its website, flyers, social media and everywhere else.' },
  { id: 'software-engineering-consultant', title: 'Software Engineering & Technology Consultant', area: 'Technology', open: false,
    summary: 'Software, applications, website development, technical systems, integrations and technology strategy. Website development is software engineering, so it lives here.',
    does: 'Builds and maintains websites, software, apps and integrations for the firm and for the businesses, partners, clients and prospects we work with, from the user experience and content to the systems behind them.' },
  { id: 'photography-consultant', title: 'Photography Consultant', area: 'Creative & Media', open: true,
    summary: 'Photography, visual production, photo direction and image development.',
    does: 'Develops content for the firm and for the businesses, partners, clients and prospects we work with: the photos they need for their websites, flyers, social media, their branding as a whole and everything else.' },
  { id: 'marketing-media-consultant', title: 'Marketing & Media Consultant', area: 'Creative & Media', open: true,
    summary: 'Marketing strategy, social media, campaigns, media planning and promotion.',
    does: 'Plans and runs marketing, social media, campaigns and promotion for the firm and for the businesses, partners, clients and prospects we work with.' },
  { id: 'client-partner-relations-consultant', title: 'Client & Partner Relations Consultant', area: 'Relationships', open: false,
    summary: 'Client and partner relationships, communication, building rapport, onboarding and coordination.',
    does: 'Builds and keeps the relationships of the firm and of the businesses, partners, clients and prospects we work with: rapport, onboarding, communication and coordination.' },
  { id: 'ethics-confidentiality-consultant', title: 'Ethics & Confidentiality Consultant', area: 'Standards', open: true,
    summary: 'Professional standards, confidentiality, ethical practices, contract writing, research and internal compliance.',
    does: 'Writes contracts, researches and keeps professional standards and confidentiality for the firm and for the businesses, partners, clients and prospects we work with.' },
  { id: 'liaison-consultant', title: 'Liaison Consultant', area: 'Relationships', open: true,
    summary: 'The communication bridge between CVN, clients, partners, contractors and outside professionals.',
    does: 'Keeps the conversation moving between the firm, contractors and outside professionals and the businesses, partners, clients and prospects we work with.' },
  { id: 'financial-literacy-consultant', title: 'Financial Literacy Consultant', area: 'Finance', open: false,
    summary:
      'Financial education, budgeting, business finance, financial planning, consumer behavior, UX strategy and financial blueprinting. Certified professionals trained in software engineering and UX design who build user-friendly structures, strengthen sales strategies and create new ways for clients to engage with and buy services worldwide.',
    does: 'Teaches financial literacy, builds budgets, plans and financial blueprints, and designs user-friendly ways to buy, for the firm and for the businesses, partners, clients and prospects we work with.' },
  { id: 'multicultural-graphic-design-consultant', title: 'Multicultural Graphic Design Consultant', area: 'Creative & Media', open: true,
    summary: 'Graphic design with awareness of different cultures, markets, languages and visual traditions.',
    does: 'Designs logos, flyers, social graphics and website visuals across cultures and languages for the firm and for the businesses, partners, clients and prospects we work with.' },
  { id: 'multicultural-copywriting-consultant', title: 'Multicultural Copywriting Consultant', area: 'Creative & Media', open: false,
    summary: 'Written content adapted for different cultures, audiences, languages and markets.',
    does: 'Writes website copy, flyers, social posts and brand messaging across cultures and languages for the firm and for the businesses, partners, clients and prospects we work with.' },
  { id: 'globalverse-virtual-events-consultant', title: 'GlobalVerse Virtual Events Consultant', area: 'Events', open: true,
    summary: 'Virtual events, international programming, online experiences, event coordination and global participation.',
    does: 'Plans and hosts virtual events and international programming for the firm and for the businesses, partners, clients and prospects we work with.' },
  { id: 'multimedia-consultant', title: 'Multimedia Consultant', area: 'Creative & Media', open: true,
    summary: 'Video, audio, photography, digital content, production and multimedia experiences.',
    does: 'Produces video, audio, photo and digital content for the firm and for the businesses, partners, clients and prospects we work with: for their websites, social media and branding as a whole.' },
  { id: 'printmaster', title: 'Printmaster', area: 'Print & Publishing', open: true,
    summary:
      'Print production, publishing coordination, print partnerships, print-ready file preparation, production quality control, physical marketing materials and building the printing department.',
    does: 'Prepares and produces flyers, cards, signs and every printed piece for the firm and for the businesses, partners, clients and prospects we work with, while building the printing department.' },
  { id: 'educational-development-consultant', title: 'Educational Development Consultant', area: 'Education', open: true,
    summary: 'Training and education across many disciplines, professional development, workshops and instructional programs.',
    does: 'Builds training, workshops and instructional programs for the firm and its contractors, and for the businesses, partners, clients and prospects we work with.' },
  { id: 'publisher', title: 'Publisher', area: 'Print & Publishing', open: false,
    summary: 'Publishing, editing, content production, publication management and distribution of books, documents and digital materials.',
    does: 'Edits, produces and distributes books, documents and digital materials for the firm and for the businesses, partners, clients and prospects we work with.' },
];

// Not a position you apply for: a status every CVN professional reaches through training.
export const terminologist = {
  title: 'Technology Terminologist',
  quote: 'Every professional eventually becomes a Technology Terminologist.',
  summary:
    'A CVN professional who has completed training in Website Development, Software Engineering and Technology. They can understand, speak, collaborate and perform in the technology environment while keeping their primary professional role.',
  why:
    'It is stamped on every one of us because it lets you hold the conversation in our meetings with clients, help them understand, and help run and host the workshops and events we will hold for communities around the world.',
};

// The CVN Role Ladder, from the "CVN Career Ladder" tab of the (OCD) Operations Compliance Dashboard.
// Contractors always keep their primary career field role alongside these firm roles.
export const ladder = [
  { title: 'Floater / Software Engineer Trainee', step: '4-month structured onboarding & certification', focus: 'Strategic professional training during the 4-month structured onboarding and certification phase', trade: 'Not eligible for trading', does: 'Your first 4 months: software engineering training plus your chosen lead role. Learns the system, supports the team and understands the workflow and communication.' },
  { title: 'Software Engineer / Terminologist', step: 'Your position +', focus: 'Choose a role', trade: 'Not eligible for trading', does: 'Finishes training as a Technology Terminologist and chooses a role.' },
  { title: 'Consultant', step: 'Your position +', focus: 'Understand the firm and learn to consult', trade: 'Not eligible for trading', does: 'Understands the firm and learns to consult with clients.' },
  { title: 'Analyst Coordinator', step: 'Your position +', focus: 'Analyze and coordinate', trade: 'Not eligible for trading', does: 'Tracks data, assists with reports and begins understanding performance metrics.' },
  { title: 'Senior Coordinator', step: 'Your position +', focus: 'Coordinate and support the team', trade: 'Not eligible for trading', does: 'Oversees small projects, ensures accuracy and deadlines, and understands department performance.' },
  { title: 'Supervisor of Operations', step: 'Your position +', focus: 'Develop people and operations', trade: 'Not eligible for trading', does: 'Supervises team members, maintains workflow efficiency and monitors operational performance.' },
  { title: 'Manager of Operations', step: 'Your position +', focus: 'Manage systems and performance', trade: 'Not eligible for trading', does: 'Manages department output, aligns performance with goals and understands budgeting basics.' },
  { title: 'Head of Department', step: 'Your position +', focus: 'Build the department', trade: 'Not eligible for trading', does: 'Leads the entire department and is responsible for its profit and structure.' },
  { title: 'Director', step: 'Your position +', focus: 'Lead multiple functions', trade: 'Not eligible for trading', does: 'Oversees multiple departments and makes high-level decisions.' },
  { title: 'Executive Director', step: 'Your position +', focus: 'Lead major organizational operations', trade: 'Trading begins: study phase', does: 'Begins the trading study phase and manages capital with discipline.' },
  { title: 'Jr. VP', step: 'Your position +', focus: 'Executive development', trade: 'Training to trade', does: 'Trains to trade for CVN and helps scale capital and strategy.' },
  { title: 'Senior VP', step: 'Your position +', focus: 'Strategic leadership', trade: 'Becomes a trading understudy', does: 'Becomes a trading understudy and oversees risk and portfolio decisions.' },
  { title: 'Vice President', step: 'Your position +', focus: 'Organizational leadership', trade: 'Starts trading', does: 'Starts trading, controls trading direction and makes executive-level financial decisions.' },
  { title: 'President', step: 'Your position +', focus: 'Enterprise leadership', trade: 'Trading for CVN', does: 'Oversees total firm growth and aligns trading with the company vision.' },
  { title: 'Chief Financial Officer', step: 'Your position +', focus: 'Executive specialization', trade: 'Trader for CVN', does: 'Manages all financial structure and oversees trading capital strategy.' },
  { title: 'Chief Operating Officer', step: 'Your position +', focus: 'Governance and oversight', trade: 'Trader for CVN', does: 'Ensures operations align with financial growth and supports trading execution at scale.' },
  { title: 'Board of Directors', step: 'Board of Directors', focus: 'Ownership', trade: 'Trader for CVN', does: 'The highest oversight level: guides firm strategy and advanced trading and capital governance.' },
  { title: 'Shareholder (when eligible)', step: 'Shareholder', focus: '', trade: 'Trader for CVN', does: 'Owns a share of the firm once eligible.' },
];

// What the firm invests in for its contractors.
export const investments = [
  { title: 'Company devices', text: 'A MacBook, an iPad, a phone line and a Bluetooth headset.', soon: true },
  { title: 'Your own portal', text: 'One place for your projects, deadlines, training and pay.' },
  { title: 'Built-in tools', text: 'A virtual call center and STACKS, connected right inside the portal.' },
  { title: 'Training at every rung', text: 'Structured training from day one, with a supervisor and team behind you at every rung of the ladder.' },
  { title: 'Pay that grows', text: 'Retainer and bonuses tied to your rank, your performance and the market.', soon: true },
  { title: 'Equity', text: 'Shareholding opportunities as you grow with the firm.', soon: true },
  { title: 'Insurance', text: 'Life, health, dental and vision, fully covered.', soon: true },
  { title: 'Fringe benefits', text: 'Travel, room and board, meals and vacation.', soon: true },
  { title: 'Wealth building', text: 'Private banking partnerships, franchise programs and mortgage protection.', soon: true },
  { title: 'A place to work together', text: 'A ConVo coworking space for workshops and teamwork.', soon: true },
];
