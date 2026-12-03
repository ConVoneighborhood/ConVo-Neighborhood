import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, label } from '@/lib/roles';
import { BPStepsEditor } from '@/components/BusinessTools';

export const dynamic = 'force-dynamic';

export default async function BPPipeline({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/business/pipeline');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const desk = isDesk(profile);
  const { data } = await supabase.rpc('bp_pipeline');
  const rows = (data || []).filter((r) => r.user_id !== user.id);
  if (!desk && !rows.length) redirect('/business');
  const sp = await searchParams;
  const f = sp?.who || 'active';
  const groups = [['active', 'In progress'], ['job_seeker', 'Job Seekers'], ['resident', 'Residents'], ['kinfolk', 'Kinfolks'], ['neighbor', 'Neighbors'], ['team', 'Team'], ['paused', 'Paused']];
  const team = (t) => !['job_seeker', 'resident', 'kinfolk', 'neighbor'].includes(t);
  const shown = rows.filter((r) => f === 'active' ? r.opt_in : f === 'paused' ? !r.opt_in : f === 'team' ? r.opt_in && team(r.account_type) : r.opt_in && r.account_type === f);
  let steps = [];
  if (desk) { const { data: st } = await supabase.from('bp_steps').select('*').order('position'); steps = st || []; }

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #a87508, #2a1a0c)' }}>
        <p className="pill">Think for the future</p>
        <h1>Business Packaging pipeline</h1>
        <p style={{ margin: 0, opacity: .92 }}>{rows.filter((r) => r.opt_in).length} members building a business · {rows.filter((r) => r.opt_in && r.bp_done === r.bp_total && r.bp_total > 0).length} fully packaged · anyone can buy from CVN</p>
      </section>
      {desk && <div className="card"><BPStepsEditor steps={steps} /></div>}
      <nav className="tabs">{groups.map(([k, v]) => <a key={k} href={`/business/pipeline?who=${k}`} className={f === k ? 'on' : ''}>{v} ({rows.filter((r) => k === 'active' ? r.opt_in : k === 'paused' ? !r.opt_in : k === 'team' ? r.opt_in && team(r.account_type) : r.opt_in && r.account_type === k).length})</a>)}</nav>
      {!shown.length && <div className="card"><p>Nobody here yet. Members start Business Packaging themselves from their Business page.</p></div>}
      <div className="members">
        {shown.map((r) => (
          <a key={r.user_id} href={`/business/${r.user_id}`} className="card project-card" style={{ borderTop: '6px solid #a87508' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div><b style={{ fontSize: '1.1rem' }}>{r.business_name || (r.kind === 'business' ? 'Full business' : 'Side hustle')}</b><div className="muted">{r.name} · {label(r.account_type)} · {r.member_id}</div></div>
              <span className="pill">{r.kind === 'business' ? 'Business' : 'Side hustle'}</span>
            </div>
            {r.idea && <p style={{ margin: '6px 0 0', fontSize: '.9rem' }}>{r.idea}</p>}
            <div className="bar" style={{ margin: '10px 0 4px' }}><span style={{ width: `${r.bp_total ? (100 * r.bp_done) / r.bp_total : 0}%` }} /></div>
            <p className="muted" style={{ margin: 0, fontSize: '.9rem' }}>{r.bp_done}/{r.bp_total} steps · helper: {r.helper || 'the desk'}{r.paying ? ' · paying' : ''}</p>
          </a>
        ))}
      </div>
    </>
  );
}
