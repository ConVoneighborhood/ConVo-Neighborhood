// CVN Mail words and numbers shared by every mail page.
export const OFFICE = 'conversation@convoneighborhood.com';
export const SPAM = { goal: 0.1, stop: 0.3 };
// What the spam number means today. null: nothing has been delivered yet.
export function spamState(rate) {
  if (rate == null) return { tone: 'lock', word: 'No sends yet' };
  if (rate >= SPAM.stop) return { tone: 'bad', word: 'Stop marketing' };
  if (rate >= SPAM.goal) return { tone: 'wait', word: 'Slow down' };
  return { tone: 'ok', word: 'Good' };
}
export const pct = (r) => (r == null ? 'none yet' : `${Number(r).toFixed(2)}%`);
export const CHECKS = {
  team: [['asked', 'I only emailed people who asked us to, or people I am working with.'], ['answered', 'I answered my inbox, or said when I will.'], ['number', 'I looked at today’s spam number.'], ['report', 'I told the office about any wrong address or anyone who wants us to stop.']],
  master: [['office', 'Every message to conversation@ has an answer or a plan.'], ['complaints', 'I looked at every spam report and every bounced email.'], ['gmail', 'I read the Gmail spam number in Postmaster Tools and wrote it below.']],
};
export const stamp = (t) => new Date(t).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const STATE = { internal: 'Delivered in the portal', queued: 'Waiting to send', sending: 'Sending', sent: 'Sent', failed: 'Did not send', received: '', cancelled: 'Cancelled' };
// Database messages are written for people; anything else gets one plain line.
export const say = (error) => (error?.code === 'P0001' ? error.message : 'That did not work. Please try again.');
