export const ACCOUNT_TYPES = {
  neighbor: { label: 'Neighbor', group: 'Clients, customers & prospects' },
  job_seeker: { label: 'Job Seeker', group: 'Neighbors' },
  resident: { label: 'Resident', group: 'Contractors' },
  kinfolk: { label: 'Kinfolk', group: 'Partners, mentors & brand ambassadors' },
  admin_assistant: { label: 'Admin Assistant', group: 'Staff' },
  mentor: { label: 'Mentor', group: 'Staff' },
  supervisor: { label: 'Supervisor', group: 'Staff' },
  c_suite: { label: 'C-Suite', group: 'Leadership' },
  board: { label: 'Board of Directors', group: 'Leadership' },
  part_owner: { label: 'Part Owner', group: 'Leadership' },
  admin: { label: 'Admin', group: 'Leadership' },
  owner: { label: 'Owner', group: 'Leadership' },
};
export const SELF_SIGNUP = ['neighbor', 'job_seeker', 'resident', 'kinfolk'];
export const STAFF = ['owner', 'part_owner', 'admin', 'c_suite', 'board', 'mentor', 'supervisor'];
export const isStaff = (p) => !!p && STAFF.includes(p.account_type);
export const isOwnerAdmin = (p) => !!p && ['owner', 'admin'].includes(p.account_type);
export const label = (t) => ACCOUNT_TYPES[t]?.label || t;
