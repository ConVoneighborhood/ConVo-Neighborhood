export const TASK_COLS = [['todo', 'To do'], ['doing', 'Doing'], ['review', 'Ready for review'], ['done', 'Done']];
export const PRIORITY = { high: 'High', medium: 'Medium', low: 'Low' };
export const BALANCE_PILL = { Balanced: 'ok', 'Boost Coursework': 'wait', 'Boost Practice': 'wait', 'Needs Support': 'bad', 'Deadline Risk': 'bad', 'No Hours Logged': 'wait' };
export const BADGE_ICON = { Spark: '⚡', Launch: '🚀', Map: '🗺️', Ledger: '📒', Grid: '🔌', Shield: '🛡️', Alliance: '🤝', Legacy: '👑' };
// System Setup → SE Hub - Toolkit
export const TOOLKIT = [
  ['GitHub', 1, 'Store code, review changes and track who changed what', 'Any clean branch workflow works if you can explain it to your mentor'],
  ['Coursera', 1, 'Structured courses for each chapter', 'Equivalent courses count once your mentor approves them'],
  ['Claude', 1, 'Explain lessons, review work and create practice examples', 'Use it to learn faster, and be ready to explain any code you submit'],
  ['Vercel', 2, 'Publish sites and preview every change', 'Another host is fine if it gives the same previews and uptime'],
  ['Claude Code', 2, 'Build and fix code alongside you in GitHub', 'Review every change before it is merged'],
  ['Hostinger', 3, 'Firm domains pointed at live projects', 'Log every DNS change you make'],
  ['CVN Portal', 4, 'Manage Neighbors, projects, invoices and portals', 'Build your own workflows and share the best ones as firm templates'],
  ['Google Sheets', 4, 'Progress, rapport and meetings tracking', 'Propose new columns or tabs when a real need comes up'],
  ['Supabase', 5, 'Store user data and handle sign-ins', 'Any database you can secure, back up and explain'],
  ['Stripe', 5, 'Invoices and payments in firm-built apps', 'Never store card details yourself'],
  ['GitHub Actions', 6, 'Run tests and deploys automatically', 'Choose the checks that fit the project'],
  ['Google Meet', 7, 'Record and transcribe peer sessions', 'Any searchable transcript works; link it in Meetings & rapport'],
];
export const claudeLink = (ch) => `https://claude.ai/new?q=${encodeURIComponent(
  `You are my software engineering mentor at ConVo Neighborhood. I'm on Chapter ${ch.num} "${ch.title}" (${ch.skill}). ` +
  `My proof of mastery is: ${ch.proof}. Explain the key ideas simply, give me a short practice exercise, then quiz me with 3 questions. Don't write my final proof for me.`)}`;
