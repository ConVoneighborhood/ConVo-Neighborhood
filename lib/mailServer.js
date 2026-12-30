import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isMaster } from '@/lib/roles';
// Who is looking at a mail page, and what they may open. The database enforces the same rules.
export async function mailPage(path) {
  const s = await getSession();
  if (!s.user) redirect(`/login?next=${path}`);
  if (!s.profile || s.profile.status !== 'approved') redirect('/dashboard');
  const [{ data: team }, { data: market }] = await Promise.all([s.supabase.rpc('cvn_is_team'), s.supabase.rpc('mail_can_market')]);
  return { ...s, team: !!team, market: !!market, master: isMaster(s.profile) };
}
