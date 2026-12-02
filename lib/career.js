export const STAGES = {
  intake: 'Intake', planning: 'Career plan', coaching: 'Coaching', applying: 'Applying',
  interviewing: 'Interviewing', offer: 'Offer', placed: 'Placed 🎉', paused: 'Paused',
};
export const STAGE_STEPS = ['intake', 'planning', 'coaching', 'applying', 'interviewing', 'offer', 'placed'];
export const APP_STATUS = {
  saved: 'Saved', applied: 'Applied', interview: 'Interview', offer: 'Offer', hired: 'Hired 🎉', rejected: 'Not selected', withdrawn: 'Withdrawn',
};
export const SESSION_STATUS = { requested: 'Requested', confirmed: 'Confirmed', done: 'Done', cancelled: 'Cancelled' };
export const appPill = (s) => ({ hired: 'ok', offer: 'ok', interview: 'wait', applied: '', saved: 'lock', rejected: 'bad', withdrawn: 'lock' }[s] || '');
export const VISION_COLORS = { gold: '#f6d36b', orange: '#f7b27a', sky: '#9fd3f0', green: '#a8d8a0', pink: '#f4b6c8', cream: '#fbf3e1' };
