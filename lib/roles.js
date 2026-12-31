// Account types and workstation looks from System Setup → Portal Login Map + Workstation Blueprint.
export const ACCOUNT_TYPES = {
  neighbor: { label: 'Neighbor', group: 'Clients, customers & prospects', look: 'Neighborhood porch', color: '#e8701a', panels: 'Project status, files, invoices, messages' },
  job_seeker: { label: 'Job Seeker', group: 'Neighbors', look: 'Career launchpad', color: '#3aa0d8', panels: 'Career plan, vision board, coaching sessions, applications' },
  resident: { label: 'Resident', group: 'Contractors', look: 'Hero headquarters', color: '#2f6fd1', panels: 'Task board, SE Training Hub, Claude coach, deadlines, chapter badges' },
  kinfolk: { label: 'Kinfolk', group: 'Partners & brand ambassadors', look: 'Alliance hall', color: '#3f8f4a', panels: 'Partnership board, referrals, shared projects, pairings' },
  admin_assistant: { label: 'Admin Executive', group: 'Leadership', look: 'Command deck', color: '#7a4fc2', panels: 'Every dashboard, member registry, money, approvals, integrations, site content (full access, like the Owner)' },
  supervisor: { label: 'Supervisor', group: 'Firm team', look: 'Review station', color: '#b4471a', panels: 'Grading queue, Resident progress, reviews' },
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
  resident: 'You do the work with us as an independent contractor. Your home portal: task board, training hub, supervisor and deadlines. Opens after approval.',
  kinfolk: 'You partner with us or represent the brand. Your home portal: partnership board, referrals and shared projects. Opens after approval.',
  admin_assistant: 'You run the firm alongside the Owner with full access. Your home portal: every dashboard, approvals, money and settings. Set by the Owner.',
  supervisor: 'You lead a team of Residents. Your home portal: grading queue, Resident progress and reviews. Set by the Owner.',
  c_suite: 'You are an executive officer. Your home portal: department dashboards and team performance. Approved by the Owner.',
  board: 'You sit on the board. Your home portal: company reports, board votes and meeting records. Approved by the Owner.',
  part_owner: 'You co-own the firm. Your home portal: most owner panels, as the Owner allows. Approved by the Owner.',
  admin: 'You administer the firm. Your home portal: approvals, member registry and roles. Set by the Owner.',
  owner: "The firm's Owner. Your home portal: every dashboard, approvals, money and settings.",
};
export const about = (t) => ABOUT[t] || '';
export const SELF_SIGNUP = ['neighbor', 'job_seeker', 'resident', 'kinfolk'];
export const TEAM_SIGNUP = ['c_suite', 'board', 'part_owner'];
export const STAFF = ['owner', 'admin_assistant', 'part_owner', 'admin', 'c_suite', 'board', 'mentor', 'supervisor'];
export const DESK = ['owner', 'admin', 'admin_assistant', 'part_owner'];
const approved = (p) => !!p && p.status === 'approved';
// Masters (the Owner and anyone the Owner grants) have full access to everything.
export const isMaster = (p) => approved(p) && (['owner', 'admin_assistant'].includes(p.account_type) || !!p.is_master);
export const isStaff = (p) => approved(p) && (STAFF.includes(p.account_type) || !!p.is_master);
export const isOwnerAdmin = (p) => approved(p) && (['owner', 'admin', 'admin_assistant'].includes(p.account_type) || !!p.is_master);
export const isDesk = (p) => approved(p) && (DESK.includes(p.account_type) || !!p.is_master);
// Chairs are held by a Resident for as long as the Owner says. The person's account and Resident portal never change.
export const CHAIRS = { admin_executive: 'Admin Executive' };
export const chairOf = (p) => CHAIRS[p?.chair] || null;
// Everyone at the firm is a Resident first, the Owner included.
export const isResident = (p) => !!p && (p.account_type === 'resident' || p.account_type === 'owner' || !!p.chair);
export const title = (p) => (p.account_type === 'owner' ? 'Resident · Owner' : chairOf(p) ? `Resident · ${chairOf(p)} chair` : label(p.account_type));
// Retired account types still stored on older profiles: shown as the type that replaced them.
// 'mentor' is not on the CVN career ladder; those accounts work as Supervisors.
const RETIRED = { mentor: 'supervisor' };
export const label = (t) => ACCOUNT_TYPES[RETIRED[t] || t]?.label || t;
export const theme = (t) => ACCOUNT_TYPES[RETIRED[t] || t] || ACCOUNT_TYPES.neighbor;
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
