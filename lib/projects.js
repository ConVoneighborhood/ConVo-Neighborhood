export const PROJECT_STATUS = {
  intake: 'Intake',
  planning: 'Planning',
  in_progress: 'In progress',
  review: 'Your review',
  delivered: 'Delivered',
  on_hold: 'On hold',
  cancelled: 'Cancelled',
};
export const STEPS = ['intake', 'planning', 'in_progress', 'review', 'delivered'];
export const INVOICE_STATUS = { draft: 'Draft', sent: 'Due', paid: 'Paid', void: 'Void' };
export const money = (n, c = 'USD') => {
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: c }).format(Number(n || 0)); }
  catch { return `${c} ${Number(n || 0).toFixed(2)}`; }
};
export const day = (d) => (d ? new Date(d + (String(d).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
export const when = (d) => (d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
export const pillFor = (s) => ({ delivered: 'ok', paid: 'ok', review: 'wait', sent: 'wait', on_hold: 'lock', draft: 'lock', cancelled: 'bad', void: 'bad' }[s] || '');
