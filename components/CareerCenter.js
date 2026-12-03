import { isDesk } from '@/lib/roles';
import { STAGES, STAGE_STEPS, APP_STATUS, SESSION_STATUS, appPill } from '@/lib/career';
import { BusinessOptIn, BusinessDetails, BPCheck } from '@/components/CareerTools';
import { ProfileForm, StaffPanel, Goals, VisionBoard, BookSession, SessionActions, AddApplication, AppStatus } from '@/components/CareerTools';
import Linkify from '@/components/Linkify';

const d = (x) => (x ? new Date(String(x).length === 10 ? x + 'T12:00:00' : x).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
const dt = (x) => (x ? new Date(x).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) : '');

export default async function CareerCenter({ supabase, userId, viewer, profile }) {
  const [{ data: c }, { data: goals }, { data: vision }, { data: sessions }, { data: apps }, { data: people }] = await Promise.all([
    supabase.from('career_profiles').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('career_goals').select('*').eq('user_id', userId).order('position').order('created_at'),
    supabase.from('vision_items').select('*').eq('user_id', userId),
    supabase.from('coaching_sessions').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('job_applications').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
    supabase.rpc('car_people', { p_user: userId }),
  ]);
  const [{ data: bpSteps }, { data: bpProg }] = await Promise.all([
    supabase.from('bp_steps').select('*').eq('active', true).order('position'),
    supabase.from('bp_progress').select('*').eq('user_id', userId),
  ]);
  const bpDone = new Set((bpProg || []).map((x) => x.step_id));
  const bpCount = (bpSteps || []).filter((x) => bpDone.has(x.id)).length;
  if (!c) return null;
  const who = Object.fromEntries((people || []).map((p) => [p.id, p]));
  const me = viewer.id === userId;
  const desk = isDesk(viewer);
  const manage = desk || c.consultant_id === viewer.id;
  let consultants = [];
  if (desk) {
    const { data } = await supabase.from('profiles').select('id,professional_name,account_type').eq('status', 'approved').not('account_type', 'in', '(neighbor,job_seeker)').order('professional_name');
    consultants = data || [];
  } else if (c.consultant_id && who[c.consultant_id]) consultants = [{ id: c.consultant_id, professional_name: who[c.consultant_id].name }];
  const member = who[userId];
  const stepAt = STAGE_STEPS.indexOf(c.stage);
  const A = apps || [];
  const count = (st) => A.filter((a) => st.includes(a.status)).length;
  const upcoming = (sessions || []).filter((s) => s.status === 'confirmed' && s.scheduled_for);

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #3aa0d8, #14324a)' }}>
        <p className="pill">Career launchpad{member?.member_id ? ` · ${member.member_id}` : ''}</p>
        <h1>{me ? 'Your launchpad' : `${member?.name || 'Member'}'s launchpad`}</h1>
        <p style={{ margin: 0, opacity: .92 }}>
          {c.target_role ? <>Aiming for <b>{c.target_role}</b> · </> : null}
          Consultant: {c.consultant_id ? (c.consultant_id === viewer.id ? 'you' : who[c.consultant_id]?.name || 'assigned') : 'being assigned'}
        </p>
        {c.next_step && <p style={{ margin: '10px 0 0' }}><span className="pill">Next step</span> {c.next_step}</p>}
      </section>

      <div className="card">
        <ol className="steps sky">
          {STAGE_STEPS.map((s, i) => <li key={s} className={i < stepAt ? 'done' : i === stepAt ? 'now' : ''}>{STAGES[s]}</li>)}
        </ol>
        {c.stage === 'paused' && <p className="muted">Your plan is paused for now.</p>}
        <div className="grid" style={{ marginTop: 14 }}>
          <div><p className="stat">{count(['applied', 'interview', 'offer', 'hired', 'rejected'])}</p><p className="muted">applications sent</p></div>
          <div><p className="stat">{count(['interview', 'offer', 'hired'])}</p><p className="muted">interviews</p></div>
          <div><p className="stat">{(goals || []).filter((g) => g.done).length}/{(goals || []).length}</p><p className="muted">plan steps done</p></div>
          <div><p className="stat">{upcoming.length}</p><p className="muted">coaching sessions booked</p></div>
        </div>
        {!c.intake_complete && (me ? <p>👋 Start with the <b>Job Seeker Consultation Intake</b> with your consultant. It shapes your whole plan.</p> : <p className="muted">Consultation intake not complete yet.</p>)}
      </div>

      {manage && <StaffPanel c={c} consultants={consultants} canAssign={desk} />}

      <div className="split">
        <div>
          <div className="card" id="vision">
            <h2>Vision board</h2>
            <VisionBoard userId={userId} items={vision || []} />
          </div>

          <div className="card" id="applications">
            <h2>Applications</h2>
            {!A.length && <p className="muted">Track every job here: saved, applied, interviews and offers.</p>}
            {A.map((a) => (
              <div key={a.id} className="file-row">
                <div style={{ flex: 1, minWidth: 200 }}>
                  <b>{a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer">{a.role} ↗</a> : a.role}</b> · {a.company}
                  {' '}<span className={`pill ${appPill(a.status)}`}>{APP_STATUS[a.status]}</span>
                  <div className="muted" style={{ fontSize: '.85rem' }}>
                    {[a.location, a.applied_on && `applied ${d(a.applied_on)}`, a.next_action && `next: ${a.next_action}${a.next_action_date ? ` by ${d(a.next_action_date)}` : ''}`,
                      a.added_by && a.added_by !== userId && who[a.added_by] ? `added by ${who[a.added_by].name}` : null].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <AppStatus app={a} />
              </div>
            ))}
            <AddApplication userId={userId} />
          </div>
        </div>

        <div>
          <div className="card" id="plan">
            <h2>Career plan</h2>
            <Goals userId={userId} goals={goals || []} />
          </div>

          <div className="card" id="coaching">
            <h2>Coaching sessions</h2>
            {!(sessions || []).length && <p className="muted">No sessions yet.</p>}
            {(sessions || []).map((s) => (
              <div key={s.id} className="file-row">
                <div style={{ flex: 1 }}>
                  <b>{s.topic}</b> <span className={`pill ${s.status === 'confirmed' ? 'ok' : s.status === 'requested' ? 'wait' : s.status === 'cancelled' ? 'bad' : ''}`}>{SESSION_STATUS[s.status]}</span>
                  <div className="muted" style={{ fontSize: '.85rem' }}>
                    {s.scheduled_for ? dt(s.scheduled_for) : s.preferred_times ? `Free: ${s.preferred_times}` : 'Waiting for a time'}
                    {s.consultant_id && who[s.consultant_id] ? ` · with ${s.consultant_id === viewer.id ? 'you' : who[s.consultant_id].name}` : ''}
                  </div>
                  {s.meet_link && s.status === 'confirmed' && <p style={{ margin: '6px 0 0' }}><a className="btn gold sm" href={s.meet_link} target="_blank" rel="noopener noreferrer">Join meeting</a></p>}
                  {s.notes && <p style={{ whiteSpace: 'pre-wrap', margin: '6px 0 0' }}><Linkify text={s.notes} /></p>}
                </div>
                <SessionActions s={s} manage={manage} />
              </div>
            ))}
            <div style={{ marginTop: 10 }}><BookSession userId={userId} /></div>
          </div>

          <div className="card" id="business" style={{ borderTop: '6px solid #a87508' }}>
            <h2>🏪 Business Packaging</h2>
            {!c.bp_opt_in ? (
              me ? <>
                <p style={{ marginTop: 0 }}>Want to grow your own business or side hustle? When you are ready, you can choose to invest some of your earnings with CVN to package your business, step by step. This is <b>only by your choice</b>.</p>
                <BusinessOptIn c={c} />
              </> : <p className="muted" style={{ marginTop: 0 }}>Not started. Only the member can choose to start Business Packaging.</p>
            ) : (
              <>
                <p style={{ marginTop: 0 }}><b>{c.bp_business_name || 'Their business'}</b> · {c.bp_kind === 'business' ? 'Full business' : 'Side hustle'}{c.bp_opted_at ? <span className="muted"> · started {d(c.bp_opted_at)}</span> : null}</p>
                {c.bp_idea && <p className="muted" style={{ marginTop: 0 }}>{c.bp_idea}</p>}
                <div className="bar" style={{ margin: '8px 0 4px' }}><span style={{ width: `${(bpSteps || []).length ? (100 * bpCount) / bpSteps.length : 0}%` }} /></div>
                <p className="muted" style={{ marginTop: 0 }}>{bpCount} of {(bpSteps || []).length} steps done{!manage ? ' · your consultant checks these off as each one is delivered' : ''}</p>
                {(bpSteps || []).map((st) => (
                  <div key={st.id} className="file-row" style={{ alignItems: 'center' }}>
                    <BPCheck userId={userId} step={st} done={bpDone.has(st.id)} manage={manage} />
                  </div>
                ))}
                {(me || manage) && <BusinessDetails c={c} isSelf={me} />}
              </>
            )}
            {!c.bp_opt_in && c.bp_opted_at && bpCount > 0 && <p className="muted">Paused · {bpCount} steps were done before.</p>}
          </div>

          <div className="card" id="profile">
            <h2>Profile & resume</h2>
            {c.resume_url && <p><a className="btn ghost sm" href={c.resume_url} target="_blank" rel="noopener noreferrer">📄 Open resume</a></p>}
            <ProfileForm c={c} />
          </div>
        </div>
      </div>
    </>
  );
}
