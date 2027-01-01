// Friendly names and groups for every platform table, for the Configure control center.
export const TABLE_GROUPS = [
  ['Members & accounts', [['profiles', 'Members (all accounts)'], ['notifications', 'Notifications']]],
  ['Onboarding & training', [['onboarding_stages', 'Onboarding stages'], ['onboarding_tests', 'Onboarding tests & forms'], ['onboarding_items', 'Test questions'], ['onboarding_item_keys', 'Answer keys (private)'], ['onboarding_attempts', 'Test attempts'], ['onboarding_answers', 'Test answers'], ['onboarding_stage_signoffs', 'Stage sign-offs'], ['onboarding_reviews', 'Supervisor reviews']]],
  ['Residents · SE Training Hub', [['se_roster', 'SE roster'], ['se_chapters', 'Chapters & badges'], ['se_chapter_progress', 'Chapter proof & badges earned'], ['se_tasks', 'Task board / assignments'], ['se_coursework', 'Coursework'], ['se_checkins', 'Weekly check-ins']]],
  ['Neighbors · projects & money', [['projects', 'Projects'], ['project_updates', 'Project updates'], ['project_files', 'Project files'], ['project_messages', 'Project messages'], ['project_members', 'Project team (partners)'], ['invoices', 'Invoices']]],
  ['Handover', [['handovers', 'Handovers'], ['handover_people', 'Reviewers and helpers'], ['handover_posts', 'Handover notes and screens'], ['handover_freelancers', 'Fiverr freelancers']]],
  ['Job Seekers · career', [['career_profiles', 'Career launchpads'], ['career_goals', 'Career plan steps'], ['vision_items', 'Vision board items'], ['coaching_sessions', 'Coaching sessions'], ['job_applications', 'Job applications']]],
  ['Business Packaging', [['bp_members', 'Members in Business Packaging'], ['bp_steps', 'Checklist steps'], ['bp_progress', 'Steps checked off']]],
  ['Library (ghostwriting)', [['books', 'Library books'], ['book_steps', 'Book checklist steps'], ['book_progress', 'Book checklist ticks']]],
  ['Messaging & meetings', [['conversations', 'Conversations'], ['conversation_members', 'Chat members'], ['messages', 'Messages'], ['meetings', 'Video meetings & calls'], ['meeting_invites', 'Meeting invites']]],
  ['Checklists & Typing Room', [['check_items', 'Checklist tasks'], ['check_ticks', 'Tasks checked off'], ['typing_platforms', 'Typing sites'], ['typing_accounts', 'Typing usernames'], ['typing_results', 'Practice scores'], ['typing_certificates', 'Typing certificates']]],
  ['Firm setup', [['cvn_settings', 'Settings (firm profile, rules)'], ['cvn_departments', 'Departments'], ['cvn_services', 'Services & pricing'], ['service_requests', 'Service requests'], ['cvn_integrations', 'Integrations'], ['cvn_audit', 'Activity log']]],
  ['Kinfolks · alliance', [['kinfolk_profiles', 'Partner cards'], ['partner_posts', 'Partnership board posts'], ['partner_interest', 'Interest on posts'], ['referrals', 'Referrals'], ['mentorships', 'Pairings'], ['kin_meetings', 'Meetings & rapport']]],
];
export const TABLE_LABEL = Object.fromEntries(TABLE_GROUPS.flatMap(([, t]) => t));
export const ROLE_OPTIONS = [
  ['', 'Everyone'], ['neighbor', 'Neighbors'], ['job_seeker', 'Job Seekers'], ['resident', 'Residents'], ['kinfolk', 'Kinfolks'],
  ['admin_assistant', 'Admin Executives'], ['c_suite', 'C-Suite'], ['board', 'Board'], ['part_owner', 'Part Owners'],
];
