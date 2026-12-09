// Job Seekers: people who want CVN to help them find work and grow. This is separate from Careers
// (working AT CVN). Sources (Google Drive): "CVN JOB SEEKER Questions" (master application intake),
// "Job Seeker Interview Questions" (the interview questionnaire) and "CVN: Pricing For job Seekers in
// transition" (the development ladder, fees and eligibility).

export const levels = [
  {
    name: 'Free Job Finder',
    fee: 'Free',
    goal: '“I just want to work. I don’t want a business or side hustle, at least not right now.”',
    gets: [
      'Job searching, including remote, relocation and travel jobs',
      'Skills and opportunity research',
      'Job applications, sent for you within your rules',
      'Employment consulting',
      'Résumé or CV development, or a rebuild when needed',
      'Networking support: invites to events we attend',
      'Financial literacy workshops',
    ],
  },
  {
    name: 'Foundation',
    fee: '$5,500 a year',
    pay: '$1,100 deposit + $366.67/month, or $1,375/quarter',
    goal: '“I want to develop myself professionally and build a strong foundation so I can eventually launch a business.”',
    gets: ['Everything in Free Job Finder', 'Scheduled consultations and custom contacts', 'Career development, side-hustle development and a business & branding consultant', 'Basic technology planning, marketing strategy and business planning'],
  },
  {
    name: 'Launch',
    fee: '$10,500 a year',
    pay: '$2,100 deposit + $700/month, or $2,625/quarter',
    goal: '“I’m ready to launch my career, brand, side hustle and/or business.”',
    gets: ['Everything in Foundation, expanded', 'Career advancement, technology planning and marketing strategy', 'Business systems development and quarterly professional photoshoots'],
  },
  {
    name: 'Career Growth',
    fee: '$15,500 a year',
    pay: '$3,100 deposit + $1,033.33/month, or $3,875/quarter',
    goal: 'For job seekers who want advanced career and business growth.',
    gets: ['Everything in Launch, advanced', 'Business growth and rebranding', 'Monthly professional photoshoots and public speaking opportunities'],
  },
];

// The interview your Job Consultant holds with you, from "Job Seeker Interview Questions".
export const interview = [
  { title: 'About you', qs: ['Tell us a little about yourself.', 'How would you describe yourself professionally?', 'What are three strengths you bring to the workplace?', 'What is one professional weakness you are working to improve?', 'What type of work environment helps you perform at your best?', 'What would you like us to know that may not be on your résumé?'] },
  { title: 'Your work history', qs: ['Walk us through your previous employment.', 'What was your most recent position, and what were your responsibilities?', 'Why did you leave your previous job?', 'What did you enjoy most about it?', 'What challenges did you face there?', 'Have you ever been promoted or recognized for your work?', 'Can you explain any gaps in your employment?', 'What skills have your previous jobs given you?'] },
  { title: 'Your goals', qs: ['What type of position are you seeking?', 'Why this career field?', 'Where do you see yourself in the next 2 to 5 years?', 'What is your ideal salary or hourly pay?', 'Are you interested in management or leadership?', 'Are you open to new skills or certifications?', 'What does professional success mean to you?', 'What is the biggest obstacle between you and your goals?'] },
  { title: 'Workplace readiness', qs: ['How do you handle constructive criticism?', 'Tell us about a time you worked with someone difficult.', 'How do you prioritize several responsibilities?', 'Describe a time you solved a problem on your own.', 'How do you handle workplace stress?', 'What would you do if you disagreed with your supervisor?', 'How do you make sure you arrive on time and meet deadlines?', 'What does accountability mean to you?', 'How would your last supervisor describe your work ethic?'] },
  { title: 'Skills', qs: ['What professional skills do you have?', 'What software, technology or platforms are you comfortable with?', 'Do you hold any certifications, licenses or special training?', 'Are you comfortable using computers for work?', 'What skills would you like to develop with us?', 'Remote, hybrid or on-site?', 'Are you willing to take part in training?'] },
  { title: 'Your job search', qs: ['Is your résumé up to date?', 'Do you have a professional email address?', 'Do you have a LinkedIn profile or portfolio?', 'Have you been applying for jobs?', 'How many have you applied for in the last 30 days?', 'Have you had any interviews recently?', 'What has been hardest about your search?', 'Are you comfortable doing mock interviews?', 'What kind of help would matter most right now?'] },
  { title: 'Money and readiness (always voluntary)', qs: ['What are your current employment and income sources?', 'Are you working full-time, part-time, temporarily, or not working?', 'What are your financial goals for the next 12 months?', 'Are you building personal savings?', 'Would you like to learn about financial literacy and career-based financial planning?', 'Would you like to move from the Free Job Finder into a paid development level when you are eligible?'] },
  { title: 'Commitment', qs: ['How committed are you to improving your professional situation?', 'What are you willing to do in the next 30 days?', 'How much time can you give your job search each week?', 'What do you expect from ConVo Neighborhood?', 'What should we expect from you?', 'Is there anything else you would like us to know?'] },
];
