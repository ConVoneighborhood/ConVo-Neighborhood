'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { TASK_COLS, PRIORITY } from '@/lib/se';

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
const Warn = ({ text }) => (text ? <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700, margin: '6px 0 0' }}>{text}</p> : null);
const day = (x) => (x ? new Date(x + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '');
const today = () => new Date().toISOString().slice(0, 10);

export function TaskBoard({ userId, tasks, manage, isSelf, names, projects }) {
  const { act, busy, msg } = useAct();
  const canMove = (t) => isSelf || manage;
  const move = (t, dir) => {
    const i = TASK_COLS.findIndex(([k]) => k === t.status);
    const next = TASK_COLS[i + dir]?.[0];
    if (next) act((s) => s.from('se_tasks').update({ status: next }).eq('id', t.id));
  };
  return (
    <div>
      <div className="kanban">
        {TASK_COLS.map(([k, label]) => {
          const col = tasks.filter((t) => t.status === k);
          return (
            <div key={k} className="kanban-col">
              <h4>{label} <span className="muted">({col.length})</span></h4>
              {col.map((t) => {
                const late = t.status !== 'done' && t.due_date && t.due_date < today();
                return (
                  <div key={t.id} className={`task ${t.priority}`}>
                    <div className="muted" style={{ fontSize: '.75rem' }}>{t.task_no}{t.project_label ? ` · ${t.project_label}` : ''}{t.kind === 'personal' ? ' · personal' : ''}</div>
                    <b>{t.project_id ? <a href={`/projects/${t.project_id}`}>{t.title}</a> : t.title}</b>
                    {t.detail && <div style={{ fontSize: '.85rem', whiteSpace: 'pre-wrap' }}>{t.detail}</div>}
                    <div style={{ fontSize: '.8rem', marginTop: 4 }}>
                      <span className={`pill ${t.priority === 'high' ? 'bad' : t.priority === 'low' ? 'lock' : ''}`}>{PRIORITY[t.priority]}</span>
                      {t.due_date && <span style={{ marginLeft: 6, color: late ? 'var(--bad)' : undefined, fontWeight: late ? 700 : 400 }}>{late ? '⚠ overdue · ' : 'due '}{day(t.due_date)}</span>}
                      {t.completed_on && <span className="muted"> · done {day(t.completed_on)}{t.due_date ? (t.completed_on <= t.due_date ? ' · on time' : ' · late') : ''}</span>}
                    </div>
                    {t.assigned_by && t.assigned_by !== userId && names[t.assigned_by] && <div className="muted" style={{ fontSize: '.75rem' }}>from {names[t.assigned_by]}</div>}
                    {canMove(t) && (
                      <div className="vision-tools" style={{ opacity: 1 }}>
                        <button aria-label="Move back" disabled={busy || k === 'todo'} onClick={() => move(t, -1)}>◀</button>
                        <button aria-label="Move forward" disabled={busy || k === 'done'} onClick={() => move(t, 1)}>▶</button>
                        {(manage || t.kind === 'personal') && <button aria-label="Delete task" disabled={busy} onClick={() => { if (window.confirm(`Delete "${t.title}"?`)) act((s) => s.from('se_tasks').delete().eq('id', t.id)); }}>✕</button>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {(isSelf || manage) && <AddTask userId={userId} manage={manage} projects={projects} />}
      <Note msg={msg} />
    </div>
  );
}

function AddTask({ userId, manage, projects }) {
  const { act, busy, msg } = useAct();
  const blank = { title: '', detail: '', due_date: '', priority: 'medium', project_id: '', project_label: '' };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [warn, setWarn] = useState('');
  const set = (x) => (e) => setF({ ...f, [x]: e.target.value });
  if (!open) return <button className="btn sm" style={{ marginTop: 10 }} onClick={() => setOpen(true)}>{manage ? '+ Assign a task' : '+ Add a personal task'}</button>;
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <label>Task *</label><input value={f.title} onChange={set('title')} placeholder="e.g. Draft the login page" />
      <label>Details</label><textarea rows={2} value={f.detail} onChange={set('detail')} />
      <div className="fields">
        <div><label>Due</label><input type="date" value={f.due_date} onChange={set('due_date')} /></div>
        <div><label>Priority</label><select value={f.priority} onChange={set('priority')}>{Object.entries(PRIORITY).map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></div>
        {manage && projects.length > 0
          ? <div><label>Client project</label><select value={f.project_id} onChange={set('project_id')}><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></div>
          : <div><label>Project or client</label><input value={f.project_label} onChange={set('project_label')} placeholder="e.g. CVN website" /></div>}
      </div>
      <p className="row-actions">
        <button className="btn sm" disabled={busy} onClick={async () => {
          if (!f.title.trim()) return setWarn('Add the task.');
          setWarn('');
          const proj = projects.find((p) => p.id === f.project_id);
          const row = { user_id: userId, title: f.title.trim(), detail: f.detail.trim() || null, due_date: f.due_date || null, priority: f.priority,
            project_id: f.project_id || null, project_label: proj ? proj.title : (f.project_label.trim() || null), kind: manage ? 'assignment' : 'personal' };
          if (await act((s) => s.from('se_tasks').insert(row), manage ? 'Assigned. The SE was notified.' : 'Added.')) { setF(blank); setOpen(false); }
        }}>{manage ? 'Assign' : 'Add'}</button>
        <button className="btn ghost sm" onClick={() => setOpen(false)}>Cancel</button>
      </p>
      <Warn text={warn} /><Note msg={msg} />
    </div>
  );
}

export function CheckinForm({ current }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({ cw: current?.coursework_hours ?? '', as: current?.assignment_hours ?? '', help: current?.needs_help ?? false, conf: current?.confidence ?? 3, claude: current?.claude_sessions ?? 0, wins: current?.wins || '', blockers: current?.blockers || '' });
  const set = (x) => (e) => setF({ ...f, [x]: e.target.value });
  return (
    <div>
      <div className="fields">
        <div><label>Coursework hours</label><input type="number" min="0" step="0.5" value={f.cw} onChange={set('cw')} /></div>
        <div><label>Assignment hours</label><input type="number" min="0" step="0.5" value={f.as} onChange={set('as')} /></div>
        <div><label>Claude coach sessions</label><input type="number" min="0" value={f.claude} onChange={set('claude')} /></div>
      </div>
      <label>Confidence this week</label>
      <div className="row-actions" role="radiogroup" aria-label="Confidence">{[1, 2, 3, 4, 5].map((n) => <button key={n} className={`btn sm ${Number(f.conf) === n ? '' : 'ghost'}`} aria-pressed={Number(f.conf) === n} onClick={() => setF({ ...f, conf: n })}>{n}</button>)}</div>
      <label className="choice" style={{ marginTop: 10 }}><input type="checkbox" checked={f.help} onChange={(e) => setF({ ...f, help: e.target.checked })} /><span>I need help this week</span></label>
      <label>Wins</label><input value={f.wins} onChange={set('wins')} placeholder="What went well?" />
      <label>Blockers</label><input value={f.blockers} onChange={set('blockers')} placeholder="What's in your way?" />
      <p><button className="btn" disabled={busy} onClick={() => act((s) => s.rpc('se_checkin', {
        p_cw: Number(f.cw || 0), p_as: Number(f.as || 0), p_help: f.help, p_conf: Number(f.conf), p_claude: Number(f.claude || 0), p_wins: f.wins, p_blockers: f.blockers,
      }), 'Check-in saved.')}>{current ? 'Update this week' : 'Check in'}</button></p>
      <Note msg={msg} />
    </div>
  );
}

export function MentorNote({ id, note }) {
  const { act, busy, msg } = useAct();
  const [v, setV] = useState(note || '');
  return (
    <div className="row-actions" style={{ marginTop: 6 }}>
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Reply as supervisor…" style={{ flex: 1, minWidth: 180 }} aria-label="Supervisor reply" />
      <button className="btn sm" disabled={busy || !v.trim()} onClick={() => act((s) => s.rpc('se_mentor_note', { p_checkin: id, p_note: v }), 'Sent.')}>Send</button>
      <Note msg={msg} />
    </div>
  );
}

export function ProofForm({ chapter, existing }) {
  const { act, busy, msg } = useAct();
  const [url, setUrl] = useState(existing?.proof_url || '');
  const [note, setNote] = useState(existing?.proof_note || '');
  return (
    <div style={{ marginTop: 8 }}>
      <label>Proof link (pull request, repo, live site…)</label><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
      <label>Note for your supervisor</label><input value={note} onChange={(e) => setNote(e.target.value)} />
      <p><button className="btn sm" disabled={busy || !/^https:\/\//i.test(url.trim())} onClick={() => act((s) => s.rpc('se_submit_proof', { p_chapter: chapter, p_url: url, p_note: note }), 'Submitted. Your mentor was notified.')}>Submit proof</button></p>
      <Note msg={msg} />
    </div>
  );
}

export function ReviewProof({ userId, chapter }) {
  const { act, busy, msg } = useAct();
  const [fb, setFb] = useState('');
  return (
    <div style={{ marginTop: 8 }}>
      <input value={fb} onChange={(e) => setFb(e.target.value)} placeholder="Feedback for the SE" aria-label="Feedback" />
      <p className="row-actions" style={{ marginTop: 6 }}>
        <button className="btn sm" disabled={busy} onClick={() => act((s) => s.rpc('se_review_proof', { p_user: userId, p_chapter: chapter, p_pass: true, p_feedback: fb }), 'Passed. Badge unlocked.')}>Pass · award badge</button>
        <button className="btn ghost sm" disabled={busy} onClick={() => { if (!fb.trim()) return; act((s) => s.rpc('se_review_proof', { p_user: userId, p_chapter: chapter, p_pass: false, p_feedback: fb }), 'Sent back.'); }}>Needs another pass</button>
      </p>
      <Note msg={msg} />
    </div>
  );
}

export function Coursework({ userId, rows, canEdit }) {
  const { act, busy, msg } = useAct();
  const blank = { course: '', provider: 'Coursera', url: '', chapter: '1', target_date: '' };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [warn, setWarn] = useState('');
  const set = (x) => (e) => setF({ ...f, [x]: e.target.value });
  return (
    <div>
      {!rows.length && <p className="muted">Add the courses you are taking for each chapter.</p>}
      {rows.map((c) => (
        <div key={c.id} className="file-row">
          <div style={{ flex: 1, minWidth: 200 }}>
            <b>{c.url ? <a href={c.url} target="_blank" rel="noopener noreferrer">{c.course} ↗</a> : c.course}</b>
            <span className="muted"> · {c.provider || '—'} · Ch. {c.chapter || '—'}{c.target_date ? ` · target ${day(c.target_date)}` : ''}</span>
            <div className="bar" style={{ margin: '6px 0 2px' }}><span style={{ width: `${c.percent}%` }} /></div>
            <span className="muted" style={{ fontSize: '.85rem' }}>{c.percent}% · {Number(c.hours)} hours{c.status === 'done' ? ' · done ✓' : ''}</span>
          </div>
          {canEdit && c.status !== 'done' && (
            <span className="row-actions" style={{ alignItems: 'center' }}>
              <button className="btn ghost sm" disabled={busy} onClick={() => act((s) => s.from('se_coursework').update({ percent: Math.min(100, c.percent + 10), status: c.percent + 10 >= 100 ? 'done' : 'in_progress', updated_at: new Date().toISOString() }).eq('id', c.id))}>+10%</button>
              <button className="btn ghost sm" disabled={busy} onClick={() => act((s) => s.from('se_coursework').update({ hours: Number(c.hours) + 1, updated_at: new Date().toISOString() }).eq('id', c.id))}>+1 hr</button>
            </span>
          )}
        </div>
      ))}
      {canEdit && (!open ? <button className="btn sm" style={{ marginTop: 8 }} onClick={() => setOpen(true)}>+ Add a course</button> : (
        <div className="card" style={{ marginTop: 10 }}>
          <label>Course *</label><input value={f.course} onChange={set('course')} placeholder="e.g. Software Engineering Fundamentals" />
          <div className="fields">
            <div><label>Provider</label><input value={f.provider} onChange={set('provider')} /></div>
            <div><label>Chapter</label><select value={f.chapter} onChange={set('chapter')}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></div>
            <div><label>Target date</label><input type="date" value={f.target_date} onChange={set('target_date')} /></div>
          </div>
          <label>Course link</label><input value={f.url} onChange={set('url')} placeholder="https://" />
          <p className="row-actions">
            <button className="btn sm" disabled={busy} onClick={async () => {
              if (!f.course.trim()) return setWarn('Add the course name.');
              if (f.url && !/^https:\/\//i.test(f.url.trim())) return setWarn('The link must start with https://');
              setWarn('');
              if (await act((s) => s.from('se_coursework').insert({ user_id: userId, course: f.course.trim(), provider: f.provider.trim() || null, url: f.url.trim() || null, chapter: Number(f.chapter), target_date: f.target_date || null }), 'Added.')) { setF(blank); setOpen(false); }
            }}>Add</button>
            <button className="btn ghost sm" onClick={() => setOpen(false)}>Cancel</button>
          </p>
          <Warn text={warn} />
        </div>
      ))}
      <Note msg={msg} />
    </div>
  );
}

export function RosterControls({ r, mentors, uplines, desk, canApprove }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({ track: r.role_track || '', upline: r.upline_id || '', mentor: r.mentor_id || '', approved: r.approved_to_work, phase: r.phase, ends: r.training_ends || '' });
  const set = (x) => (e) => setF({ ...f, [x]: e.target.value });
  return (
    <div className="card" style={{ borderColor: '#9fc0f0' }}>
      <h3>SE controls</h3>
      <div className="fields">
        <div><label>Role track</label><select value={f.track} onChange={set('track')}><option value="">—</option>{['Full-Stack', 'Front-End', 'Back-End', 'DevOps', 'Data', 'Mobile', 'QA'].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label>Supervisor</label>{desk ? <select value={f.mentor} onChange={set('mentor')}><option value="">None</option>{mentors.map((m) => <option key={m.id} value={m.id}>{m.professional_name}</option>)}</select> : <div className="pill">{r.mentor || 'None'}</div>}</div>
        <div><label>Upline</label>{canApprove ? <select value={f.upline} onChange={set('upline')}><option value="">None</option>{uplines.map((m) => <option key={m.id} value={m.id}>{m.professional_name}</option>)}</select> : <div className="pill">{r.upline || 'None'}</div>}</div>
      </div>
      <div className="fields">
        <div><label>Phase</label><select value={f.phase} onChange={set('phase')}><option value="training">Training</option><option value="working">Working</option><option value="paused">Paused</option></select></div>
        <div><label>Training ends</label><input type="date" value={f.ends} onChange={set('ends')} /></div>
      </div>
      {canApprove && <label className="choice" style={{ marginTop: 10 }}><input type="checkbox" checked={f.approved} onChange={(e) => setF({ ...f, approved: e.target.checked })} /><span><b>Approved to work</b> <span className="muted">· moves the SE into the working phase</span></span></label>}
      <p><button className="btn" disabled={busy} onClick={() => act((s) => s.rpc('se_update_roster', {
        p_user: r.user_id, p_track: f.track, p_upline: f.upline || null, p_mentor: desk ? (f.mentor || null) : r.mentor_id, p_approved: f.approved, p_phase: f.phase, p_training_ends: f.ends || null,
      }), 'Saved.')}>Save</button></p>
      <Note msg={msg} />
    </div>
  );
}
