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

export function ScheduleMeeting({ contacts }) {
  const { act, busy, msg } = useAct();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', agenda: '', when: '', minutes: 30 });
  const [pick, setPick] = useState([]);
  const [q, setQ] = useState('');
  const [warn, setWarn] = useState('');
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>+ Schedule a video meeting</button>;
  const list = contacts.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || label(c.account_type).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="card">
      <h3>New video meeting</h3>
      <label>Title *</label><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Weekly team meeting" />
      <div className="fields">
        <div><label>Date & time *</label><input type="datetime-local" value={f.when} onChange={(e) => setF({ ...f, when: e.target.value })} /></div>
        <div><label>Length</label><select value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })}>{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</select></div>
      </div>
      <label>Agenda</label><textarea rows={2} value={f.agenda} onChange={(e) => setF({ ...f, agenda: e.target.value })} />
      <label>Invite ({pick.length})</label>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" aria-label="Search people to invite" />
      <div className="pick-list">
        {list.map((c) => <label key={c.id} className="choice" style={{ margin: '4px 0' }}><input type="checkbox" checked={pick.includes(c.id)} onChange={(e) => setPick(e.target.checked ? [...pick, c.id] : pick.filter((x) => x !== c.id))} /><span>{c.name} <span className="muted">· {label(c.account_type)}</span></span></label>)}
      </div>
      <p className="row-actions">
        <button className="btn" disabled={busy} onClick={async () => {
          if (!f.title.trim() || !f.when) return setWarn('Add a title and a date & time.');
          if (!pick.length) return setWarn('Invite at least one person.');
          setWarn('');
          const r = await act((s) => s.rpc('meet_schedule', { p_title: f.title, p_agenda: f.agenda, p_when: new Date(f.when).toISOString(), p_minutes: f.minutes, p_invitees: pick }), 'Scheduled. Invites were sent.');
          if (r) { setF({ title: '', agenda: '', when: '', minutes: 30 }); setPick([]); setOpen(false); }
        }}>Schedule & invite</button>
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
        <label>Transcript link</label><input value={tr} onChange={(e) => setTr(e.target.value)} placeholder="https://" />
        <p className="row-actions">
          <button className="btn sm" disabled={busy || (tr && !/^https:\/\//i.test(tr))} onClick={() => act((s) => s.from('meetings').update({ notes: notes.trim() || null, transcript_url: tr.trim() || null }).eq('id', m.id), 'Saved.')}>Save</button>
          {m.status === 'scheduled' && <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm('Cancel this meeting?')) act((s) => s.rpc('meet_set_status', { p_meeting: m.id, p_status: 'cancelled' }), 'Cancelled.'); }}>Cancel meeting</button>}
          {m.status === 'live' && <button className="btn ghost sm" disabled={busy} onClick={() => act((s) => s.rpc('meet_set_status', { p_meeting: m.id, p_status: 'ended' }), 'Ended.')}>Mark ended</button>}
        </p>
        <Note msg={msg} />
      </div>
    </details>
  );
}
