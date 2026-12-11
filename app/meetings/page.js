import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { ScheduleMeeting, InstantMeeting, ShareLink, Rsvp, HostTools } from '@/components/MeetingTools';
import { SITE_URL } from '@/lib/site';

export const dynamic = 'force-dynamic';
const when = (d) => new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const gcal = (m, base) => {
  const s = new Date(m.scheduled_for), e = new Date(s.getTime() + m.duration_minutes * 60000);
  const f = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(m.title)}&dates=${f(s)}/${f(e)}&details=${encodeURIComponent(`${m.agenda ? m.agenda + '\n\n' : ''}Join on the CVN portal: ${base}/meet/${m.id}`)}`;
};

export default async function Meetings({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/meetings');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const sp = await searchParams;
  const tab = sp?.show || 'upcoming';
  await supabase.rpc('meet_tidy'); // rooms left empty stop showing "Live"
  const [{ data: list }, { data: contacts }, { data: firm }] = await Promise.all([
    supabase.rpc('meet_list'), supabase.rpc('chat_contacts'), supabase.from('cvn_settings').select('value').eq('key', 'firm').maybeSingle(),
  ]);
  const base = SITE_URL;
  const L = list || [];
  const soon = (m) => m.status === 'live' || (m.status === 'scheduled' && new Date(m.scheduled_for).getTime() > Date.now() - 2 * 3600e3);
  const shown = tab === 'upcoming' ? L.filter(soon).sort((a, b) => (a.status === 'live' ? -1 : 0) - (b.status === 'live' ? -1 : 0) || new Date(a.scheduled_for) - new Date(b.scheduled_for)) : L.filter((m) => !soon(m));
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #2f6fd1, #2a1a0c)' }}>
        <p className="pill">In-house video</p>
        <h1>🗓 Meetings</h1>
        <p style={{ margin: 0, opacity: .92 }}>Start a meeting now or book one for later, then share the link. Members with the link can join, and the 📝 transcriber writes down what was said so anyone who missed it can catch up.</p>
      </section>
      <div className="row-actions" style={{ marginBottom: 16, alignItems: 'flex-start' }}><InstantMeeting /><ScheduleMeeting contacts={contacts || []} /></div>
      <nav className="tabs"><a href="/meetings" className={tab === 'upcoming' ? 'on' : ''}>Live & upcoming</a><a href="/meetings?show=past" className={tab === 'past' ? 'on' : ''}>Past meetings & transcripts</a></nav>
      {!shown.length && <div className="card"><p>{tab === 'upcoming' ? 'No meetings coming up.' : 'Nothing here yet.'}</p></div>}
      {shown.map((m) => (
        <div key={m.id} className="card" style={{ borderLeft: `6px solid ${m.status === 'live' ? 'var(--bad)' : '#2f6fd1'}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <b><a href={`/meetings/${m.id}`} style={{ color: 'inherit' }}>{m.kind === 'call' ? '📹 ' : '🗓 '}{m.title}</a></b> {m.status === 'live' ? <span className="pill bad">● Live now</span> : m.status === 'cancelled' ? <span className="pill lock">Cancelled</span> : m.status === 'ended' ? <span className="pill">Ended</span> : null}
              <div className="muted" style={{ fontSize: '.9rem' }}>{m.scheduled_for ? when(m.scheduled_for) : ''} · {m.status === 'ended' && m.started_at && m.ended_at ? `lasted ${Math.max(1, Math.round((new Date(m.ended_at) - new Date(m.started_at)) / 60000))} min` : `${m.duration_minutes} min`} · host {m.host_id === user.id ? 'you' : m.host}</div>
              {m.invitees && <div className="muted" style={{ fontSize: '.85rem' }}>With: {m.invitees}</div>}
              {m.agenda && <p style={{ margin: '6px 0 0', whiteSpace: 'pre-wrap' }}>{m.agenda}</p>}
              {m.notes && <p style={{ margin: '6px 0 0' }}><b>Notes:</b> {m.notes}</p>}
              {m.transcript_lines > 0 && <p style={{ margin: '4px 0 0' }}><a href={`/meetings/${m.id}`}>📝 Read the transcript ({m.transcript_lines} lines)</a></p>}
              {m.transcript_url && <p style={{ margin: '4px 0 0' }}><a href={m.transcript_url} target="_blank" rel="noopener noreferrer">📄 Recording / outside transcript</a></p>}
            </div>
            <div className="row-actions" style={{ alignSelf: 'flex-start' }}>
              {['live', 'scheduled'].includes(m.status) && <a className={`btn ${m.status === 'live' ? 'red' : ''}`} href={`/meet/${m.id}`}>{m.status === 'live' ? 'Join now' : 'Open room'}</a>}
              {['live', 'scheduled'].includes(m.status) && <ShareLink id={m.id} title={m.title} small />}
              {m.status === 'scheduled' && m.scheduled_for && <a className="btn ghost sm" href={gcal(m, base)} target="_blank" rel="noopener noreferrer">+ Google Calendar</a>}
            </div>
          </div>
          {m.status === 'scheduled' && m.my_response && m.host_id !== user.id && <div style={{ marginTop: 8 }}><Rsvp id={m.id} me={user.id} current={m.my_response} /></div>}
          {m.host_id === user.id && <HostTools m={m} />}
        </div>
      ))}
    </>
  );
}
