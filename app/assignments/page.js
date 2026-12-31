import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isStaff } from '@/lib/roles';
import AssignmentBoard, { AssignmentDesk } from '@/components/Assignments';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Assignments | ConVo Neighborhood' };

export default async function Assignments() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/assignments');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const desk = isDesk(profile), team = profile.account_type === 'resident' || isStaff(profile);
  const none = Promise.resolve({ data: [] });
  const [{ data: feed }, { data: mine }, { data: taken }, { data: people }] = await Promise.all([
    team ? supabase.rpc('assign_feed') : none,
    supabase.rpc('assign_mine'),
    desk ? supabase.rpc('assign_desk') : none,
    desk ? supabase.from('profiles').select('id,professional_name,account_type').eq('status', 'approved').order('professional_name') : none,
  ]);
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #e8701a, #2a1a0c)' }}>
        <h1>Assignments</h1>
        <p style={{ margin: 0, opacity: .92 }}>{team ? 'New work rolls down the feed. Drag what you want into your workstation, one or many at a time.' : 'The work you were given.'}</p>
      </section>
      {desk && <AssignmentDesk people={people || []} taken={taken || []} />}
      <AssignmentBoard feed={feed || []} mine={mine || []} team={team} />
    </>
  );
}
