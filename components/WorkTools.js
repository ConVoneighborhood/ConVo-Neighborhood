'use client';
// Client work split into parts: what the client wants, who has each task and how it gets made.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { AREAS, MADE_BY } from '@/lib/workParts';

function useAct() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function act(fn, ok) {
    setBusy(true); setMsg('');
    const { error } = await fn(supabase);
    setBusy(false);
    if (error) { setMsg(error.message); return false; }
    setMsg(ok || ''); router.refresh(); return true;
  }
  return { act, busy, msg };
}
const Note = ({ msg }) => (msg ? <p className="muted" role="status" style={{ margin: '6px 0 0' }}>{msg}</p> : null);

function Wants({ project, manage }) {
  const { act, busy, msg } = useAct();
  const [text, setText] = useState(project.client_wants || '');
  const ok = !!project.wants_confirmed_at;
  return (
    <div>
      <h3>1. What the client wants <span className={`pill ${ok ? 'ok' : 'wait'}`}>{ok ? 'Confirmed' : 'Not confirmed yet'}</span></h3>
      {manage ? (
        <>
          <label htmlFor="wants">In the client’s own words</label>
          <textarea id="wants" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="What they need, what they like, what they do not want, and when they need it." />
          {(!ok || text.trim() !== (project.client_wants || '')) && <p><button className="btn sm" disabled={busy || !text.trim()} onClick={() => act((s) => s.rpc('prj_confirm_wants', { p_project: project.id, p_wants: text }), 'Confirmed. You can now choose how each task gets made.')}>The client confirmed this</button></p>}
        </>
      ) : <p style={{ whiteSpace: 'pre-wrap' }}>{project.client_wants || 'The project lead is still finding out.'}</p>}
      <Note msg={msg} />
    </div>
  );
}

function AddPart({ projectId, count, taken }) {
  const { act, busy, msg } = useAct();
  const [v, setV] = useState('');
  const [f, setF] = useState({ area: '', part: '', title: '' });
  const row = (area, part, title, i) => ({ project_id: projectId, area, part, title, position: count + i });
  const free = Object.entries(AREAS).map(([a, ps]) => [a, Object.keys(ps).filter((p) => !taken.has(`${a}|${p}`))]).filter(([, ps]) => ps.length);
  return (
    <details open={!count}>
      <summary><b>Add work</b></summary>
      <label htmlFor="wp">Part of the job</label>
      <div className="row-actions">
        <select id="wp" value={v} onChange={(e) => setV(e.target.value)} style={{ flex: 1, minWidth: 180 }}>
          <option value="">Choose a part…</option>
          {free.map(([a, ps]) => <optgroup key={a} label={a}>{ps.map((p) => <option key={p} value={`${a}|${p}`}>{p}</option>)}</optgroup>)}
        </select>
        <button className="btn sm" disabled={busy || !v} onClick={async () => {
          const [a, p] = v.split('|');
          if (await act((s) => s.from('project_tasks').insert(AREAS[a][p].tasks.map((t, i) => row(a, p, t, i))), 'Added.')) setV('');
        }}>Add its tasks</button>
      </div>
      <p className="muted" style={{ margin: '10px 0 0' }}>Or add one task of your own:</p>
      <div className="fields">
        <div><label htmlFor="wa">Kind of work</label><input id="wa" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="e.g. Branding" /></div>
        <div><label htmlFor="wn">Part</label><input id="wn" value={f.part} onChange={(e) => setF({ ...f, part: e.target.value })} placeholder="e.g. Packaging" /></div>
        <div><label htmlFor="wt">Task</label><input id="wt" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Design the box" /></div>
      </div>
      <p><button className="btn ghost sm" disabled={busy || !f.area.trim() || !f.part.trim() || !f.title.trim()} onClick={async () => {
        if (await act((s) => s.from('project_tasks').insert([row(f.area.trim(), f.part.trim(), f.title.trim(), 0)]), 'Added.')) setF({ ...f, title: '' });
      }}>Add this task</button></p>
      <Note msg={msg} />
    </details>
  );
}

