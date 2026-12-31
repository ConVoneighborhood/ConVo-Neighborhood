'use client';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { correctTranscript, summarize } from '@/lib/meetingNotes';

const SITE = 'https://convoneighborhood.com';

// Meeting notes: the corrected transcript, a summary and action items.
// The host generates them from the raw transcript, edits, saves and sends them to everyone in the meeting.
export default function MeetingSummary({ meeting, lines, saved, isHost }) {
  const supabase = useMemo(() => createClient(), []);
  const [f, setF] = useState({ corrected: saved?.corrected || '', summary: saved?.summary || '', action_items: saved?.action_items || '' });
  const [sentAt, setSentAt] = useState(saved?.sent_at || null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState('summary');
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  function generate() {
    const s = summarize(lines, meeting);
    setF({ corrected: correctTranscript(lines), summary: s.summary, action_items: s.actions });
    setMsg('Drafted from the transcript. Read it over, fix anything, then press Save.');
  }
  // Nothing saved yet: the host opens the page to a ready draft made from the transcript.
  useEffect(() => { if (!saved && isHost && lines?.length) generate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function save() {
    setBusy(true); setMsg('');
    const { error } = await supabase.from('meeting_summary').upsert({ meeting_id: meeting.id, ...f, updated_at: new Date().toISOString() });
    setBusy(false);
    setMsg(error ? error.message : 'Saved. Everyone who was in the meeting can read it here.');
  }
  async function send() {
    setBusy(true); setMsg('');
    const { error: e1 } = await supabase.from('meeting_summary').upsert({ meeting_id: meeting.id, ...f, updated_at: new Date().toISOString() });
    const { data, error } = e1 ? { error: e1 } : await supabase.rpc('meet_send_summary', { p_meeting: meeting.id });
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    setSentAt(new Date().toISOString());
    const emails = [...new Set((data || []).map((p) => p.email).filter(Boolean))];
    const body = `${f.summary}\n\nAction items:\n${f.action_items || '(none)'}\n\nFull notes and transcript: ${SITE}/meetings/${meeting.id}\n\nConVo Neighborhood`;
    // Our own mail service is not built yet, so this opens the host's email app with everything filled in.
    const href = `mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent(`Meeting summary: ${meeting.title}`)}&body=${encodeURIComponent(body.slice(0, 1800))}`;
    setMsg(`Everyone in the meeting got a portal notification. Your email app is opening with the summary for ${emails.length} ${emails.length === 1 ? 'person' : 'people'}.`);
    window.location.href = href;
  }
  function copy() {
    navigator.clipboard?.writeText(`${f.summary}\n\nAction items:\n${f.action_items}`).then(() => setMsg('Copied.'));
  }

  const has = f.summary || f.corrected || f.action_items;
  if (!isHost && !has) return null;
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>✨ Meeting notes</h2>
        {sentAt && <span className="pill">Sent {new Date(sentAt).toLocaleString()}</span>}
      </div>
      <p className="row-actions" role="tablist">
        {[['summary', 'Summary'], ['actions', 'Action items'], ['corrected', 'Corrected transcript']].map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`btn sm ${tab === k ? '' : 'ghost'}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </p>
      {isHost ? (
        <>
          {tab === 'summary' && <textarea rows={12} value={f.summary} onChange={set('summary')} placeholder="Press ✨ Correct & summarize to draft this from the transcript, or write it yourself." style={{ width: '100%' }} />}
          {tab === 'actions' && <textarea rows={10} value={f.action_items} onChange={set('action_items')} placeholder="☐ Name: what they will do, and by when" style={{ width: '100%' }} />}
          {tab === 'corrected' && <textarea rows={16} value={f.corrected} onChange={set('corrected')} placeholder="The cleaned-up transcript appears here." style={{ width: '100%' }} />}
          <p className="row-actions">
            <button type="button" className="btn ghost" onClick={generate} disabled={!lines?.length || busy}>✨ Correct &amp; summarize</button>
            <button type="button" className="btn ghost" onClick={save} disabled={busy}>Save</button>
            <button type="button" className="btn" onClick={send} disabled={busy || !f.summary}>📧 Send to everyone</button>
            <button type="button" className="btn ghost sm" onClick={copy} disabled={!f.summary}>Copy</button>
          </p>
          <p className="muted" style={{ fontSize: '.85rem' }}>The corrector removes filler words (um, uh), repeated words and fixes our company names, capital letters and punctuation. Send notifies everyone in the portal and opens your email app with the summary.</p>
        </>
      ) : (
        <div className="transcript" style={{ whiteSpace: 'pre-wrap' }}>
          {tab === 'summary' && (f.summary || 'No summary yet.')}
          {tab === 'actions' && (f.action_items || 'No action items.')}
          {tab === 'corrected' && (f.corrected || 'Not corrected yet.')}
        </div>
      )}
      {msg && <p role="status" className="muted">{msg}</p>}
    </div>
  );
}
