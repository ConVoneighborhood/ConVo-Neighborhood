import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { PARTNER_TYPES, RAPPORT, POST_KINDS, REFERRAL_STATUS, refPill, rapportPill } from '@/lib/kinfolk';
import { STAGES } from '@/lib/career';
import { PartnerProfileForm, PostForm, PostActions, ReferForm, ReferralManage, MeetingForm, TranscriptLink, PartnerManage, PairMentor, EndMentorship } from '@/components/KinTools';
import Linkify from '@/components/Linkify';

export const dynamic = 'force-dynamic';
const FIRM = ['owner', 'admin', 'admin_assistant', 'part_owner', 'c_suite', 'board', 'mentor', 'supervisor'];
const d = (x) => (x ? new Date(String(x).length === 10 ? x + 'T12:00:00' : x).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const ago = (x) => { if (!x) return 'no activity yet'; const n = Math.floor((Date.now() - new Date(x)) / 864e5); return n <= 0 ? 'active today' : `last active ${n}d ago`; };

export default async function Alliance({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/kinfolk');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const kin = profile.account_type === 'kinfolk';
  const firm = FIRM.includes(profile.account_type) || !!profile.is_master;
  const desk = isDesk(profile);
  if (!kin && !firm) redirect('/dashboard');
  const sp = await searchParams;
  const mtab = sp?.meetings || 'all';

  const [{ data: board }, { data: refs }, { data: mentees }, { data: meetings }, { data: me }] = await Promise.all([
    supabase.rpc('kin_board'),
    supabase.from('referrals').select('*').order('created_at', { ascending: false }),
    supabase.rpc('kin_mentees'),
    supabase.from('kin_meetings').select('*').order('meeting_date', { ascending: false }).limit(60),
    kin ? supabase.from('kinfolk_profiles').select('*').eq('user_id', user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  let directory = [], people = [], shared = [];
  if (firm) ({ data: directory } = await supabase.rpc('kin_directory'));
  if (desk) {
    const { data } = await supabase.from('profiles').select('id,professional_name,member_id,account_type').eq('status', 'approved').order('professional_name');
    people = data || [];
  }
  if (kin) {
    const { data } = await supabase.from('project_members').select('project_id, projects(id,title,status,progress,service)').eq('user_id', user.id);
    shared = (data || []).map((x) => x.projects).filter(Boolean);
  }
  const names = Object.fromEntries([...people.map((p) => [p.id, p.professional_name]), ...(directory || []).map((p) => [p.user_id, p.name]), ...(mentees || []).map((m) => [m.mentee_id, m.name])]);
  const staff = people.filter((p) => FIRM.includes(p.account_type));
  const R = refs || [];
  const M = (meetings || []).filter((m) => mtab === 'missing' ? m.transcript_required && !m.transcript_url : true);
  const missing = (meetings || []).filter((m) => m.transcript_required && !m.transcript_url).length;
  const myMentees = (mentees || []).filter((m) => m.mentor_id === user.id);
  const partnerOpts = kin ? [{ id: user.id, name: 'Me' }] : (directory || []).map((p) => ({ id: p.user_id, name: p.name }));
  const menteeOpts = (desk ? mentees || [] : myMentees).map((m) => ({ id: m.mentee_id, name: m.name }));

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #3f8f4a, #13301a)' }}>
        <p className="pill">Alliance hall{kin && me ? ` · ${PARTNER_TYPES[me.partner_type]}` : ' · firm view'}</p>
        <h1>{kin ? `Welcome, ${profile.professional_name}` : 'Kinfolk alliance'}</h1>
        <p style={{ margin: 0, opacity: .92 }}>
          {kin
            ? `${R.length} referrals · ${R.filter((r) => r.status === 'won').length} became Neighbors · ${myMentees.length} mentees · ${shared.length} shared projects`
            : `${(directory || []).length} partners · ${R.filter((r) => r.status === 'new').length} new referrals · ${(mentees || []).length} mentorships · ${missing} transcripts missing`}
        </p>
      </section>

      <nav className="tabs">
        {[['board', 'Partnership board'], ['referrals', 'Referrals'], ...(kin ? [['shared', 'Shared projects']] : []), ['mentees', 'Mentees'], ['meetings', 'Meetings'], ...(firm ? [['partners', 'Partners']] : []), ...(kin ? [['profile', 'My partner card']] : [])].map(([k, v]) => <a key={k} href={`#${k}`}>{v}</a>)}
      </nav>

      <div className="card" id="board">
        <h2>Partnership board</h2>
        <p className="muted" style={{ marginTop: 0 }}>{firm ? 'Post opportunities and announcements for Kinfolks. Partners post offers and requests.' : 'Opportunities from the firm, plus offers and requests from fellow Kinfolks.'}</p>
        {!(board || []).length && <p className="muted">Nothing posted yet.</p>}
        {(board || []).map((p) => (
          <div key={p.id} className="file-row" style={{ opacity: p.open ? 1 : .6 }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              {p.pinned && '📌 '}<span className={`pill ${p.kind === 'opportunity' ? 'ok' : p.kind === 'request' ? 'wait' : ''}`}>{POST_KINDS[p.kind]}</span>{!p.open && <span className="pill lock" style={{ marginLeft: 4 }}>Closed</span>}
              <div style={{ marginTop: 4 }}><b>{p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer">{p.title} ↗</a> : p.title}</b></div>
              {p.body && <div style={{ whiteSpace: 'pre-wrap' }}><Linkify text={p.body} /></div>}
              <div className="muted" style={{ fontSize: '.85rem' }}>{p.author}{p.author_org ? ` · ${p.author_org}` : ''} · {d(p.created_at)}{p.interested ? ` · ${p.interested} interested` : ''}</div>
            </div>
            <PostActions post={p} me={user.id} firm={desk} />
          </div>
        ))}
        <PostForm firm={desk} />
      </div>

      <div className="card" id="referrals">
        <h2>{kin ? 'My referrals' : 'Referral pipeline'}</h2>
        {!R.length && <p className="muted">{kin ? 'Know someone who needs branding, a website, consulting or a job consultant? Refer them here and follow along.' : 'No referrals yet.'}</p>}
        {R.map((r) => (
          <div key={r.id} className="file-row">
            <div style={{ flex: 1, minWidth: 220 }}>
              <b>{r.name}</b>{r.organization ? ` · ${r.organization}` : ''} <span className={`pill ${refPill(r.status)}`}>{REFERRAL_STATUS[r.status]}</span>
              <div className="muted" style={{ fontSize: '.85rem' }}>
                {[r.need, d(r.created_at), !kin && names[r.referrer_id] && `from ${names[r.referrer_id]}`, !kin && (r.email || r.phone), r.owner_id && names[r.owner_id] && `owner: ${names[r.owner_id]}`].filter(Boolean).join(' · ')}
              </div>
              {r.note && !kin && <div style={{ fontSize: '.9rem' }}>{r.note}</div>}
              {r.staff_note && <div style={{ fontSize: '.9rem' }}><b>Firm:</b> {r.staff_note}</div>}
            </div>
            {(desk || r.owner_id === user.id) && <ReferralManage r={r} staff={staff} members={people.filter((p) => ['neighbor', 'job_seeker'].includes(p.account_type))} canAssign={desk} />}
          </div>
        ))}
        {kin && <ReferForm />}
      </div>

      {kin && (
        <div className="card" id="shared">
          <h2>Shared projects</h2>
          {!shared.length && <p className="muted">When the firm brings you onto a Neighbor project, it shows up here with its messages and files.</p>}
          <div className="grid">
            {shared.map((p) => (
              <a key={p.id} href={`/projects/${p.id}`} className="card project-card" style={{ margin: 0 }}>
                <b>{p.title}</b><div className="muted">{p.service}</div>
                <div className="bar" style={{ margin: '10px 0 4px' }}><span style={{ width: `${p.progress}%` }} /></div>
                <span className="muted">{p.progress}%</span>
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="card" id="mentees">
        <h2>{desk ? 'Mentorships' : 'My mentees'}</h2>
        {!(desk ? mentees || [] : myMentees).length && <p className="muted">{desk ? 'No mentors paired yet.' : 'When the firm pairs you with an SE or job seeker, you will follow their progress here and get alerts when they pass or miss a test.'}</p>}
        <div className="members">
          {(desk ? mentees || [] : myMentees).map((m) => (
            <div key={m.mentorship_id} className="card" style={{ margin: 0, borderTop: `6px solid ${m.failed_recent > 0 ? 'var(--bad)' : '#3f8f4a'}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div><b><a href={m.account_type === 'resident' ? `/hq/${m.mentee_id}` : `/career/${m.mentee_id}`}>{m.name}</a></b><div className="muted">{m.member_id} · {m.account_type === 'resident' ? 'SE / Resident' : 'Job seeker'}</div></div>
                {desk && <EndMentorship mentor={m.mentor_id} mentee={m.mentee_id} name={m.name} />}
              </div>
              {desk && <p className="muted" style={{ margin: '4px 0 0' }}>Mentor: {m.mentor}</p>}
              {m.focus && <p style={{ margin: '6px 0 0' }}>Focus: {m.focus}</p>}
              {m.account_type === 'resident' && <>
                <div className="bar" style={{ margin: '10px 0 4px' }}><span style={{ width: `${m.tests_total ? (100 * m.tests_done) / m.tests_total : 0}%` }} /></div>
                <p className="muted" style={{ margin: 0 }}>{m.tests_done}/{m.tests_total} onboarding tests</p>
              </>}
              {m.career_stage && <p className="muted" style={{ margin: '4px 0 0' }}>Career: {STAGES[m.career_stage]} · {m.applications} applied</p>}
              {m.failed_recent > 0 && <p style={{ color: 'var(--bad)', fontWeight: 700, margin: '6px 0 0' }}>⚠ {m.failed_recent} test{m.failed_recent > 1 ? 's' : ''} not passed in the last 2 weeks: check in</p>}
              <p className="muted" style={{ margin: '4px 0 0', fontSize: '.85rem' }}>{ago(m.last_activity)} · since {d(m.started_on)}</p>
            </div>
          ))}
        </div>
        {desk && (
          <div style={{ marginTop: 14 }}>
            <h3>Pair a mentor</h3>
            <PairMentor mentors={people.filter((p) => ['kinfolk', 'mentor', 'supervisor', 'c_suite', 'owner', 'part_owner', 'admin'].includes(p.account_type))}
              mentees={people.filter((p) => ['resident', 'job_seeker'].includes(p.account_type))} />
          </div>
        )}
      </div>

      <div className="card" id="meetings">
        <h2>Meetings & rapport</h2>
        <nav className="tabs">
          <a href="/kinfolk?meetings=all#meetings" className={mtab === 'all' ? 'on' : ''}>All</a>
          <a href="/kinfolk?meetings=missing#meetings" className={mtab === 'missing' ? 'on' : ''}>Transcript missing ({missing})</a>
        </nav>
        {!M.length && <p className="muted">No meetings logged{mtab === 'missing' ? ' with a missing transcript' : ''}.</p>}
        {M.map((m) => (
          <div key={m.id} className="file-row">
            <div style={{ flex: 1, minWidth: 220 }}>
              <b>{m.topic}</b> <span className="pill">{m.meeting_type}</span>{m.rapport_rating ? <span className="muted"> · {'★'.repeat(m.rapport_rating)}</span> : null}
              <div className="muted" style={{ fontSize: '.85rem' }}>
                {[m.meeting_no, d(m.meeting_date), m.partner_id && names[m.partner_id], m.mentee_id && names[m.mentee_id] && `mentee ${names[m.mentee_id]}`, m.contact_name, m.attendees, m.logged_by !== user.id && names[m.logged_by] && `logged by ${names[m.logged_by]}`].filter(Boolean).join(' · ')}
              </div>
              {m.outcome && <div style={{ fontSize: '.9rem' }}>{m.outcome}</div>}
              {m.follow_up && <div style={{ fontSize: '.9rem' }}><b>Follow-up:</b> {m.follow_up}{m.follow_up_owner ? ` (${m.follow_up_owner})` : ''}{m.follow_up_due ? ` by ${d(m.follow_up_due)}` : ''}</div>}
              {m.transcript_url ? <a href={m.transcript_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '.9rem' }}>📄 Transcript</a>
                : m.transcript_required ? <div style={{ color: 'var(--bad)', fontSize: '.85rem', fontWeight: 700 }}>Transcript missing</div> : null}
            </div>
            {!m.transcript_url && m.transcript_required && (m.logged_by === user.id || desk) && <TranscriptLink id={m.id} />}
          </div>
        ))}
        <MeetingForm partners={partnerOpts} mentees={menteeOpts} me={user.id} />
      </div>

      {firm && (
        <div className="card" id="partners">
          <h2>Partners</h2>
          {!(directory || []).length && <p className="muted">No approved Kinfolks yet.</p>}
          <div className="members">
            {(directory || []).map((p) => (
              <div key={p.user_id} className="card" style={{ margin: 0, borderTop: '6px solid #3f8f4a' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div><b>{p.name}</b><div className="muted">{p.member_id} · {PARTNER_TYPES[p.partner_type]}{p.organization ? ` · ${p.organization}` : ''}</div></div>
                  <span className={`pill ${rapportPill(p.rapport_stage)}`} style={{ alignSelf: 'flex-start' }}>{RAPPORT[p.rapport_stage]}</span>
                </div>
                {p.offer && <p style={{ margin: '6px 0 0', fontSize: '.9rem' }}>{p.offer}</p>}
                <p className="muted" style={{ margin: '6px 0 0', fontSize: '.85rem' }}>
                  {p.meetings} meetings{p.last_meeting ? ` · last ${d(p.last_meeting)}` : ''}{p.avg_rating ? ` · ${p.avg_rating}★` : ''} · {p.referrals} referrals ({p.referrals_won} won) · {p.mentees} mentees
                </p>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: '.85rem' }}>
                  Owner: {p.relationship_owner || '—'}{p.next_touchpoint ? ` · next touchpoint ${d(p.next_touchpoint)}` : ''}
                  {p.website && <> · <a href={p.website} target="_blank" rel="noopener noreferrer">website</a></>}
                </p>
                {desk && <PartnerManage p={p} staff={staff} />}
              </div>
            ))}
          </div>
        </div>
      )}

      {kin && (
        <div className="card"><h2>🏪 Business Packaging</h2><p className="muted" style={{ marginTop: 0 }}>Partners can build their own business or side hustle with CVN too, only if you choose.</p><a className="btn ghost" href="/business">Open Business Packaging</a></div>
      )}

      {kin && me && (
        <div className="card" id="profile">
          <h2>My partner card</h2>
          <p className="muted" style={{ marginTop: 0 }}>Shown to the firm and next to your posts on the partnership board.</p>
          <PartnerProfileForm k={me} />
        </div>
      )}
    </>
  );
}
