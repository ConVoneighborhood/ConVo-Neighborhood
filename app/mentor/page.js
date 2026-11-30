import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isStaff } from '@/lib/roles';
import { GradeAnswer, SignOff, MentorNote } from '@/components/MentorActions';
import ReviewForm from '@/components/ReviewForm';

export const dynamic = 'force-dynamic';

export default async function Mentor() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login');
  if (!isStaff(profile)) return <div className="card"><h1>Mentor tools</h1><p>This area is for mentors, supervisors and leadership.</p></div>;

  const [{ data: submitted }, { data: progress }, { data: reviews }, { data: people }, { data: failed }] = await Promise.all([
    supabase.from('onboarding_attempts').select('id,user_id,attempt_no,submitted_at,test_id').eq('status', 'submitted').order('submitted_at'),
    supabase.from('onboarding_progress').select('*').order('professional_name').order('stage_position'),
    supabase.from('onboarding_tests').select('id,title,description').eq('kind', 'supervisor_review'),
    supabase.from('profiles').select('id,professional_name,account_type').neq('id', user.id).order('professional_name'),
    supabase.from('onboarding_attempts').select('id,user_id,test_id,attempt_no,percent,mentor_note').eq('status', 'graded').eq('passed', false).is('mentor_note', null).gte('attempt_no', 3),
  ]);
  const names = Object.fromEntries((people || []).map((p) => [p.id, p.professional_name]));
  const attemptIds = (submitted || []).map((a) => a.id);
  const testIds = [...new Set([...(submitted || []), ...(failed || [])].map((a) => a.test_id))];
  const [{ data: answers }, { data: tests }] = await Promise.all([
    attemptIds.length ? supabase.from('onboarding_answers').select('id,attempt_id,item_id,value,points_awarded').in('attempt_id', attemptIds).is('points_awarded', null) : { data: [] },
    testIds.length ? supabase.from('onboarding_tests').select('id,title').in('id', testIds) : { data: [] },
  ]);
  const itemIds = [...new Set((answers || []).map((a) => a.item_id))];
  const { data: items } = itemIds.length ? await supabase.from('onboarding_items').select('id,prompt,points').in('id', itemIds) : { data: [] };
  const itemMap = Object.fromEntries((items || []).map((i) => [i.id, i]));
  const testMap = Object.fromEntries((tests || []).map((t) => [t.id, t.title]));

  const residents = {};
  (progress || []).filter((r) => r.user_id !== user.id).forEach((r) => { (residents[r.user_id] ||= { name: r.professional_name, stages: [] }).stages.push(r); });

  return (
    <>
      <h1>Mentor Tools</h1>

      <h2>Grading queue</h2>
      {!(submitted || []).length && <p className="muted">Nothing waiting. 🎉</p>}
      {(submitted || []).map((a) => (
        <div key={a.id} className="card">
          <p><b>{names[a.user_id] || 'Resident'}</b> · {testMap[a.test_id]} · attempt {a.attempt_no}</p>
          {(answers || []).filter((x) => x.attempt_id === a.id).map((x) => (
            <GradeAnswer key={x.id} answer={x} item={itemMap[x.item_id]} />
          ))}
        </div>
      ))}

      {!!(failed || []).length && <h2>Mentor check-ins needed</h2>}
      {(failed || []).map((a) => (
        <div key={a.id} className="card">
          <p><b>{names[a.user_id]}</b> has tried <b>{testMap[a.test_id]}</b> {a.attempt_no} times (last score {Math.round(a.percent || 0)}%). Meet with them, then add a note to unlock their next attempt.</p>
          <MentorNote attemptId={a.id} />
        </div>
      ))}

      <h2>Residents</h2>
      {!Object.keys(residents).length && <p className="muted">No Residents yet.</p>}
      {Object.entries(residents).map(([uid, r]) => (
        <div key={uid} className="card">
          <h3>{r.name}</h3>
          <table><tbody>
            {r.stages.map((s) => (
              <tr key={s.stage_id}>
                <td>{s.stage_position}. {s.stage_title}</td>
                <td>{s.tests_done}/{s.tests_total} tests{Number(s.awaiting_grading) > 0 ? ` · ${s.awaiting_grading} to grade` : ''}</td>
                <td style={{ textAlign: 'right' }}>
                  {s.complete ? <span className="pill ok">Signed off</span>
                    : Number(s.tests_done) === Number(s.tests_total) && s.unlocked ? <SignOff userId={uid} stageId={s.stage_id} />
                    : s.unlocked ? <span className="pill wait">In progress</span> : <span className="pill lock">Locked</span>}
                </td>
              </tr>
            ))}
          </tbody></table>
        </div>
      ))}

      <h2>Supervisor reviews</h2>
      {(reviews || []).map((t) => <ReviewForm key={t.id} test={t} people={people || []} />)}
    </>
  );
}
