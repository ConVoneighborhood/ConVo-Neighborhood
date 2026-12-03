import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { STAGES } from '@/lib/career';
import { OpenCenter, BPStepsEditor } from '@/components/CareerTools';

export const dynamic = 'force-dynamic';

export default async function Pipeline({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/career/pipeline');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const desk = isDesk(profile);
  const { data } = await supabase.rpc('car_pipeline');
  const rows = data || [];
  if (!desk && !rows.length) redirect('/career');
  const sp = await searchParams;
  const stage = sp?.stage || 'all';
  const shown = rows.filter((r) => stage === 'all' || (stage === 'business' && r.bp_opt_in) || r.stage === stage || (stage === 'mine' && r.consultant_id === user.id) || (stage === 'unassigned' && !r.consultant_id));

  let bpSteps = [];
  if (desk && stage === 'business') {
    const { data: st } = await supabase.from('bp_steps').select('*').order('position');
    bpSteps = st || [];
  }
  let addable = [];
  if (desk) {
    const have = new Set(rows.map((r) => r.user_id));
    const { data: ppl } = await supabase.from('profiles').select('id,professional_name,member_id,account_type,department').eq('status', 'approved').in('account_type', ['neighbor', 'job_seeker']);
    addable = (ppl || []).filter((p) => !have.has(p.id));
  }

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #3aa0d8, #14324a)' }}>
        <p className="pill">Job Seeker Center</p>
        <h1>Job seeker pipeline</h1>
        <p style={{ margin: 0, opacity: .92 }}>{rows.length} job seekers · {rows.filter((r) => !r.consultant_id).length} without a consultant · {rows.filter((r) => r.paying).length} paying · {rows.filter((r) => r.stage === 'placed').length} placed · {rows.filter((r) => r.bp_opt_in).length} in Business Packaging</p>
      </section>

      <nav className="tabs">
        {[['all', 'Everyone'], ['business', `🏪 Business Packaging (${rows.filter((r) => r.bp_opt_in).length})`], ['mine', 'My job seekers'], ['unassigned', 'No consultant'], ...Object.entries(STAGES)].map(([k, v]) => (
          <a key={k} href={`/career/pipeline?stage=${k}`} className={stage === k ? 'on' : ''}>{v}</a>
        ))}
      </nav>

      {stage === 'business' && (
        <div className="card" style={{ borderTop: '6px solid #a87508' }}>
          <h2 style={{ marginTop: 0 }}>🏪 Business Packaging</h2>
          <p className="muted" style={{ marginTop: 0 }}>Job seekers who chose to invest some of their earnings in their own business or side hustle with CVN. Only the member can opt in; the consultant or the desk checks off each step as it is delivered.</p>
          {desk && <BPStepsEditor steps={bpSteps} />}
        </div>
      )}
      {!shown.length && <div className="card"><p>{stage === 'business' ? 'Nobody has started Business Packaging yet.' : 'No job seekers here.'}</p></div>}
      <div className="members">
        {shown.map((r) => (
          <a key={r.user_id} href={`/career/${r.user_id}`} className="card project-card" style={{ borderTop: '6px solid #3aa0d8' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <div><b style={{ fontSize: '1.1rem' }}>{r.name}</b><div className="muted">{r.member_id}{r.country ? ` · ${r.country}` : ''}</div></div>
              <span className="pill">{STAGES[r.stage]}</span>
            </div>
            <p style={{ margin: '8px 0 4px' }}>{r.target_role || <span className="muted">Target role not set</span>}</p>
            <p className="muted" style={{ margin: 0, fontSize: '.9rem' }}>
              Consultant: {r.consultant || 'none'} · Intake {r.intake_complete ? '✓' : '✗'} · {r.applications} applied · {r.interviews} interviews · {r.paying ? 'Paying' : 'Not paying'}
            </p>
            {r.next_step && <p style={{ margin: '6px 0 0', fontSize: '.9rem' }}><b>Next:</b> {r.next_step}</p>}
            {r.bp_opt_in && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px dashed var(--line)' }}>
                <p style={{ margin: 0, fontSize: '.9rem' }}>🏪 <b>Business Packaging:</b> {r.bp_business_name || (r.bp_kind === 'business' ? 'Full business' : 'Side hustle')} · {r.bp_done}/{r.bp_total}</p>
                <div className="bar" style={{ marginTop: 4 }}><span style={{ width: `${r.bp_total ? (100 * r.bp_done) / r.bp_total : 0}%` }} /></div>
              </div>
            )}
          </a>
        ))}
      </div>

      {desk && addable.length > 0 && (
        <div className="card">
          <h3>Open a launchpad for a Neighbor</h3>
          <p className="muted">Job Seekers get one automatically. Open one for a Neighbor who is using Job Consulting.</p>
          {addable.map((p) => (
            <div key={p.id} className="file-row" style={{ alignItems: 'center' }}>
              <span>{p.professional_name} · {p.member_id}{p.department ? ` · ${p.department}` : ''}</span>
              <OpenCenter userId={p.id} />
            </div>
          ))}
        </div>
      )}
    </>
  );
}
