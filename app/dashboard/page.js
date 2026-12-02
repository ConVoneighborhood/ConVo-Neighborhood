import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { label, theme, isStaff, isDesk, STATUS_TEXT } from '@/lib/roles';

export const dynamic = 'force-dynamic';

const WAIT = {
  pending: 'Your account is waiting for approval. You will get a notification as soon as it is reviewed.',
  held: 'Your account is on hold. The firm will contact you, or you can reach out through the contact details in your handbook.',
  rejected: 'Your registration was not approved. If you think this is a mistake, contact ConVo Neighborhood.',
  suspended: 'Your account is suspended. Contact the Owner or your supervisor.',
};

export default async function Dashboard() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login');
  if (!profile) return <div className="card"><h1>Setting up your profile…</h1><p>Refresh in a moment. If this stays, contact the Owner.</p></div>;
  const t = theme(profile.account_type);
  const ok = profile.status === 'approved';

  let progress = [], desk = null;
  if (profile.account_type === 'resident') {
    const { data } = await supabase.from('onboarding_progress').select('*').eq('user_id', user.id).order('stage_position');
    progress = data || [];
  }
  if (isDesk(profile)) {
    const { data } = await supabase.from('profiles').select('status,account_type,paying');
    desk = { pending: (data || []).filter((p) => p.status === 'pending').length, members: (data || []).length };
  }
  const done = progress.reduce((a, s) => a + Number(s.tests_done), 0);
  const total = progress.reduce((a, s) => a + Number(s.tests_total), 0);

  return (
    <>
      <section className="hero" style={{ background: `linear-gradient(135deg, ${t.color}, #2a1a0c)` }}>
        <p className="pill">{t.look} · {label(profile.account_type)}{profile.member_id ? ` · ${profile.member_id}` : ''}</p>
        <h1>Hey {profile.professional_name}, welcome home.</h1>
        <p style={{ margin: 0, opacity: .9 }}>{t.panels}</p>
      </section>

      {!ok && (
        <div className="card" style={{ borderColor: '#f6c27a' }}>
          <h2>{STATUS_TEXT[profile.status] || profile.status}</h2>
          <p>{WAIT[profile.status]}</p>
          {profile.account_type === 'resident' && profile.status === 'pending' && <p>While you wait, complete <b>Stage 1: Welcome to the Neighborhood</b>, starting with your Contractor Application. <a className="btn" href="/onboarding">Start Stage 1</a></p>}
        </div>
      )}

      {ok && (
        <div className="grid">
          {desk && (
            <div className="card"><h3>{profile.account_type === 'admin_assistant' ? 'Control desk' : 'Command deck'}</h3>
              <p className="stat">{desk.pending}</p><p className="muted">waiting for approval · {desk.members} members</p>
              <p><a className="btn" href="/admin">Open</a></p></div>
          )}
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
          {!isDesk(profile) && profile.account_type !== 'resident' && (
            <div className="card"><h3>{t.look}</h3><p className="muted">Your {t.panels.toLowerCase()} are being built next.</p></div>
          )}
          <div className="card"><h3>Notifications</h3><p className="muted">Approvals, messages and updates.</p><p><a className="btn ghost" href="/notifications">View</a></p></div>
        </div>
      )}
    </>
  );
}