function TaskRow({ t, manage, me, names, wants, team, confirmed }) {
  const { act, busy, msg } = useAct();
  const mine = t.assignee === me;
  const asked = wants.map((w) => w.user_id);
  const options = [...team].sort((a, b) => asked.includes(b.id) - asked.includes(a.id));
  return (
    <div className="work-row">
      <label className="choice" style={{ margin: 0 }}>
        <input type="checkbox" checked={!!t.done_at} disabled={busy || !(manage || mine) || (!confirmed && !t.done_at)} onChange={(e) => act((s) => s.rpc('prj_task_check', { p_task: t.id, p_done: e.target.checked }))} />
        <span style={{ opacity: t.done_at ? .6 : 1 }}><b>{t.title}</b><br />
          <span className="muted">{t.assignee ? (mine ? 'You have this' : `${names[t.assignee] || 'A teammate'} has this`) : 'Open'}{t.made_by ? ` · ${MADE_BY[t.made_by]}` : ''}</span></span>
      </label>
      {manage && (
        <div className="work-manage">
          <select aria-label={`Who does: ${t.title}`} value={t.assignee || ''} disabled={busy} onChange={(e) => act((s) => s.rpc('prj_task_assign', { p_task: t.id, p_user: e.target.value || null }))}>
            <option value="">Nobody yet</option>
            {options.map((p) => <option key={p.id} value={p.id}>{asked.includes(p.id) ? '✋ ' : ''}{p.name}{asked.includes(p.id) ? ' (wants it)' : ''}</option>)}
          </select>
          <select aria-label={`How it gets made: ${t.title}`} value={t.made_by || ''} disabled={busy || !confirmed} onChange={(e) => act((s) => s.from('project_tasks').update({ made_by: e.target.value || null }).eq('id', t.id))}>
            <option value="">{confirmed ? 'How will it be made?' : 'Confirm what the client wants first'}</option>
            {Object.entries(MADE_BY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className="btn ghost sm" disabled={busy} aria-label={`Remove: ${t.title}`} onClick={() => act((s) => s.from('project_tasks').delete().eq('id', t.id))}>Remove</button>
        </div>
      )}
      <Note msg={msg} />
    </div>
  );
}

export function ProjectWork({ project, tasks, wants, team, names, me, manage }) {
  const parts = [...new Set(tasks.map((t) => `${t.area}|${t.part}`))];
  const areas = [...new Set(tasks.map((t) => t.area))];
  const done = tasks.filter((t) => t.done_at).length;
  return (
    <div className="card" id="work">
      <h2>The work{tasks.length ? ` · ${done} of ${tasks.length} done` : ''}</h2>
      <Wants key={project.client_wants || ''} project={project} manage={manage} />
      <h3>2. The parts</h3>
      {!tasks.length && <p className="muted">{manage ? 'Add each part of the job below. The team can then ask for the tasks they want.' : 'No tasks yet.'}</p>}
      {areas.map((a) => (
        <section key={a}>
          <p className="work-area">{a}</p>
          {parts.filter((k) => k.startsWith(`${a}|`)).map((k) => {
            const p = k.slice(a.length + 1);
            const tip = AREAS[a]?.[p]?.tip;
            return (
              <div key={k} className="work-part"><h4>{p}</h4>{manage && tip && <p className="muted" style={{ margin: 0 }}>{tip}</p>}
                {tasks.filter((t) => t.area === a && t.part === p).map((t) => <TaskRow key={t.id} t={t} manage={manage} me={me} names={names} team={team} wants={wants.filter((w) => w.task_id === t.id)} confirmed={!!project.wants_confirmed_at} />)}
              </div>
            );
          })}
        </section>
      ))}
      {manage && <AddPart projectId={project.id} count={tasks.length} taken={new Set(parts)} />}
    </div>
  );
}

export function OpenWork({ tasks }) {
  const { act, busy, msg } = useAct();
  const [kind, setKind] = useState('all');
  const kinds = [...new Set(tasks.map((t) => t.part))].sort();
  const shown = tasks.filter((t) => kind === 'all' || t.part === kind);
  return (
    <section className="card" id="open-work">
      <h2>Open tasks</h2>
      <p className="muted" style={{ marginTop: 0 }}>Say which tasks you want. The project lead assigns them, and then the project opens for you.</p>
      {!tasks.length && <p>No open tasks right now.</p>}
      {kinds.length > 1 && <label>Show <select value={kind} onChange={(e) => setKind(e.target.value)}><option value="all">Every kind of work</option>{kinds.map((k) => <option key={k}>{k}</option>)}</select></label>}
      {shown.map((t) => (
        <div key={t.id} className="file-row" style={{ alignItems: 'center' }}>
          <div><span className="pill">{t.area} · {t.part}</span><div><b>{t.title}</b></div><div className="muted">{t.project}</div></div>
          <button className={`btn sm${t.i_want ? ' ghost' : ''}`} disabled={busy} aria-label={`${t.i_want ? 'Undo' : 'I want this'}: ${t.title}`} onClick={() => act((s) => s.rpc('prj_task_want', { p_task: t.id, p_on: !t.i_want }))}>{t.i_want ? '✋ Asked (undo)' : 'I want this'}</button>
        </div>
      ))}
      <Note msg={msg} />
    </section>
  );
}
