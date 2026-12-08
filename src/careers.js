// Careers page content. Sources (Google Drive): "CVN Primary Position List" (positions), the
// "CVN Career Ladder" tab of the (OCD) Operations Compliance Dashboard (ladder), and the Contractor
// Handbook ("What CVN invests in").

// Positions, from the Google Doc "CVN Primary Position List" (Drive). "open" marks the roles that
// document labels OPEN POSITION. Descriptions are the document's "What the role covers" text.
export const floater = {
  title: 'Floater',
  summary:
    'Every new contractor starts as a Floater and works in every department to learn everything about the firm, while training in software engineering and in website development for WordPress and Hostinger.',
};

export const openings = [
  { id: 'business-branding-consultant', title: 'Business & Branding Consultant', area: 'Business & Branding', open: false,
    summary: 'Business development, branding, business models, positioning and client strategy.' },
  { id: 'website-development-consultant', title: 'Website Development Consultant', area: 'Technology', open: false,
    summary: 'Website creation, maintenance, UX, content implementation and web systems.' },
  { id: 'software-engineering-consultant', title: 'Software Engineering & Technology Consultant', area: 'Technology', open: false,
    summary: 'Software, applications, technical systems, integrations and technology strategy.' },
  { id: 'photography-consultant', title: 'Photography Consultant', area: 'Creative & Media', open: true,
    summary: 'Photography, visual production, photo direction and image development.' },
  { id: 'marketing-media-consultant', title: 'Marketing & Media Consultant', area: 'Creative & Media', open: true,
    summary: 'Marketing strategy, social media, campaigns, media planning and promotion.' },
  { id: 'client-partner-relations-consultant', title: 'Client & Partner Relations Consultant', area: 'Relationships', open: false,
    summary: 'Client and partner relationships, communication, building rapport, onboarding and coordination.' },
  { id: 'ethics-confidentiality-consultant', title: 'Ethics & Confidentiality Consultant', area: 'Standards', open: true,
    summary: 'Professional standards, confidentiality, ethical practices, contract writing, research and internal compliance.' },
  { id: 'liaison-consultant', title: 'Liaison Consultant', area: 'Relationships', open: true,
    summary: 'The communication bridge between CVN, clients, partners, contractors and outside professionals.' },
  { id: 'financial-literacy-consultant', title: 'Financial Literacy Consultant', area: 'Finance', open: false,
    summary:
      'Financial education, budgeting, business finance, financial planning, consumer behavior, UX strategy and financial blueprinting. Certified professionals trained in software engineering and UX design who build user-friendly structures, strengthen sales strategies and create new ways for clients to engage with and buy services worldwide.' },
  { id: 'multicultural-graphic-design-consultant', title: 'Multicultural Graphic Design Consultant', area: 'Creative & Media', open: true,
    summary: 'Graphic design with awareness of different cultures, markets, languages and visual traditions.' },
  { id: 'multicultural-copywriting-consultant', title: 'Multicultural Copywriting Consultant', area: 'Creative & Media', open: false,
    summary: 'Written content adapted for different cultures, audiences, languages and markets.' },
  { id: 'globalverse-virtual-events-consultant', title: 'GlobalVerse Virtual Events Consultant', area: 'Events', open: true,
    summary: 'Virtual events, international programming, online experiences, event coordination and global participation.' },
  { id: 'multimedia-consultant', title: 'Multimedia Consultant', area: 'Creative & Media', open: true,
    summary: 'Video, audio, photography, digital content, production and multimedia experiences.' },
  { id: 'printmaster', title: 'Printmaster', area: 'Print & Publishing', open: true,
    summary:
      'Print production, publishing coordination, print partnerships, print-ready file preparation, production quality control, physical marketing materials and building the printing department.' },
  { id: 'educational-development-consultant', title: 'Educational Development Consultant', area: 'Education', open: true,
    summary: 'Training and education across many disciplines, professional development, workshops and instructional programs.' },
  { id: 'publisher', title: 'Publisher', area: 'Print & Publishing', open: false,
    summary: 'Publishing, editing, content production, publication management and distribution of books, documents and digital materials.' },
];

// Not a position you apply for: a status every CVN professional reaches through training.
export const terminologist = {
  title: 'Technology Terminologist',
  quote: 'Every professional eventually becomes a Technology Terminologist.',
  summary:
    'A CVN professional who has completed training in Website Development, Software Engineering and Technology. They can understand, speak, collaborate and perform in the technology environment while keeping their primary professional role.',
};

// The CVN Role Ladder, from the "CVN Career Ladder" tab of the (OCD) Operations Compliance Dashboard.
// Contractors always keep their primary career field role alongside these firm roles.
export const ladder = [
  { title: 'Floater / Web Developer / Software Engineer Trainee', step: '4-month structured onboarding & certification', focus: 'Strategic professional training during the 4-month structured onboarding and certification phase', trade: 'Not eligible for trading' },
  { title: 'Website Developer / Software Engineer / Terminologist', step: 'Your position +', focus: 'Choose a role', trade: 'Not eligible for trading' },
  { title: 'Consultant', step: 'Your position +', focus: 'Understand the firm and learn to consult', trade: 'Not eligible for trading' },
  { title: 'Analyst Coordinator', step: 'Your position +', focus: 'Analyze and coordinate', trade: 'Not eligible for trading' },
  { title: 'Senior Coordinator', step: 'Your position +', focus: 'Coordinate and mentor', trade: 'Not eligible for trading' },
  { title: 'Supervisor of Operations', step: 'Your position +', focus: 'Develop people and operations', trade: 'Not eligible for trading' },
  { title: 'Manager of Operations', step: 'Your position +', focus: 'Manage systems and performance', trade: 'Not eligible for trading' },
  { title: 'Head of Department', step: 'Your position +', focus: 'Build the department', trade: 'Not eligible for trading' },
  { title: 'Director', step: 'Your position +', focus: 'Lead multiple functions', trade: 'Not eligible for trading' },
  { title: 'Executive Director', step: 'Your position +', focus: 'Lead major organizational operations', trade: 'Introduced to trading' },
  { title: 'Jr. VP', step: 'Your position +', focus: 'Executive development', trade: 'Training to trade' },
  { title: 'Senior VP', step: 'Your position +', focus: 'Strategic leadership', trade: 'Becomes a trading understudy' },
  { title: 'Vice President', step: 'Your position +', focus: 'Organizational leadership', trade: 'Starts trading' },
  { title: 'President', step: 'Your position +', focus: 'Enterprise leadership', trade: 'Trading for CVN' },
  { title: 'Chief Financial Officer', step: 'Your position +', focus: 'Executive specialization', trade: 'Trader for CVN' },
  { title: 'Chief Operating Officer', step: 'Your position +', focus: 'Governance and oversight', trade: 'Trader for CVN' },
  { title: 'Board of Directors', step: 'Board of Directors', focus: 'Ownership', trade: 'Trader for CVN' },
  { title: 'Shareholder (when eligible)', step: 'Shareholder', focus: '', trade: 'Trader for CVN' },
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
