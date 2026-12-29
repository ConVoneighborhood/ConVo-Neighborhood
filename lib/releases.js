// The release calendar shown in the member portals. Rows live in cvn_releases (edited on /releases by the desk).
const TODAY = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Chicago' })).setHours(0, 0, 0, 0);
export const daysTo = (d) => Math.round((new Date(`${d}T00:00:00`).setHours(0, 0, 0, 0) - TODAY()) / 864e5);
export const longDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
export function when(r) {
  if (r.status === 'open') return { text: 'Open now', tone: 'ok' };
  if (r.status === 'planned' || !r.release_date) return { text: 'Date coming soon', tone: 'lock' };
  const n = daysTo(r.release_date);
  const left = n > 1 ? ` · ${n} days` : n === 1 ? ' · tomorrow' : n === 0 ? ' · today' : '';
  return { text: `${longDate(r.release_date)}${left}`, tone: 'wait', past: n < 0 };
}
const rank = { dated: 0, open: 1, planned: 2 };
export const sortReleases = (rows) => [...(rows || [])].sort((a, b) =>
  rank[a.status] - rank[b.status] || String(a.release_date || '').localeCompare(String(b.release_date || '')) || a.position - b.position);
