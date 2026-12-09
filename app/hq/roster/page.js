import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { BALANCE_PILL, BADGE_ICON } from '@/lib/se';

export const dynamic = 'force-dynamic';
const d = (x) => (x ? new Date(x + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—');

export default async function Roster({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/hq/roster');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const { data } = await supabase.rpc('se_roster_view');
  const rows = (data || []).filter((r) => r.user_id !== user.id);
  if (!rows.length && profile.account_type === 'resident') redirect('/hq');
  const sp = await searchParams;
  const f = sp?.show || 'all';
  const alerts = rows.filter((r) => r.balance_status && r.balance_status !== 'Balanced');
  const shown = rows.filter((r) => f === 'all' || (f === 'alerts' && r.balance_status && r.balance_status !== 'Balanced') || (f === 'mine' && (r.mentor_id === user.id || r.upline_id === user.id))
    || (f === 'training' && r.phase === 'training') || (f === 'working' && r.phase === 'working') || (f === 'nomentor' && !r.mentor_id));

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #2f6fd1, #101d3a)' }}>
        <p className="pill">SE Training Hub</p>
        <h1>SE roster</h1>
        <p style={{ margin: 0, opacity: .92 }}>{rows.length} SEs · {rows.filter((r) => r.phase === 'training').length} in training · {rows.filter((r) => r.approved_to_work).length} approved to work · {alerts.length} mentor alerts · {rows.filter((r) => !r.mentor_id).length} without a mentor</p>
      </section>
      <nav className="tabs">
        {[['all', 'Everyone'], ['alerts', `Supervisor alerts (${alerts.length})`], ['mine', 'My SEs'], ['nomentor', 'No supervisor'], ['training', 'Training'], ['working', 'Working']].map(([k, v]) => <a key={k} href={`/hq/roster?show=${k}`} className={f === k ? 'on' : ''}>{v}</a>)}
      </nav>
      {!shown.length && <div className="card"><p>{rows.length ? 'No SEs match.' : 'No Residents yet. Every approved Resident gets an SE number and a Hero HQ automatically.'}</p></div>}
      <div className="members">
        {shown.map((r) => (
          <a key={r.user_id} href={`/hq/${r.user_id}`} className="card project-card" style={{ borderTop: `6px solid ${r.balance_status && r.balance_status !== 'Balanced' ? 'var(--bad)' : '#2f6fd1'}` }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div><b style={{ fontSize: '1.1rem' }}>{r.name}</b><div className="muted">{r.se_no} · {r.member_id}{r.role_track ? ` · ${r.role_track}` : ''}</div></div>
              <span className={`pill ${r.approved_to_work ? 'ok' : ''}`}>{r.approved_to_work ? 'Approved' : r.phase === 'paused' ? 'Paused' : 'Training'}</span>
            </div>
            <p style={{ margin: '8px 0 2px' }}>Ch. {r.current_chapter} · {r.hero_level} · {r.badges} badges</p>
            <div className="badges sm">{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <span key={n} className={`badge-coin ${n <= r.badges ? 'on' : ''}`}>{Object.values(BADGE_ICON)[n - 1]}</span>)}</div>
            <p className="muted" style={{ margin: '6px 0 0', fontSize: '.9rem' }}>
              Coursework {r.coursework_pct ?? 0}% · on-time {r.on_time_rate ?? '—'}{r.on_time_rate != null ? '%' : ''} · {r.open_tasks} open{r.overdue ? `, ${r.overdue} overdue` : ''} · onboarding {r.onboarding_done}/{r.onboarding_total}
            </p>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: '.9rem' }}>Supervisor: {r.mentor || 'none'} · Upline: {r.upline || 'none'} · training ends {d(r.training_ends)}</p>
            {r.balance_status && <p style={{ margin: '6px 0 0' }}><span className={`pill ${BALANCE_PILL[r.balance_status] || ''}`}>{r.balance_status}</span> <span className="muted" style={{ fontSize: '.85rem' }}>week of {d(r.last_checkin)}{r.escalation ? ` · ${r.escalation}` : ''}</span></p>}
          </a>
        ))}
      </div>
    </>
  );
}
