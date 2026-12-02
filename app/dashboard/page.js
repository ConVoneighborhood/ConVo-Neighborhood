import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { label, theme, isStaff, isDesk, STATUS_TEXT } from '@/lib/roles';
import { PROJECT_STATUS, money, day, when, pillFor } from '@/lib/projects';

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
  let porch = null;
  if (ok && !isDesk(profile) && ['neighbor', 'job_seeker', 'kinfolk'].includes(profile.account_type)) {
    const [{ data: pr }, { data: inv }, { data: msgs }] = await Promise.all([
      supabase.from('projects').select('*').eq('client_id', user.id).order('updated_at', { ascending: false }),
      supabase.from('invoices').select('*').eq('client_id', user.id).eq('status', 'sent').order('due_date'),
      supabase.from('notifications').select('*').eq('user_id', user.id).eq('kind', 'message').order('created_at', { ascending: false }).limit(3),
    ]);
    porch = { projects: pr || [], due: inv || [], msgs: msgs || [] };
  }
  if (ok && isDesk(profile)) {
    const [{ count: active }, { data: due }] = await Promise.all([
      supabase.from('projects').select('id', { count: 'exact', head: true }).not('status', 'in', '(delivered,cancelled)'),
      supabase.from('invoices').select('amount,currency').eq('status', 'sent'),
    ]);
    desk.projects = active || 0;
    desk.due = Object.entries((due || []).reduce((a, i) => ({ ...a, [i.currency]: (a[i.currency] || 0) + Number(i.amount) }), {})).map(([c, n]) => money(n, c)).join(' + ') || money(0);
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
          {desk && (
            <div className="card"><h3>Client projects</h3>
              <p className="stat">{desk.projects}</p><p className="muted">active · {desk.due} invoiced and unpaid</p>
              <p className="row-actions"><a className="btn" href="/projects">Projects</a><a className="btn ghost" href="/invoices">Invoices</a></p></div>
          )}
          {porch && porch.projects.slice(0, 4).map((p) => (
            <a key={p.id} href={`/projects/${p.id}`} className="card project-card">
              <span className={`pill ${pillFor(p.status)}`}>{PROJECT_STATUS[p.status]}</span>
              <h3 style={{ margin: '8px 0 2px' }}>{p.title}</h3>
              <div className="bar" style={{ margin: '12px 0 6px' }}><span style={{ width: `${p.progress}%` }} /></div>
              <p className="muted" style={{ margin: 0 }}>{p.progress}% done{p.due_date ? ` · due ${day(p.due_date)}` : ''}</p>
            </a>
          ))}
          {porch && !porch.projects.length && (
            <div className="card"><h3>Your projects</h3><p className="muted">When the firm opens a project for you, its status, files, invoices and messages show up here.</p></div>
          )}
          {porch && (
            <div className="card"><h3>Invoices</h3>
              {porch.due.length ? <>
                <p className="stat">{porch.due.length}</p><p className="muted">due · next {porch.due[0].number}, {money(porch.due[0].amount, porch.due[0].currency)}{porch.due[0].due_date ? ` by ${day(porch.due[0].due_date)}` : ''}</p>
              </> : <p className="muted">You are all paid up. 🎉</p>}
              <p><a className="btn ghost" href="/invoices">View invoices</a></p></div>
          )}
          {porch && porch.msgs.length > 0 && (
            <div className="card"><h3>Latest messages</h3>
              {porch.msgs.map((m) => <p key={m.id} style={{ margin: '0 0 8px' }}><a href={m.link}><b>{m.title}</b></a><br /><span className="muted">{m.body} · {when(m.created_at)}</span></p>)}
            </div>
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
          {!isDesk(profile) && !['resident', 'neighbor'].includes(profile.account_type) && (
            <div className="card"><h3>{t.look}</h3><p className="muted">Your {t.panels.toLowerCase()} are being built next.</p></div>
          )}
          <div className="card"><h3>Notifications</h3><p className="muted">Approvals, messages and updates.</p><p><a className="btn ghost" href="/notifications">View</a></p></div>
        </div>
      )}
    </>
  );
}
