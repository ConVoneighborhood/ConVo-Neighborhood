'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { BUCKET, loadRecording, partPath } from '@/lib/callRecorder';

const when = (d) => new Date(d).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const mins = (r) => `${Math.max(1, Math.round((new Date(r.ended_at || Date.now()) - new Date(r.started_at)) / 60000))} min`;
const size = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
const LABEL = { review: 'Waiting for your review', cafe: 'In the Study Hall Café', content: 'Approved as content', kept: 'Kept private' };

export function Watch({ rec, download }) {
  const supabase = useMemo(() => createClient(), []);
  const [src, setSrc] = useState(null);
  const [msg, setMsg] = useState('');
  const [pct, setPct] = useState(null);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);
  async function open() {
    setPct(0); setMsg('');
    try { const { blob, missing } = await loadRecording(supabase, rec, setPct); setSrc(URL.createObjectURL(blob)); if (missing) setMsg('A few seconds of this video did not save.'); }
    catch (e) { setMsg(e.message); }
    setPct(null);
  }
  // Recorded video has no length written in it; jumping to the end once makes the browser work it out.
  const fix = (e) => { const v = e.currentTarget; if (v.duration === Infinity) { v.currentTime = 1e7; v.ontimeupdate = () => { v.ontimeupdate = null; v.currentTime = 0; }; } };
  return (
    <div>
      {src ? <video src={src} controls playsInline onLoadedMetadata={fix} style={{ width: '100%', borderRadius: 12, background: '#120b05' }} />
        : <button type="button" className="btn" onClick={open} disabled={pct !== null || !rec.parts}>{pct !== null ? `Opening… ${pct}%` : '▶ Watch'}</button>}
      {src && download && <p style={{ margin: '8px 0 0' }}><a className="btn ghost sm" href={src} download={`${rec.title.replace(/[^\w -]+/g, '').trim() || 'recording'}.${rec.mime === 'video/mp4' ? 'mp4' : 'webm'}`}>⬇ Download the video</a></p>}
      {msg && <p className="muted" role="status">{msg}</p>}
    </div>
  );
}

function Review({ r }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [title, setTitle] = useState(r.title);
  const [notes, setNotes] = useState(r.notes || '');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function release(status, said) {
    setBusy(true);
    const { error } = await supabase.rpc('rec_release', { p_rec: r.id, p_status: status, p_title: title, p_notes: notes });
    setBusy(false); setMsg(error ? error.message : said); if (!error) router.refresh();
  }
  async function remove() {
    if (!window.confirm(`Delete “${r.title}” for good? It cannot be brought back.`)) return;
    setBusy(true);
    const paths = Array.from({ length: r.parts }, (_, n) => partPath(r, n));
    for (let i = 0; i < paths.length; i += 500) {
      const { error } = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + 500));
      if (error) { setBusy(false); setMsg(error.message); return; }
    }
    const { error } = await supabase.from('meeting_recordings').delete().eq('id', r.id);
    setBusy(false); if (error) setMsg(error.message); else router.refresh();
  }
  if (!r.ended_at) return <div className="card"><p style={{ margin: 0 }}><span className="rec-dot" /><b>{r.title}</b> is being recorded now. It opens here when the meeting ends.</p></div>;
  return (
    <div className="card">
      <p style={{ marginTop: 0 }}><b>{r.title}</b> <span className={`pill ${r.status === 'review' ? 'wait' : 'ok'}`}>{LABEL[r.status]}</span><br /><span className="muted">{when(r.started_at)} · {mins(r)} · {size(r.bytes)}</span></p>
      <Watch rec={r} download />
      <p className="muted">Approved: {r.approved || 'nobody'}{r.declined ? ` · Did not approve, so not in the video: ${r.declined}` : ''}</p>
      <label htmlFor={`t${r.id}`}>Video name</label>
      <input id={`t${r.id}`} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor={`n${r.id}`}>What people will learn (optional)</label>
      <textarea id={`n${r.id}`} rows={2} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
      <div className="row-actions" style={{ marginTop: 10 }}>
        <button type="button" className="btn sm" disabled={busy} onClick={() => release('cafe', 'It is in the Study Hall Café now.')}>{r.status === 'cafe' ? 'Save changes' : '☕ Put in Study Hall Café'}</button>
        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => release('content', 'Approved as content. Open the video and download it to post.')}>📣 Approve as content</button>
        <button type="button" className="btn ghost sm" disabled={busy} onClick={() => release('kept', 'Kept private for the Owner and Admin.')}>🔒 Keep private</button>
        <button type="button" className="btn red sm" disabled={busy} onClick={remove}>Delete</button>
      </div>
      {msg && <p className="muted" role="status">{msg}</p>}
    </div>
  );
}

export function RecordingDesk({ list }) {
  const [tab, setTab] = useState('review');
  const n = (k) => list.filter((r) => r.status === k).length;
  const shown = list.filter((r) => r.status === tab);
  return (
    <>
      <div className="row-actions" style={{ marginBottom: 12 }}>
        {[['review', 'To review'], ['cafe', 'Study Hall Café'], ['content', 'Content'], ['kept', 'Private']].map(([k, v]) => <button key={k} type="button" className={`btn sm ${tab === k ? '' : 'ghost'}`} aria-pressed={tab === k} onClick={() => setTab(k)}>{v} ({n(k)})</button>)}
      </div>
      {shown.map((r) => <Review key={r.id} r={r} />)}
      {!shown.length && <div className="card"><p style={{ margin: 0 }}>{tab === 'review' ? 'Nothing to review. New meetings show up here when they end.' : 'Nothing here yet.'}</p></div>}
      <p className="muted">All recordings together: {size(list.reduce((a, r) => a + Number(r.bytes), 0))}</p>
    </>
  );
}

export function TrainingVideos({ list }) {
  if (!list.length) return null;
  return (
    <section className="card" id="training">
      <h2 style={{ marginTop: 0 }}>🎬 Training videos</h2>
      <div className="grid">{list.map((r) => <div key={r.id} className="card" style={{ margin: 0 }}><b>{r.title}</b><p className="muted" style={{ margin: '4px 0 10px' }}>{r.notes || `${when(r.started_at)}`} · {mins(r)}</p><Watch rec={r} /></div>)}</div>
    </section>
  );
}
