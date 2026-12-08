// Account types and workstation looks from System Setup → Portal Login Map + Workstation Blueprint.
export const ACCOUNT_TYPES = {
  neighbor: { label: 'Neighbor', group: 'Clients, customers & prospects', look: 'Neighborhood porch', color: '#e8701a', panels: 'Project status, files, invoices, messages' },
  job_seeker: { label: 'Job Seeker', group: 'Neighbors', look: 'Career launchpad', color: '#3aa0d8', panels: 'Career plan, vision board, coaching sessions, applications' },
  resident: { label: 'Resident', group: 'Contractors', look: 'Hero headquarters', color: '#2f6fd1', panels: 'Task board, SE Training Hub, Claude mentor, deadlines, chapter badges' },
  kinfolk: { label: 'Kinfolk', group: 'Partners, mentors & brand ambassadors', look: 'Alliance hall', color: '#3f8f4a', panels: 'Partnership board, referrals, shared projects, mentee view' },
  admin_assistant: { label: 'Admin Assistant', group: 'Firm team', look: 'Control desk', color: '#7a4fc2', panels: 'Approvals queue, member registry, calendar, meeting log' },
  mentor: { label: 'Mentor', group: 'Firm team', look: 'Mentor station', color: '#b4471a', panels: 'Grading queue, Resident progress, reviews' },
  supervisor: { label: 'Supervisor', group: 'Firm team', look: 'Mentor station', color: '#b4471a', panels: 'Grading queue, Resident progress, reviews' },
  c_suite: { label: 'C-Suite', group: 'Leadership', look: 'Executive suite', color: '#24345c', panels: 'Department dashboards, team performance, SE progress' },
  board: { label: 'Board of Directors', group: 'Leadership', look: 'Boardroom', color: '#1d2b4f', panels: 'Company reports, board votes, meeting records' },
  part_owner: { label: 'Part Owner', group: 'Leadership', look: 'Command deck', color: '#a87508', panels: 'Most owner panels, as the Owner allows' },
  admin: { label: 'Admin', group: 'Leadership', look: 'Control desk', color: '#7a4fc2', panels: 'Approvals, member registry, roles' },
  owner: { label: 'Owner', group: 'Leadership', look: 'Comic command deck', color: '#b3261e', panels: 'Every dashboard, member registry, money, approvals, integrations, site content' },
};

// Who each account type is for and what its home portal holds, shown on log in and sign up.
export const ABOUT = {
  neighbor: 'You came to us with an idea or a project (prospect, customer or client). Your home portal: project status, files, invoices and messages.',
  job_seeker: 'You want help finding work or changing careers. Your home portal: career plan, vision board, coaching sessions and applications.',
  resident: 'You do the work with us as an independent contractor. Your home portal: task board, training hub, mentor and deadlines. Opens after approval.',
  kinfolk: 'You partner with us, mentor or represent the brand. Your home portal: partnership board, referrals and shared projects. Opens after approval.',
  admin_assistant: 'You support the Owner on the firm team. Your home portal: approvals, member registry, calendar and meeting log. Approved by the Owner.',
  mentor: 'You train and grade Residents. Your home portal: grading queue, Resident progress and reviews. Set by the Owner.',
  supervisor: 'You lead a team of Residents. Your home portal: grading queue, Resident progress and reviews. Set by the Owner.',
  c_suite: 'You are an executive officer. Your home portal: department dashboards and team performance. Approved by the Owner.',
  board: 'You sit on the board. Your home portal: company reports, board votes and meeting records. Approved by the Owner.',
  part_owner: 'You co-own the firm. Your home portal: most owner panels, as the Owner allows. Approved by the Owner.',
  admin: 'You administer the firm. Your home portal: approvals, member registry and roles. Set by the Owner.',
  owner: "The firm's Owner. Your home portal: every dashboard, approvals, money and settings.",
};
export const about = (t) => ABOUT[t] || '';
export const SELF_SIGNUP = ['neighbor', 'job_seeker', 'resident', 'kinfolk'];
export const TEAM_SIGNUP = ['admin_assistant', 'c_suite', 'board', 'part_owner'];
export const STAFF = ['owner', 'part_owner', 'admin', 'c_suite', 'board', 'mentor', 'supervisor'];
export const DESK = ['owner', 'admin', 'admin_assistant', 'part_owner'];
const approved = (p) => !!p && p.status === 'approved';
// Masters (the Owner and anyone the Owner grants) have full access to everything.
export const isMaster = (p) => approved(p) && (p.account_type === 'owner' || !!p.is_master);
export const isStaff = (p) => approved(p) && (STAFF.includes(p.account_type) || !!p.is_master);
export const isOwnerAdmin = (p) => approved(p) && (['owner', 'admin'].includes(p.account_type) || !!p.is_master);
export const isDesk = (p) => approved(p) && (DESK.includes(p.account_type) || !!p.is_master);
export const label = (t) => ACCOUNT_TYPES[t]?.label || t;
export const theme = (t) => ACCOUNT_TYPES[t] || ACCOUNT_TYPES.neighbor;
export const STATUS_TEXT = {
  pending: 'Waiting for approval',
  held: 'On hold',
  rejected: 'Not approved',
  suspended: 'Suspended',
  approved: 'Approved',
};

// Sign-in guard: people must sign in under the account type they registered with ("I am a…").
export const wrongTypeMessage = (chosen) =>
  `This account isn’t registered as a ${label(chosen)}. Choose the account type you signed up with and try again. ` +
  'Google sign-ups start as Neighbors. If you signed up under the wrong type, contact us and the Owner will reset it.';
export const typeMatches = (profile, chosen) => !!profile && profile.account_type === chosen;
