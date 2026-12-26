'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { label } from '@/lib/roles';

function useAct() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function act(fn, ok) {
    setBusy(true); setMsg('');
    const res = await fn(supabase);
    setBusy(false);
    if (res?.error) { setMsg(res.error.message); return null; }
    setMsg(ok || ''); router.refresh(); return res;
  }
  return { act, busy, msg };
}
const Note = ({ msg }) => (msg ? <p className="muted" role="status" style={{ margin: '6px 0 0' }}>{msg}</p> : null);

// Copy or share a meeting's join link (members who have the link can join).
export function ShareLink({ id, title, small }) {
  const [done, setDone] = useState('');
  async function share() {
    const url = `${window.location.origin}/meet/${id}`;
    const text = `Join "${title || 'our meeting'}" on ConVo Neighborhood`;
    try {
      if (navigator.share && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) { await navigator.share({ title: text, text, url }); return; }
      await navigator.clipboard.writeText(url);
      setDone('Link copied'); setTimeout(() => setDone(''), 2500);
    } catch { window.prompt('Copy this meeting link:', url); }
  }
  return <button type="button" className={`btn ghost ${small ? 'sm' : ''}`} onClick={share}>{done ? `✓ ${done}` : '🔗 Share link'}</button>;
}

const pad = (n) => String(n).padStart(2, '0');
const localInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
function nextHalfHour(addDays = 0, hour = null) {
  const d = new Date(); d.setSeconds(0, 0);
  if (hour != null) { d.setDate(d.getDate() + addDays); d.setHours(hour, 0); return d; }
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60); d.setDate(d.getDate() + addDays); return d;
}

// Start a meeting right now and get a link to share.
export function InstantMeeting() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <span>
      <button className="btn red" disabled={busy} onClick={async () => {
        setBusy(true); setErr('');
        const { data, error } = await supabase.rpc('meet_instant', { p_title: '', p_invitees: [] });
        if (error) { setBusy(false); setErr(error.message); return; }
        router.push(`/meet/${data}`);
      }}>{busy ? 'Starting…' : '▶ Start a meeting now'}</button>
      {err && <span role="alert" style={{ color: 'var(--bad)', marginLeft: 8 }}>{err}</span>}
    </span>
  );
}

export function ScheduleMeeting({ contacts }) {
  const { act, busy, msg } = useAct();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', agenda: '', when: '', minutes: 30 });
  const [made, setMade] = useState(null);
  const [pick, setPick] = useState([]);
  const [q, setQ] = useState('');
  const [warn, setWarn] = useState('');
  if (made && !open) return (
    <div className="card" style={{ borderLeft: '6px solid var(--good, #2bb3a3)' }}>
      <b>✓ “{made.title}” is booked.</b> {made.invited ? 'Invites were sent. ' : ''}Share the link with anyone else who should join.
      <p className="row-actions" style={{ marginBottom: 0 }}><ShareLink id={made.id} title={made.title} /><a className="btn ghost" href={`/meetings/${made.id}`}>Open</a><button className="btn ghost" onClick={() => { setMade(null); setOpen(true); }}>Book another</button></p>
    </div>
  );
  if (!open) return <button className="btn" onClick={() => { setF((x) => ({ ...x, when: x.when || localInput(nextHalfHour()) })); setOpen(true); }}>🗓 Book a meeting</button>;
  const quick = [['Next half hour', nextHalfHour()], ['Tomorrow 9:00', nextHalfHour(1, 9)], ['Tomorrow 14:00', nextHalfHour(1, 14)], ['In 2 days 10:00', nextHalfHour(2, 10)]];
  const list = contacts.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || label(c.account_type).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="card">
      <h3>Book a video meeting</h3>
      <label>Title *</label><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Weekly team meeting" />
      <div className="fields">
        <div><label>Date & time *</label><input type="datetime-local" value={f.when} onChange={(e) => setF({ ...f, when: e.target.value })} />
          <div className="row-actions" style={{ marginTop: 4 }}>{quick.map(([t, d]) => <button key={t} type="button" className={`btn sm ${f.when === localInput(d) ? '' : 'ghost'}`} onClick={() => setF({ ...f, when: localInput(d) })}>{t}</button>)}</div>
          <div className="muted" style={{ fontSize: '.8rem' }}>Your time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</div></div>
        <div><label>Length</label><select value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })}>{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</select></div>
      </div>
      <label>Agenda</label><textarea rows={2} value={f.agenda} onChange={(e) => setF({ ...f, agenda: e.target.value })} />
      <label>What kind of meeting?</label>
      <div className="row-actions" role="group" aria-label="Kind of meeting">{[['Team meeting', false], ['Client meeting', false], ['Seminar', true], ['Conference', true]].map(([n, w]) => (
        <button key={n} type="button" className={`btn sm ${f.type === n ? '' : 'ghost'}`} aria-pressed={f.type === n} onClick={() => setF((x) => ({ ...x, type: n, webinar: w, title: !x.title.trim() || x.title === x.type ? n : x.title }))}>{n}</button>))}</div>
      <label className="choice" style={{ margin: '8px 0' }}><input type="checkbox" checked={!!f.webinar} onChange={(e) => setF({ ...f, webinar: e.target.checked })} />
        <span><b>🎤 Webinar or conference</b> <span className="muted">— only you and the people you invite on stage talk; everyone else watches, raises a hand or asks questions</span></span></label>
      <label>Invite members ({pick.length}) <span className="muted" style={{ fontWeight: 400 }}>— optional, you can also share the link</span></label>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" aria-label="Search people to invite" />
      <div className="pick-list">
        {list.map((c) => <label key={c.id} className="choice" style={{ margin: '4px 0' }}><input type="checkbox" checked={pick.includes(c.id)} onChange={(e) => setPick(e.target.checked ? [...pick, c.id] : pick.filter((x) => x !== c.id))} /><span>{c.name} <span className="muted">· {label(c.account_type)}</span></span></label>)}
      </div>
      <p className="row-actions">
        <button className="btn" disabled={busy} onClick={async () => {
          if (!f.title.trim() || !f.when) return setWarn('Add a title and a date & time.');
          setWarn('');
          const r = await act((s) => s.rpc('meet_schedule', { p_title: f.title, p_agenda: f.agenda, p_when: new Date(f.when).toISOString(), p_minutes: f.minutes, p_invitees: pick }));
          if (r && f.webinar) await act((s) => s.rpc('meet_set_webinar', { p_meeting: r.data, p_on: true }));
          if (r) { setMade({ id: r.data, title: f.title.trim(), invited: pick.length > 0 }); setF({ title: '', agenda: '', when: '', minutes: 30, webinar: false }); setPick([]); setOpen(false); }
        }}>Book meeting</button>
        <button className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
      </p>
      {warn && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700 }}>{warn}</p>}
      <Note msg={msg} />
    </div>
  );
}

