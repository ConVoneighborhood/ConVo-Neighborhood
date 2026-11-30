import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { label, isStaff, isOwnerAdmin } from '@/lib/roles';

export const dynamic = 'force-dynamic';

export default async function Dashboard() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login');
  if (!profile) return <div className="card"><h1>Setting up your profile…</h1><p>Refresh in a moment. If this stays, contact the Owner.</p></div>;

  let progress = [];
  if (profile.account_type === 'resident') {
    const { data } = await supabase.from('onboarding_progress').select('*').eq('user_id', user.id).order('stage_position');
    progress = data || [];
  }
  const done = progress.reduce((a, s) => a + Number(s.tests_done), 0);
  const total = progress.reduce((a, s) => a + Number(s.tests_total), 0);

  return (
    <>
      <p className="pill">{label(profile.account_type)} workstation</p>
      <h1>Hey {profile.professional_name}, welcome home.</h1>
      <div className="grid">
        {profile.account_type === 'resident' && (
          <div className="card">
            <h3>Onboarding</h3>
            <p className="muted">{done} of {total} tests complete</p>
            <div className="bar"><span style={{ width: `${total ? (100 * done) / total : 0}%` }} /></div>
            <p><a className="btn" href="/onboarding">Continue</a></p>
          </div>
        )}
        {isStaff(profile) && (
          <div className="card"><h3>Mentor tools</h3><p className="muted">Grade written answers, sign off stages and write supervisor reviews.</p><p><a className="btn" href="/mentor">Open</a></p></div>
        )}
        {isOwnerAdmin(profile) && (
          <div className="card"><h3>Owner controls</h3><p className="muted">Account types, supervisors and everyone in the portal.</p><p><a className="btn" href="/admin">Open</a></p></div>
        )}
        {['neighbor', 'job_seeker', 'kinfolk'].includes(profile.account_type) && (
          <div className="card"><h3>Your projects</h3><p className="muted">Project tracking, booking and messages are coming to your workstation next.</p></div>
        )}
      </div>
    </>
  );
}
