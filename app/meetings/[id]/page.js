import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { ShareLink } from '@/components/MeetingTools';
import { TranscriptDownload } from '@/components/Transcript';
import MeetingSummary from '@/components/MeetingSummary';
import { isMaster } from '@/lib/roles';

export const dynamic = 'force-dynamic';
const when = (d) => new Date(d).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const time = (d) => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export default async function MeetingDetail({ params }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/meetings/${id}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  await supabase.rpc('meet_tidy');
  const [{ data: m }, { data: part }, { data: lines }, { data: saved }] = await Promise.all([
    supabase.from('meetings').select('*').eq('id', id).maybeSingle(),
    supabase.rpc('meet_is_part', { p_meeting: id }),
    supabase.from('meeting_transcript').select('id, speaker, body, said_at').eq('meeting_id', id).order('said_at').limit(5000),
    supabase.from('meeting_summary').select('*').eq('meeting_id', id).maybeSingle(),
  ]);
  const isHost = m && (m.host_id === user.id || isMaster(profile));
  if (!m) notFound();
  const L = lines || [];
  const speakers = [...new Set(L.map((l) => l.speaker))];
  const mins = m.started_at && m.ended_at ? Math.max(1, Math.round((new Date(m.ended_at) - new Date(m.started_at)) / 60000)) : null;
  // Group back-to-back lines from the same speaker into one paragraph.
  const blocks = [];
  L.forEach((l) => {
    const last = blocks[blocks.length - 1];
    if (last && last.speaker === l.speaker && new Date(l.said_at) - new Date(last.end) < 90e3) { last.text.push(l.body); last.end = l.said_at; }
    else blocks.push({ speaker: l.speaker, at: l.said_at, end: l.said_at, text: [l.body] });
  });
  return (
    <>
      <p><a href="/meetings">← Meetings</a></p>
      <div className="card">
        <h1 style={{ marginTop: 0 }}>{m.webinar ? '🎤' : m.kind === 'call' ? '📹' : '🗓'} {m.title}{m.webinar ? ' · Webinar' : ''}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {m.status === 'live' ? <span className="pill bad">● Live now</span> : m.status === 'ended' ? <span className="pill">Ended{mins ? ` · lasted ${mins} min` : ''}</span> : m.status === 'cancelled' ? <span className="pill lock">Cancelled</span> : <span className="pill">Booked</span>}
          {' '}{m.scheduled_for ? when(m.scheduled_for) : ''}
        </p>
        {m.agenda && <p style={{ whiteSpace: 'pre-wrap' }}><b>Agenda:</b> {m.agenda}</p>}
        {m.notes && <p style={{ whiteSpace: 'pre-wrap' }}><b>Notes:</b> {m.notes}</p>}
        <p className="row-actions" style={{ marginBottom: 0 }}>
          {['live', 'scheduled'].includes(m.status) && <a className={`btn ${m.status === 'live' ? 'red' : ''}`} href={`/meet/${m.id}`}>{m.status === 'live' ? 'Join now' : 'Open room'}</a>}
          {['live', 'scheduled'].includes(m.status) && <ShareLink id={m.id} title={m.title} />}
          {m.transcript_url && <a className="btn ghost" href={m.transcript_url} target="_blank" rel="noopener noreferrer">📄 Recording</a>}
        </p>
      </div>

      {part && <MeetingSummary meeting={{ id: m.id, title: m.title }} lines={L} saved={saved} isHost={isHost} />}

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>📝 Transcript</h2>
          {part && L.length > 0 && <TranscriptDownload title={m.title} date={m.started_at || m.scheduled_for} lines={L} />}
        </div>
        {!part ? (
          <p>Only people who were part of this meeting can read its transcript.</p>
        ) : !L.length ? (
          <p className="muted">{m.status === 'ended' ? 'Nothing was written down in this meeting.' : 'Nothing yet. The transcriber starts by itself when people join, and what they say is written here.'}</p>
        ) : (
          <>
            <p className="muted" style={{ marginTop: 6 }}>{L.length} lines · speakers: {speakers.join(', ')}</p>
            <div className="transcript">
              {blocks.map((b, i) => (
                <p key={i}><span className="t-time">{time(b.at)}</span> <b>{b.speaker}:</b> {b.text.join(' ')}</p>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