export function Rsvp({ id, me, current }) {
  const { act, busy } = useAct();
  return (
    <span className="row-actions">
      {[['yes', 'Going'], ['maybe', 'Maybe'], ['no', 'Can’t make it']].map(([k, v]) => (
        <button key={k} className={`btn sm ${current === k ? '' : 'ghost'}`} disabled={busy} aria-pressed={current === k}
          onClick={() => act((s) => s.from('meeting_invites').update({ response: k }).eq('meeting_id', id).eq('user_id', me))}>{v}</button>
      ))}
    </span>
  );
}

export function HostTools({ m }) {
  const { act, busy, msg } = useAct();
  const [notes, setNotes] = useState(m.notes || '');
  const [tr, setTr] = useState(m.transcript_url || '');
  return (
    <details style={{ marginTop: 6 }}>
      <summary className="btn ghost sm">Host tools</summary>
      <div style={{ marginTop: 8 }}>
        <label>Meeting notes</label><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <label>Recording or outside transcript link <span className="muted" style={{ fontWeight: 400 }}>(optional — the meeting transcriber saves automatically)</span></label><input value={tr} onChange={(e) => setTr(e.target.value)} placeholder="https://" />
        <p className="row-actions">
          <button className="btn sm" disabled={busy || (tr && !/^https:\/\//i.test(tr))} onClick={() => act((s) => s.from('meetings').update({ notes: notes.trim() || null, transcript_url: tr.trim() || null }).eq('id', m.id), 'Saved.')}>Save</button>
          {m.status === 'scheduled' && <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm('Cancel this meeting?')) act((s) => s.rpc('meet_set_status', { p_meeting: m.id, p_status: 'cancelled' }), 'Cancelled.'); }}>Cancel meeting</button>}
          {m.status === 'live' && <button className="btn ghost sm" disabled={busy} onClick={() => act((s) => s.rpc('meet_set_status', { p_meeting: m.id, p_status: 'ended' }), 'Ended.')}>Mark ended</button>}
          {m.status !== 'ended' && <button className="btn ghost sm" disabled={busy} onClick={() => act((s) => s.from('meetings').update({ link_join: !m.link_join }).eq('id', m.id), m.link_join ? 'Only invited people can join now.' : 'Members with the link can join now.')}>{m.link_join ? '🔒 Invited people only' : '🔗 Allow anyone with the link'}</button>}
        </p>
        <Note msg={msg} />
      </div>
    </details>
  );
}
