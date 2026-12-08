'use client';
// Owner Master Checklist: the Owner's own duties, kept in public.owner_tasks (masters only).
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Lottie from '@/components/Lottie';

const STATUS = { not_started: 'Not started', in_progress: 'In progress', waiting: 'Waiting', done: 'Done' };
const PRIORITY = { high: 'High', medium: 'Medium', low: 'Low' };
const today = () => new Date().toISOString().slice(0, 10);

export default function OwnerChecklist({ initial = [] }) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState(initial);
  const [cat, setCat] = useState('all');
  const [show, setShow] = useState('open');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [cheer, setCheer] = useState(null);
  const [msg, setMsg] = useState('');
  const [draft, setDraft] = useState({ title: '', category: '', priority: 'medium', due_date: '' });

  const cats = [...new Set(rows.map((r) => r.category))];
  const done = rows.filter((r) => r.done).length;
  const pct = rows.length ? Math.round((100 * done) / rows.length) : 0;
  const shown = rows.filter((r) => (cat === 'all' || r.category === cat)
    && (show === 'all' || (show === 'open' ? !r.done : show === 'high' ? r.priority === 'high' && !r.done : show === 'overdue' ? !r.done && r.due_date && r.due_date < today() : r.done))
    && (!q || `${r.title} ${r.details || ''}`.toLowerCase().includes(q.toLowerCase())));
  const groups = shown.reduce((a, r) => ({ ...a, [r.category]: [...(a[r.category] || []), r] }), {});

  async function patch(id, p) {
    setMsg('');
    const before = rows;
    setRows(rows.map((r) => (r.id === id ? { ...r, ...p } : r)));
    const { error } = await supabase.from('owner_tasks').update({ ...p, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { setRows(before); setMsg(error.message); }
  }
  const toggle = (r) => {
    const d = !r.done;
    if (d) { setCheer(r.id); setTimeout(() => setCheer(null), 1600); }
    patch(r.id, { done: d, status: d ? 'done' : r.status === 'done' ? 'in_progress' : r.status });
  };
  async function add(e) {
    e.preventDefault();
    if (!draft.title.trim()) return;
    const row = { title: draft.title.trim(), category: draft.category.trim() || (cat !== 'all' ? cat : 'General'), priority: draft.priority,
      due_date: draft.due_date || null, position: rows.reduce((m, r) => Math.max(m, r.position || 0), 0) + 1, source: 'Added in portal' };
    const { data, error } = await supabase.from('owner_tasks').insert(row).select().single();
    if (error) return setMsg(error.message);
    setRows([...rows, data]); setDraft({ title: '', category: '', priority: 'medium', due_date: '' });
  }
  async function remove(r) {
    if (!window.confirm(`Delete "${r.title}"?`)) return;
    const { error } = await supabase.from('owner_tasks').delete().eq('id', r.id);
    if (error) return setMsg(error.message);
    setRows(rows.filter((x) => x.id !== r.id));
  }

  return (
    <div className="ck">
      <div className="ck-head">
        <div className="ck-progress">
          <div className="ck-ring" style={{ '--p': pct }}><span>{pct}%</span></div>
          <div><b>{done} of {rows.length} done</b><div className="muted">{rows.filter((r) => !r.done && r.priority === 'high').length} high-priority open · {rows.filter((r) => !r.done && r.due_date && r.due_date < today()).length} overdue</div></div>
        </div>
        <div className="ck-filters">
          <input placeholder="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={cat} onChange={(e) => setCat(e.target.value)}><option value="all">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select>
          <select value={show} onChange={(e) => setShow(e.target.value)}>
            <option value="open">Open</option><option value="high">High priority</option><option value="overdue">Overdue</option><option value="done">Done</option><option value="all">Everything</option>
          </select>
        </div>
      </div>
      {msg && <p className="error">{msg}</p>}
      {!rows.length && <p className="muted">No tasks yet. Run the workstation migration in Supabase to load the checklist, or add a task below.</p>}
      {Object.entries(groups).map(([c, list]) => (
        <section key={c} className="ck-group">
          <h4>{c} <span className="muted">{list.length}</span></h4>
          {list.map((r) => (
            <div key={r.id} className={`ck-row ${r.done ? 'done' : ''} p-${r.priority}`}>
              <button className={`ck-box ${r.done ? 'on' : ''}`} onClick={() => toggle(r)} aria-label={r.done ? `Mark "${r.title}" not done` : `Mark "${r.title}" done`}>
                {cheer === r.id ? <Lottie name="cvn-check" loop={false} className="ck-cheer" /> : r.done ? '✓' : ''}
              </button>
              <div className="ck-main" onClick={() => setOpen(open === r.id ? null : r.id)}>
                <div className="ck-title">{r.title}</div>
                <div className="ck-meta">
                  <span className={`pill pr-${r.priority}`}>{PRIORITY[r.priority]}</span>
                  <span className="pill">{STATUS[r.status]}</span>
                  {r.due_date && <span className={`pill ${!r.done && r.due_date < today() ? 'bad' : ''}`}>Due {new Date(r.due_date + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
                </div>
                {open !== r.id && r.details && <div className="muted ck-details">{r.details}</div>}
              </div>
              {open === r.id && (
                <div className="ck-edit" onClick={(e) => e.stopPropagation()}>
                  <textarea rows={2} defaultValue={r.details || ''} placeholder="Details" onBlur={(e) => e.target.value !== (r.details || '') && patch(r.id, { details: e.target.value || null })} />
                  <div className="ck-edit-row">
                    <select value={r.status} onChange={(e) => patch(r.id, { status: e.target.value, done: e.target.value === 'done' })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <select value={r.priority} onChange={(e) => patch(r.id, { priority: e.target.value })}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <input type="date" value={r.due_date || ''} onChange={(e) => patch(r.id, { due_date: e.target.value || null })} />
                    <button className="ws-mini danger" onClick={() => remove(r)}>Delete</button>
                  </div>
                  {r.source && <div className="muted" style={{ fontSize: '.8rem' }}>From: {r.source}</div>}
                </div>
              )}
            </div>
          ))}
        </section>
      ))}
      <form className="ck-add" onSubmit={add}>
        <input placeholder="Add a task…" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        <input placeholder="Category" list="ck-cats" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
        <datalist id="ck-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
        <select value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value })}>{Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input type="date" value={draft.due_date} onChange={(e) => setDraft({ ...draft, due_date: e.target.value })} />
        <button className="btn sm">Add</button>
      </form>
    </div>
  );
}

export function ChecklistGuide() {
  return (
    <div className="ck-guide">
      <h3>How the Owner Master Checklist works</h3>
      <dl>
        <dt>Check it off</dt><dd>Tap the box beside a task. It gets the gold check and moves out of the Open view.</dd>
        <dt>Open a task</dt><dd>Tap the task to add details, change its status or priority, set a due date, or delete it.</dd>
        <dt>Views</dt><dd>Open, High priority, Overdue, Done or Everything. Filter by category or search by word.</dd>
        <dt>Priority</dt><dd>Typed-list tasks started as High. Tasks from the handwritten notes started as Medium or Low. Change them any time.</dd>
        <dt>Overdue</dt><dd>An open task past its due date shows its date in red and counts in the Overdue view.</dd>
        <dt>Add a task</dt><dd>Use the bar at the bottom of the checklist. Pick an existing category or type a new one.</dd>
        <dt>Please confirm</dt><dd>The ad creation tool, the live broadcast margin note, austinbbc.org and the "Credit Back" item came from handwriting that was hard to read. Open each and rename it.</dd>
        <dt>Personal documents</dt><dd>Keep only the task name here. Never type ID, passport or Social Security numbers into a task.</dd>
        <dt>Who sees it</dt><dd>Only the Owner and people the Owner gives master access.</dd>
      </dl>
    </div>
  );
}
