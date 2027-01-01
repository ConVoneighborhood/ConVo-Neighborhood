// Words shared by the Handover pages.
export const STAGE = { packaged: 'Packaged', semi: 'Semi-packaged', started: 'Just started' };
export const HO_STATUS = { waiting: 'Waiting for “Got it”', active: 'In motion', review: 'In review', final: 'Waiting for final approval', done: 'Finished' };
export const HO_PILL = { waiting: 'wait', active: '', review: 'wait', final: 'wait', done: 'ok' };
export const DECISION = { none: 'Has not answered yet', more_time: 'Needs more time', changes: 'Asked for a change', approved: 'Approved' };
export const MAX = 240;

// The short brief that goes with the work: into an email, or into an AI.
export function brief(h, posts = [], holder = null) {
  const links = posts.filter((p) => p.url?.startsWith('https://')).map((p) => `- ${p.body ? `${p.body}: ` : ''}${p.url}`);
  const said = posts.filter((p) => ['note', 'decision'].includes(p.kind) && p.body).slice(-5).map((p) => `- ${p.body}`);
  return [`Project: ${h.title} (${STAGE[h.stage]}, ${h.progress}% done)`, holder && `Handed over to: ${holder.name}, ${holder.title}`, h.stands && `Where it stands: ${h.stands}`, `Next move: ${h.next_move}`, h.due_date && `Due: ${h.due_date}`,
    links.length && `Links:\n${links.join('\n')}`, said.length && `Latest decisions and notes:\n${said.join('\n')}`].filter(Boolean).join('\n');
}
export const HIRE = { talking: 'Talking', ordered: 'Ordered', delivered: 'Delivered', finished: 'Finished' };
export const FIVERR = 'https://www.fiverr.com/';
