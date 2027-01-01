import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import Goals, { SharedGoals } from '@/components/Goals';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My goals | Neighborhood Portal' };

export default async function GoalsPage() {
  const { supabase, user } = await getSession();
  if (!user) redirect('/login?next=/goals');
  const { data: team } = await supabase.rpc('cafe_team');
  if (!team) redirect('/dashboard');
  const [{ data: mine, error }, { data: shared }] = await Promise.all([
    supabase.from('my_goals').select('*').eq('user_id', user.id).order('position').order('created_at'), supabase.rpc('goals_shared'),
  ]);
  return (
    <>
      <h1>My goals</h1>
      {error && <p className="error">Your goals did not load. Refresh to try again.</p>}
      <Goals goals={mine || []} />
      {(shared || []).length > 0 && <SharedGoals rows={shared} />}
    </>
  );
}
