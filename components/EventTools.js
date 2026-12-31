'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

function useAct() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function act(fn, ok) {
    setBusy(true); setMsg('');
    const { data, error } = await fn(supabase);
    setBusy(false);
    if (error) { setMsg(error.message); return null; }
    setMsg(ok || ''); router.refresh(); return data ?? true;
  }
  return { act, busy, msg, router };
}
const Note = ({ msg }) => (msg ? <p className="muted" role="status" style={{ margin: '6px 0 0' }}>{msg}</p> : null);

export function EventCheck({ task, me, desk, who }) {
  const { act, busy, msg } = useAct();
  const mine = task.assignee === me;
  const can = desk || mine;
  return (
    <>
      <label className="choice" style={{ margin: 0 }}>
        <input type="checkbox" checked={!!task.done_at} disabled={!can || busy} onChange={(e) => act((s) => s.rpc('event_check', { p_task: task.id, p_done: e.target.checked }))} />
        <span style={{ opacity: task.done_at ? .6 : 1 }}>
          <b>{task.title}</b>{task.detail && <><br /><span className="muted">{task.detail}</span></>}
          <br /><span className="pill">{task.department || 'Everyone'}</span>{task.role && <span className="muted"> {task.role}</span>}
          {task.assignee && <span className="muted"> · {mine ? 'You have this' : `${who || 'A teammate'} has this`}</span>}
        </span>
      </label>
      {!task.done_at && (!task.assignee || can) && <p style={{ margin: '6px 0 0' }}><button className="btn ghost sm" disabled={busy} aria-label={`${task.assignee ? 'Release' : 'I will do this'}: ${task.title}`} onClick={() => act((s) => s.rpc('event_take', { p_task: task.id, p_on: !task.assignee }))}>{task.assignee ? 'Release' : 'I’ll do this'}</button></p>}
      <Note msg={msg} />
    </>
  );
}

export function EventReady({ eventId, userId, ready }) {
  const { act, busy, msg } = useAct();
  return (
    <>
      <button className={`btn${ready ? ' ghost' : ''}`} disabled={busy} onClick={() => act((s) => ready
        ? s.from('cvn_event_ready').delete().eq('event_id', eventId).eq('user_id', userId)
        : s.from('cvn_event_ready').insert({ event_id: eventId, user_id: userId }))}>{ready ? '✓ I know my part (undo)' : 'I know my part'}</button>
      <Note msg={msg} />
    </>
  );
}

export function EventDesk({ event }) {
  const { act, busy, msg, router } = useAct();
  const [f, setF] = useState({ date: event.event_date || '', venue: event.venue || '', status: event.status });
  const [next, setNext] = useState({ title: event.title, date: '' });
  return (
    <details className="card">
      <summary><b>Desk: event details and next event</b></summary>
      <div className="fields">
        <div><label htmlFor="ev-date">Event date</label><input id="ev-date" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
        <div><label htmlFor="ev-venue">Venue</label><input id="ev-venue" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></div>
        <div><label htmlFor="ev-status">Status</label><select id="ev-status" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="planning">Planning</option><option value="ready">Ready</option><option value="done">Done</option><option value="cancelled">Cancelled</option></select></div>
      </div>
      <p><button className="btn sm" disabled={busy} onClick={() => act((s) => s.from('cvn_events').update({ event_date: f.date || null, venue: f.venue.trim() || null, status: f.status }).eq('id', event.id), 'Saved.')}>Save details</button></p>
      <h3>Start the next event</h3>
      <p className="muted">Copies this checklist with every box unchecked. One-time setup tasks are left out.</p>
      <div className="fields">
        <div><label htmlFor="ev-next">Name</label><input id="ev-next" value={next.title} onChange={(e) => setNext({ ...next, title: e.target.value })} /></div>
        <div><label htmlFor="ev-next-date">Date</label><input id="ev-next-date" type="date" value={next.date} onChange={(e) => setNext({ ...next, date: e.target.value })} /></div>
      </div>
      <p><button className="btn ghost sm" disabled={busy} onClick={async () => {
        const id = await act((s) => s.rpc('event_repeat', { p_event: event.id, p_title: next.title, p_date: next.date || null }));
        if (id) router.push(`/event-checklist?id=${id}`);
      }}>Copy the checklist</button></p>
      <Note msg={msg} />
    </details>
  );
}
