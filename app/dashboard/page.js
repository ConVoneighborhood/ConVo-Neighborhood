import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { label, theme, isStaff, isDesk, isMaster, STATUS_TEXT, isResident, title } from '@/lib/roles';
import { STAGES } from '@/lib/career';
import GoogleDesk from '@/components/GoogleDesk';
import { ChairInvite } from '@/components/ConfigureTools';
import { deskData } from '@/lib/googleDesk';
import ReleaseFeed from '@/components/ReleaseFeed';
import { sortReleases } from '@/lib/releases';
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
  const t = theme(profile.chair ? 'admin_assistant' : profile.account_type);
  const ok = profile.status === 'approved';

  let progress = [], desk = null;
  if (isResident(profile)) {
    const { data } = await supabase.from('onboarding_progress').select('*').eq('user_id', user.id).order('stage_position');
    progress = data || [];
  }
  if (isDesk(profile)) {
    const { data } = await supabase.from('profiles').select('status,account_type,paying');
    desk = { pending: (data || []).filter((p) => p.status === 'pending').length, members: (data || []).length };
  }
  // The release feed is part of every member's home portal: Neighbors, Job Seekers, Kinfolk and Residents.
  const member = ok && !isDesk(profile) && ['neighbor', 'job_seeker', 'kinfolk', 'resident'].includes(profile.account_type);
  const releases = member ? sortReleases((await supabase.from('cvn_releases').select('*').eq('visible', true)).data) : [];
  const { data: team } = ok ? await supabase.rpc('cafe_team') : { data: false };
  const google = team ? await deskData(supabase) : null;
  // Firm events: every Resident and staff member sees the next one and how far along it is.
  let event = null;
  if (ok && (profile.account_type === 'resident' || isStaff(profile))) {
    const { data: ev } = await supabase.from('cvn_events').select('id,title,event_date,cvn_event_tasks(done_at)').in('status', ['planning', 'ready']).order('event_date', { nullsFirst: false }).order('created_at').limit(1).maybeSingle();
    if (ev) event = { ...ev, total: ev.cvn_event_tasks.length, done: ev.cvn_event_tasks.filter((x) => x.done_at).length };
  }
  let porch = null;
  if (ok && !isDesk(profile) && ['neighbor'].includes(profile.account_type)) {
    const [{ data: pr }, { data: inv }, { data: msgs }] = await Promise.all([
      supabase.from('projects').select('*').eq('client_id', user.id).order('updated_at', { ascending: false }),
      supabase.from('invoices').select('*').eq('client_id', user.id).eq('status', 'sent').order('due_date'),
      supabase.from('notifications').select('*').eq('user_id', user.id).eq('kind', 'message').order('created_at', { ascending: false }).limit(3),
    ]);
    porch = { projects: pr || [], due: inv || [], msgs: msgs || [] };
  }
  let career = null;
  if (ok) {
    const { data: c } = await supabase.from('career_profiles').select('*').eq('user_id', user.id).maybeSingle();
    if (c) {
      const [{ data: apps }, { data: sess }, { data: goals }] = await Promise.all([
        supabase.from('job_applications').select('status').eq('user_id', user.id),
        supabase.from('coaching_sessions').select('*').eq('user_id', user.id).in('status', ['requested', 'confirmed']).order('scheduled_for'),
        supabase.from('career_goals').select('done').eq('user_id', user.id),
      ]);
      career = { c, sent: (apps || []).filter((a) => a.status !== 'saved').length, interviews: (apps || []).filter((a) => ['interview', 'offer', 'hired'].includes(a.status)).length,
        next: (sess || []).find((x) => x.status === 'confirmed' && x.scheduled_for), requested: (sess || []).filter((x) => x.status === 'requested').length,
        goals: goals || [] };
    }
  }
  let alliance = null, mentor = null;
  if (ok && profile.account_type === 'kinfolk') {
    const [{ data: refs }, { data: mentees }, { data: board }, { count: sharedCount }] = await Promise.all([
      supabase.from('referrals').select('status').eq('referrer_id', user.id),
      supabase.rpc('kin_mentees'),
      supabase.rpc('kin_board'),
      supabase.from('project_members').select('project_id', { count: 'exact', head: true }).eq('user_id', user.id),
    ]);
    alliance = { refs: refs || [], mentees: (mentees || []).filter((m) => m.mentor_id === user.id), open: (board || []).filter((b) => b.open && b.kind === 'opportunity').length, shared: sharedCount || 0 };
  }
  if (ok && ['resident', 'job_seeker', 'neighbor'].includes(profile.account_type)) {
    const { data: ms } = await supabase.from('mentorships').select('mentor_id, focus').eq('mentee_id', user.id).eq('active', true);
    if ((ms || []).length) {
      const { data: names } = await supabase.rpc('kin_mentor_names');
      mentor = (ms || []).map((m) => ({ ...m, name: (names || []).find((n) => n.id === m.mentor_id)?.name || 'Your Kinfolk partner' }));
    }
  }
  if (ok && isDesk(profile)) {
    const [{ count: newRefs }, { count: noTranscript }] = await Promise.all([
      supabase.from('referrals').select('id', { count: 'exact', head: true }).eq('status', 'new'),
      supabase.from('kin_meetings').select('id', { count: 'exact', head: true }).eq('transcript_required', true).is('transcript_url', null),
    ]);
    alliance = { desk: true, newRefs: newRefs || 0, noTranscript: noTranscript || 0 };
  }
  let hq = null, seAlerts = null;
  if (ok && isResident(profile)) {
    const { data: rv } = await supabase.rpc('se_roster_view');
    hq = (rv || []).find((r) => r.user_id === user.id) || null;
  }
  if (ok && (isDesk(profile) || isStaff(profile))) {
    const { data: rv } = await supabase.rpc('se_roster_view');
    const rows = (rv || []).filter((r) => r.user_id !== user.id);
    if (isDesk(profile) || rows.length) seAlerts = { total: rows.length, alerts: rows.filter((r) => r.balance_status && r.balance_status !== 'Balanced').length, review: 0 };
  }
  let seekers = null;
  if (ok && (isDesk(profile) || isStaff(profile))) {
    const { data } = await supabase.rpc('car_pipeline');
    if (isDesk(profile) || (data || []).length) seekers = { total: (data || []).length, unassigned: (data || []).filter((r) => !r.consultant_id).length, mine: (data || []).filter((r) => r.consultant_id === user.id).length };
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
        <p className="pill">{t.look} · {title(profile)}{profile.member_id ? ` · ${profile.member_id}` : ''}</p>
        <h1>Hey {profile.professional_name}, welcome home.</h1>
        <p style={{ margin: 0, opacity: .9 }}>{t.panels}</p>
      </section>
      {ok && profile.chair_invited_at && !profile.chair && <ChairInvite />}

      {!ok && (
        <div className="card" style={{ borderColor: '#f6c27a' }}>
          <h2>{STATUS_TEXT[profile.status] || profile.status}</h2>
          <p>{WAIT[profile.status]}</p>
          {profile.account_type === 'resident' && profile.status === 'pending' && <p>While you wait, complete <b>Stage 1: Welcome to the Neighborhood</b>, starting with your Contractor Application. <a className="btn" href="/onboarding">Start Stage 1</a></p>}
        </div>
      )}

      {member && <ReleaseFeed rows={releases} />}

      {ok && (
        <div className="grid">
          {isMaster(profile) && (
            <a href="/configure" className="card project-card" style={{ borderTop: '6px solid #b3261e' }}><h3>⚙ Configure</h3><p className="muted">Master control center: every section, all platform data, message everyone, master access.</p></a>
          )}
          {event && (
            <a href={`/event-checklist?id=${event.id}&who=mine`} className="card project-card" style={{ borderTop: '6px solid #a87508' }}><h3>🍽 {event.title}</h3>
              <p className="muted">{event.event_date ? day(event.event_date) : 'Date to be set'} · {event.done} of {event.total} tasks done</p>
              <div className="bar"><span style={{ width: `${event.total ? (100 * event.done) / event.total : 0}%` }} /></div>
              <p style={{ margin: '8px 0 0' }}>See your part and check it off.</p></a>
          )}
          {desk && (
            <div className="card"><h3>Command deck</h3>
              <p className="stat">{desk.pending}</p><p className="muted">waiting for approval · {desk.members} members</p>
              <p><a className="btn" href="/admin">Open</a></p></div>
          )}
          {desk && (
            <div className="card"><h3>Client projects</h3>
              <p className="stat">{desk.projects}</p><p className="muted">active · {desk.due} invoiced and unpaid</p>
              <p className="row-actions"><a className="btn" href="/projects">Projects</a><a className="btn ghost" href="/invoices">Invoices</a></p></div>
          )}
          {hq && (
            <a href="/hq" className="card project-card" style={{ borderTop: '6px solid #2f6fd1' }}>
              <span className="pill">{hq.se_no} · {hq.hero_level}</span>
              <h3 style={{ margin: '8px 0 2px' }}>Hero HQ</h3>
              <p className="muted" style={{ margin: 0 }}>Chapter {hq.current_chapter} · {hq.badges}/8 badges · coursework {hq.coursework_pct ?? 0}%</p>
              <p style={{ margin: '8px 0 0' }}>{hq.open_tasks} open tasks{hq.overdue ? ` · ⚠ ${hq.overdue} overdue` : ''}</p>
              <p className="muted" style={{ margin: '4px 0 0' }}>{hq.balance_status ? `Last check-in: ${hq.balance_status}` : 'Do your first weekly check-in'}</p>
            </a>
          )}
          {seAlerts && (
            <div className="card"><h3>SE Training Hub</h3>
              <p className="stat">{seAlerts.alerts}</p><p className="muted">supervisor alerts · {seAlerts.total} SEs</p>
              <p><a className="btn" href={seAlerts.alerts ? '/hq/roster?show=alerts' : '/hq/roster'}>SE roster</a></p></div>
          )}
          {alliance && !alliance.desk && (
            <a href="/kinfolk" className="card project-card" style={{ borderTop: '6px solid #3f8f4a' }}>
              <h3>Alliance hall</h3>
              <p className="stat">{alliance.open}</p><p className="muted">open opportunities on the partnership board</p>
            </a>
          )}
          {alliance && !alliance.desk && (
            <div className="card"><h3>Referrals</h3>
              <p className="stat">{alliance.refs.length}</p><p className="muted">sent · {alliance.refs.filter((r) => r.status === 'won').length} became Neighbors</p>
              <p><a className="btn" href="/kinfolk#referrals">Refer a Neighbor</a></p></div>
          )}
          {alliance && !alliance.desk && (
            <div className="card"><h3>Mentees & projects</h3>
              <p className="muted">{alliance.mentees.length} mentees{alliance.mentees.some((m) => m.failed_recent > 0) ? ' · ⚠ one needs a check-in' : ''} · {alliance.shared} shared projects</p>
              <p className="row-actions"><a className="btn ghost" href="/kinfolk#mentees">Mentees</a><a className="btn ghost" href="/kinfolk#meetings">Log a meeting</a></p></div>
          )}
          {alliance && alliance.desk && (
            <div className="card"><h3>Kinfolk alliance</h3>
              <p className="stat">{alliance.newRefs}</p><p className="muted">new referrals · {alliance.noTranscript} meeting transcripts missing</p>
              <p><a className="btn" href="/kinfolk">Alliance hall</a></p></div>
          )}
          {mentor && mentor.map((m) => (
            <div key={m.mentor_id} className="card"><h3>Paired with</h3><p><b>{m.name}</b></p>{m.focus && <p className="muted">Focus: {m.focus}</p>}</div>
          ))}
          {career && (
            <a href="/career" className="card project-card" style={{ borderTop: '6px solid #3aa0d8' }}>
              <span className="pill">{STAGES[career.c.stage]}</span>
              <h3 style={{ margin: '8px 0 2px' }}>Career launchpad</h3>
              <p className="muted" style={{ margin: 0 }}>{career.c.target_role ? `Aiming for ${career.c.target_role}` : 'Set your target role'}</p>
              <p style={{ margin: '8px 0 0' }}>{career.sent} applied · {career.interviews} interviews · {career.goals.filter((g) => g.done).length}/{career.goals.length} plan steps</p>
              {career.c.next_step && <p style={{ margin: '6px 0 0' }}><b>Next:</b> {career.c.next_step}</p>}
            </a>
          )}
          {career && (
            <div className="card"><h3>Coaching</h3>
              {career.next ? <p><b>{career.next.topic}</b><br /><span className="muted">{new Date(career.next.scheduled_for).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></p>
                : <p className="muted">{career.requested ? `${career.requested} request waiting for a time.` : 'No session booked.'}</p>}
              <p><a className="btn ghost" href="/career#coaching">{career.next ? 'Details' : 'Book a session'}</a></p></div>
          )}
          {career && (
            <a href="/career#vision" className="card project-card"><h3>Vision board</h3><p className="muted">Pin the job, the goals and the life you are building toward.</p></a>
          )}
          {seekers && (
            <div className="card"><h3>Job seekers</h3>
              <p className="stat">{seekers.total}</p><p className="muted">{seekers.unassigned} without a consultant{seekers.mine ? ` · ${seekers.mine} assigned to you` : ''}</p>
              <p><a className="btn" href="/career/pipeline">Pipeline</a></p></div>
          )}
          {porch && porch.projects.slice(0, 4).map((p) => (
            <a key={p.id} href={`/projects/${p.id}`} className="card project-card">
              <span className={`pill ${pillFor(p.status)}`}>{PROJECT_STATUS[p.status]}</span>
              <h3 style={{ margin: '8px 0 2px' }}>{p.title}</h3>
              <div className="bar" style={{ margin: '12px 0 6px' }}><span style={{ width: `${p.progress}%` }} /></div>
              <p className="muted" style={{ margin: 0 }}>{p.progress}% done{p.due_date ? ` · due ${day(p.due_date)}` : ''}</p>
            </a>
          ))}
          {porch && !porch.projects.length && !career && (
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
          {isResident(profile) && (
            <div className="card">
              <h3>Onboarding</h3>
              <p className="muted">{done} of {total} tests complete</p>
              <div className="bar"><span style={{ width: `${total ? (100 * done) / total : 0}%` }} /></div>
              <p><a className="btn" href="/onboarding">Continue</a></p>
            </div>
          )}
          {isStaff(profile) && (
            <div className="card"><h3>Review tools</h3><p className="muted">Grade written answers, sign off stages and write supervisor reviews.</p><p><a className="btn" href="/reviews">Open</a></p></div>
          )}
          {!isDesk(profile) && !['resident', 'neighbor', 'job_seeker', 'kinfolk'].includes(profile.account_type) && !career && (
            <div className="card"><h3>{t.look}</h3><p className="muted">Your {t.panels.toLowerCase()} are being built next.</p></div>
          )}
          <a href="/messages" className="card project-card" style={{ borderTop: '6px solid #2f6fd1' }}><h3>💬 Messages & meetings</h3><p className="muted">Chat, video call and meet with the Neighborhood, right here.</p></a>
          <a href="/handover" className="card project-card" style={{ borderTop: '6px solid #b4471a' }}><h3>🔁 Handover</h3><p className="muted">See who has each project, pass yours on, and watch it come to life on the screens.</p></a>
          {team && <a href="/cafe" className="card project-card" style={{ borderTop: '6px solid #6b3f1d' }}><h3>☕ Study Hall Café</h3><p className="muted">Every CVN book, live voice rooms, and a room with a board for each department.</p></a>}
          <a href="/referrals/ads" className="card project-card" style={{ borderTop: '6px solid #ec6d36' }}><h3>📣 Ad Studio</h3><p className="muted">Ready-made pictures and videos with your referral code on them.</p></a>
          {isDesk(profile) && <a href="/releases" className="card project-card" style={{ borderTop: '6px solid #e8701a' }}><h3>🗓 Release calendar</h3><p className="muted">Set opening dates and choose what members can see.</p></a>}
          {desk && <a href="/checklists" className="card project-card" style={{ borderTop: '6px solid #b3261e' }}><h3>☑️ Checklists</h3><p className="muted">Handbooks for every group, the marketing analyst list and our social platforms.</p></a>}
          {team && profile.account_type !== 'kinfolk' && <a href="/pathways" className="card project-card" style={{ borderTop: '6px solid #0f5257' }}><h3>🛠 Software Internet Pathways</h3><p className="muted">How we build software, step by step, for every site. Practice safely and send your work in.</p></a>}
          {team && <a href="/claude" className="card project-card" style={{ borderTop: '6px solid #a87508' }}><h3>✨ Claude desk</h3><p className="muted">Write, plan and code with Claude beside your Google files.</p></a>}
          {team && <a href="/goals" className="card project-card" style={{ borderTop: '6px solid #1d3556' }}><h3>🎯 My goals</h3><p className="muted">Career and personal goals you update and check off.</p></a>}
          {team && <a href="/typing" className="card project-card" style={{ borderTop: '6px solid #3f8f4a' }}><h3>⌨️ Typing Room</h3><p className="muted">Practice, then turn in your typing certificate.</p></a>}
          <a href="/shop" className="card project-card" style={{ borderTop: '6px solid #e8701a' }}><h3>🛍 Services</h3><p className="muted">Everything CVN offers is open to you. Request what you need.</p></a>
          <a href="/business" className="card project-card" style={{ borderTop: '6px solid #a87508' }}><h3>🏪 Business Packaging</h3><p className="muted">Think for the future: build your own business or side hustle with CVN.</p></a>
          <div className="card"><h3>Notifications</h3><p className="muted">Approvals, messages and updates.</p><p><a className="btn ghost" href="/notifications">View</a></p></div>
        </div>
      )}
      {google && <GoogleDesk {...google} desk={isDesk(profile)} />}
    </>
  );
}
