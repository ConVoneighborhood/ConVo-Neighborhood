import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function Onboarding() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login');
  const admin = profile?.status === 'approved' && (['owner', 'admin', 'admin_assistant', 'part_owner', 'c_suite'].includes(profile.account_type) || !!profile.is_master);
  const [{ data: stages }, { data: tests }, { data: attempts }, { data: progress }] = await Promise.all([
    supabase.from('onboarding_stages').select('*').order('position'),
    supabase.from('onboarding_tests').select('id,slug,title,kind,stage_id,position,duration_minutes,graded').not('stage_id', 'is', null).order('position'),
    supabase.from('onboarding_attempts').select('test_id,status,passed,percent,attempt_no').eq('user_id', user.id).order('attempt_no'),
    supabase.from('onboarding_progress').select('*').eq('user_id', user.id),
  ]);
  const last = {};
  (attempts || []).forEach((a) => { last[a.test_id] = a; });
  const prog = Object.fromEntries((progress || []).map((p) => [p.stage_id, p]));

  function status(t) {
    const a = last[t.id];
    if (!a) return <span className="pill">Not started</span>;
    if (a.status === 'in_progress') return <span className="pill wait">In progress</span>;
    if (a.status === 'submitted') return <span className="pill wait">Waiting for your supervisor</span>;
    if (a.passed) return <span className="pill ok">Passed{a.percent != null ? ` · ${Math.round(a.percent)}%` : ''}</span>;
    return <span className="pill bad">Not passed{a.percent != null ? ` · ${Math.round(a.percent)}%` : ''}</span>;
  }

  return (
    <>
      <h1>{admin ? 'Contractor Onboarding · admin view' : 'Your Onboarding Path'}</h1>
      {admin && (
        <div className="card" style={{ borderColor: '#f6c27a' }}>
          <p style={{ margin: 0 }}><b>Admin access:</b> every stage is open to you, so you can open and take any of the 36 contractor tests. The 3 supervisor forms (both feedback reviews and the Job Seeker Consultation Intake) are under <a href="/reviews">Review tools</a>. Residents still unlock stages in order.</p>
          <p className="row-actions" style={{ marginTop: 10 }}><a className="btn sm" href="/reviews">Review tools</a><a className="btn ghost sm" href="/hq/roster">SE roster</a><a className="btn ghost sm" href="/admin">Command Deck</a></p>
        </div>
      )}
      <p className="muted">Your Position. Your Pace. Your Potential. Finish every test in a stage, then your supervisor signs it off to open the next one. Pass mark: 80%.</p>
      {(stages || []).map((s) => {
        const p = prog[s.id] || {};
        const unlocked = p.unlocked !== false;
        return (
          <section key={s.id} className={`card ${unlocked ? '' : 'locked'}`}>
            <div className={`stage ${unlocked ? '' : 'locked'}`}>
              <div className="num">{s.position}</div>
              <div style={{ flex: 1 }}>
                <h2 style={{ marginBottom: 4 }}>{s.title}</h2>
                <p className="muted" style={{ margin: 0 }}>{s.description}</p>
              </div>
              <div>{p.complete ? <span className="pill ok">Complete</span> : unlocked ? <span className="pill wait">{p.tests_done || 0}/{p.tests_total || 0} done</span> : <span className="pill lock">Locked</span>}</div>
            </div>
            {unlocked && (
              <table style={{ marginTop: 12 }}><tbody>
                {(tests || []).filter((t) => t.stage_id === s.id).map((t) => (
                  <tr key={t.id}>
                    <td><a href={`/onboarding/test/${t.slug}`}><b>{t.title}</b></a><br /><span className="muted">{t.duration_minutes ? `${t.duration_minutes} min` : ''}{t.kind !== 'test' ? ` · ${t.kind}` : ''}</span></td>
                    <td style={{ textAlign: 'right' }}>{status(t)}</td>
                  </tr>
                ))}
              </tbody></table>
            )}
            {unlocked && p.tests_total > 0 && p.tests_done === p.tests_total && !p.complete && <p className="muted">All tests done. Waiting for your supervisor's stage sign-off.</p>}
          </section>
        );
      })}
    </>
  );
}
