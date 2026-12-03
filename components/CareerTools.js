'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { STAGES, APP_STATUS, VISION_COLORS } from '@/lib/career';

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
  return { act, busy, msg, setMsg };
}
const Note = ({ msg }) => (msg ? <p className="muted" role="status" style={{ margin: '6px 0 0' }}>{msg}</p> : null);
const Warn = ({ text }) => (text ? <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700, margin: '6px 0 0' }}>{text}</p> : null);
const httpsOk = (u) => !u || /^https:\/\//i.test(u.trim());

export function OpenCenter({ userId }) {
  const { act, busy, msg } = useAct();
  return <><button className="btn" disabled={busy} onClick={() => act((s) => s.rpc('car_open', { p_user: userId }))}>Open my Career launchpad</button><Note msg={msg} /></>;
}

export function ProfileForm({ c }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({
    target_role: c.target_role || '', headline: c.headline || '', summary: c.summary || '', work_preference: c.work_preference || '',
    resume_url: c.resume_url || '', linkedin_url: c.linkedin_url || '', portfolio_url: c.portfolio_url || '',
  });
  const [warn, setWarn] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div>
      <div className="fields">
        <div><label>Target role</label><input value={f.target_role} onChange={set('target_role')} placeholder="e.g. Medical assistant" /></div>
        <div><label>Work preference</label>
          <select value={f.work_preference} onChange={set('work_preference')}>
            <option value="">Choose…</option>{['On-site', 'Remote', 'Hybrid', 'Open to any'].map((x) => <option key={x}>{x}</option>)}
          </select></div>
      </div>
      <label>Headline</label><input value={f.headline} onChange={set('headline')} placeholder="One line about you, e.g. Bilingual MA with 3 years in family practice" />
      <label>About me</label><textarea rows={3} value={f.summary} onChange={set('summary')} />
      <label>Resume link (Google Drive, Dropbox…)</label><input value={f.resume_url} onChange={set('resume_url')} placeholder="https://" />
      <div className="fields">
        <div><label>LinkedIn</label><input value={f.linkedin_url} onChange={set('linkedin_url')} placeholder="https://" /></div>
        <div><label>Portfolio / website</label><input value={f.portfolio_url} onChange={set('portfolio_url')} placeholder="https://" /></div>
      </div>
      <p><button className="btn" disabled={busy} onClick={() => {
        if (![f.resume_url, f.linkedin_url, f.portfolio_url].every(httpsOk)) return setWarn('Links must start with https://');
        setWarn('');
        const clean = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]));
        act((s) => s.from('career_profiles').update(clean).eq('user_id', c.user_id), 'Saved.');
      }}>Save profile</button></p>
      <Warn text={warn} /><Note msg={msg} />
    </div>
  );
}

export function StaffPanel({ c, consultants, canAssign }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({ consultant: c.consultant_id || '', stage: c.stage, intake: c.intake_complete, next: c.next_step || '' });
  return (
    <div className="card" style={{ borderColor: '#9fd3f0' }}>
      <h3>Consultant controls</h3>
      <div className="fields">
        <div><label>Job consultant</label>
          {canAssign ? (
            <select value={f.consultant} onChange={(e) => setF({ ...f, consultant: e.target.value })}>
              <option value="">Not assigned</option>
              {consultants.map((x) => <option key={x.id} value={x.id}>{x.professional_name}</option>)}
            </select>
          ) : <div className="pill">{consultants.find((x) => x.id === c.consultant_id)?.professional_name || 'You'}</div>}
        </div>
        <div><label>Coaching stage</label>
          <select value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>
            {Object.entries(STAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
      </div>
      <label className="choice" style={{ marginTop: 10 }}>
        <input type="checkbox" checked={f.intake} onChange={(e) => setF({ ...f, intake: e.target.checked })} />
        <span>Consultation intake complete</span>
      </label>
      <label>Next step (the member is notified)</label>
      <input value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} placeholder="e.g. Mock interview before the first interview" />
      <p><button className="btn" disabled={busy} onClick={() => act((s) => s.rpc('car_staff_update', {
        p_user: c.user_id, p_consultant: f.consultant || null, p_stage: f.stage, p_intake: f.intake, p_next: f.next,
      }), 'Saved.')}>Save</button></p>
      <Note msg={msg} />
    </div>
  );
}

export function Goals({ userId, goals }) {
  const { act, busy, msg } = useAct();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const open = goals.filter((g) => !g.done), done = goals.filter((g) => g.done);
  const Row = ({ g }) => (
    <div className="file-row" style={{ alignItems: 'center' }}>
      <label className="choice" style={{ margin: 0, flex: 1 }}>
        <input type="checkbox" checked={g.done} disabled={busy}
          onChange={(e) => act((s) => s.from('career_goals').update({ done: e.target.checked, done_at: e.target.checked ? new Date().toISOString() : null }).eq('id', g.id))} />
        <span style={{ textDecoration: g.done ? 'line-through' : 'none' }}>{g.title}{g.due_date ? <span className="muted"> · by {new Date(g.due_date + 'T12:00:00').toLocaleDateString()}</span> : null}</span>
      </label>
      <button className="btn ghost sm" aria-label="Remove goal" onClick={() => act((s) => s.from('career_goals').delete().eq('id', g.id))}>✕</button>
    </div>
  );
  return (
    <div>
      {!goals.length && <p className="muted">Add the steps to your next job: update resume, practice interviews, apply to 5 roles a week…</p>}
      {open.map((g) => <Row key={g.id} g={g} />)}
      {done.length > 0 && <details style={{ marginTop: 8 }}><summary className="muted">✓ {done.length} done</summary>{done.map((g) => <Row key={g.id} g={g} />)}</details>}
      <div className="fields" style={{ marginTop: 10 }}>
        <div style={{ gridColumn: 'span 2' }}><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a step…"
          onKeyDown={(e) => { if (e.key === 'Enter' && title.trim()) document.getElementById('add-goal')?.click(); }} /></div>
        <div><input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" /></div>
      </div>
      <p style={{ margin: '8px 0 0' }}><button id="add-goal" className="btn sm" disabled={busy || !title.trim()} onClick={async () => {
        if (await act((s) => s.from('career_goals').insert({ user_id: userId, title: title.trim(), due_date: due || null, position: goals.length }))) { setTitle(''); setDue(''); }
      }}>Add step</button></p>
      <Note msg={msg} />
    </div>
  );
}

export function VisionBoard({ userId, items }) {
  const { act, busy, msg } = useAct();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ kind: 'note', title: '', body: '', url: '', color: 'gold' });
  const [warn, setWarn] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const sorted = [...items].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  async function move(i, dir) {
    const a = sorted[i], b = sorted[i + dir];
    if (!b) return;
    await act(async (s) => {
      const r1 = await s.from('vision_items').update({ position: i + dir }).eq('id', a.id);
      if (r1.error) return r1;
      return s.from('vision_items').update({ position: i }).eq('id', b.id);
    });
  }
  return (
    <div>
      <div className="vision">
        {sorted.map((v, i) => (
          <div key={v.id} className={`vision-card ${v.kind}`} style={{ background: VISION_COLORS[v.color] || VISION_COLORS.gold }}>
            {v.kind === 'image' && v.url && <img src={v.url} alt={v.title || 'Vision board image'} loading="lazy" />}
            {v.kind === 'quote' ? <blockquote>“{v.body || v.title}”{v.body && v.title ? <cite>— {v.title}</cite> : null}</blockquote> : (
              <>
                {v.title && <b>{v.kind === 'link' && v.url ? <a href={v.url} target="_blank" rel="noopener noreferrer">{v.title} ↗</a> : v.title}</b>}
                {v.body && <p>{v.body}</p>}
              </>
            )}
            <div className="vision-tools">
              <button aria-label="Move earlier" disabled={busy || i === 0} onClick={() => move(i, -1)}>◀</button>
              <button aria-label="Move later" disabled={busy || i === sorted.length - 1} onClick={() => move(i, 1)}>▶</button>
              <button aria-label="Remove" disabled={busy} onClick={() => { if (window.confirm('Remove this from your board?')) act((s) => s.from('vision_items').delete().eq('id', v.id)); }}>✕</button>
            </div>
          </div>
        ))}
        {!open && <button className="vision-card add" onClick={() => setOpen(true)}>＋<br />Add to board</button>}
      </div>
      {!sorted.length && !open && <p className="muted">Pin what you are working toward: the job, the paycheck, the home, the people. Notes, pictures, quotes and links.</p>}
      {open && (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="row-actions" role="radiogroup" aria-label="Kind">
            {[['note', '📝 Note'], ['image', '🖼️ Picture'], ['quote', '💬 Quote'], ['link', '🔗 Link']].map(([k, v]) => (
              <button key={k} className={`btn sm ${f.kind === k ? '' : 'ghost'}`} aria-pressed={f.kind === k} onClick={() => setF({ ...f, kind: k })}>{v}</button>
            ))}
          </div>
          <label>{f.kind === 'quote' ? 'Who said it (optional)' : 'Title'}</label><input value={f.title} onChange={set('title')} />
          {f.kind !== 'image' && f.kind !== 'link' && <><label>{f.kind === 'quote' ? 'Quote' : 'Note'}</label><textarea rows={3} value={f.body} onChange={set('body')} /></>}
          {(f.kind === 'image' || f.kind === 'link') && <><label>{f.kind === 'image' ? 'Picture link (must end in a picture, e.g. from Unsplash or Drive)' : 'Link'}</label><input value={f.url} onChange={set('url')} placeholder="https://" /></>}
          <label>Color</label>
          <div className="row-actions">{Object.entries(VISION_COLORS).map(([k, c]) => (
            <button key={k} aria-label={k} aria-pressed={f.color === k} onClick={() => setF({ ...f, color: k })}
              style={{ width: 32, height: 32, borderRadius: '50%', background: c, border: f.color === k ? '3px solid var(--ink)' : '2px solid var(--line)', cursor: 'pointer' }} />
          ))}</div>
          <p className="row-actions">
            <button className="btn" disabled={busy} onClick={async () => {
              if ((f.kind === 'image' || f.kind === 'link') && !/^https:\/\//i.test(f.url.trim())) return setWarn('Add a link that starts with https://');
              if (f.kind !== 'image' && f.kind !== 'link' && !f.body.trim() && !f.title.trim()) return setWarn('Write something first.');
              setWarn('');
              const ok = await act((s) => s.from('vision_items').insert({ user_id: userId, kind: f.kind, title: f.title.trim() || null, body: f.body.trim() || null, url: f.url.trim() || null, color: f.color, position: sorted.length }));
              if (ok) { setF({ kind: f.kind, title: '', body: '', url: '', color: f.color }); setOpen(false); }
            }}>Pin it</button>
            <button className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
          </p>
          <Warn text={warn} />
        </div>
      )}
      <Note msg={msg} />
    </div>
  );
}

export function BookSession({ userId }) {
  const { act, busy, msg } = useAct();
  const [topic, setTopic] = useState('');
  const [times, setTimes] = useState('');
  const [warn, setWarn] = useState('');
  return (
    <details>
      <summary className="btn sm">Book a coaching session</summary>
      <div style={{ marginTop: 10 }}>
        <label>What do you want to work on?</label>
        <select value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="">Choose…</option>
          {['Resume review', 'Mock interview', 'Career plan', 'Job search strategy', 'LinkedIn profile', 'Salary and offer', 'Other'].map((x) => <option key={x}>{x}</option>)}
        </select>
        <label>When are you free?</label>
        <input value={times} onChange={(e) => setTimes(e.target.value)} placeholder="e.g. Weekday evenings after 6pm, Saturday morning" />
        <p><button className="btn sm" disabled={busy} onClick={async () => {
          if (!topic) return setWarn('Choose a topic.');
          setWarn('');
          if (await act((s) => s.rpc('car_book_session', { p_user: userId, p_topic: topic, p_times: times }), 'Request sent. Your consultant will confirm a time.')) { setTopic(''); setTimes(''); }
        }}>Send request</button></p>
        <Warn text={warn} />
      </div>
      <Note msg={msg} />
    </details>
  );
}

export function SessionActions({ s: sess, manage }) {
  const { act, busy, msg } = useAct();
  const [when, setWhen] = useState('');
  const [link, setLink] = useState(sess.meet_link || '');
  const [notes, setNotes] = useState('');
  const [warn, setWarn] = useState('');
  const go = (status, ok) => {
    if (!httpsOk(link)) return setWarn('The meeting link must start with https://');
    setWarn('');
    return act((s) => s.rpc('car_update_session', { p_id: sess.id, p_status: status, p_when: when ? new Date(when).toISOString() : null, p_link: link, p_notes: notes }), ok);
  };
  if (!manage) {
    return ['requested', 'confirmed'].includes(sess.status)
      ? <span><button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm('Cancel this session?')) act((s) => s.rpc('car_update_session', { p_id: sess.id, p_status: 'cancelled', p_when: null, p_link: null, p_notes: null }), 'Cancelled.'); }}>Cancel</button><Note msg={msg} /></span>
      : null;
  }
  if (['done', 'cancelled'].includes(sess.status)) return null;
  return (
    <details style={{ marginTop: 6 }}>
      <summary className="btn ghost sm">Manage</summary>
      <div style={{ marginTop: 8 }}>
        <div className="fields">
          <div><label>Date & time</label><input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
          <div><label>Meeting link</label><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://meet.google.com/…" /></div>
        </div>
        <label>Notes for the member</label><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Shared with the member when you mark the session done." />
        <p className="row-actions">
          <button className="btn sm" disabled={busy} onClick={() => { if (!when && !sess.scheduled_for) return setWarn('Pick a date and time first.'); go('confirmed', 'Confirmed. The member was notified.'); }}>Confirm</button>
          <button className="btn sm" disabled={busy} onClick={() => go('done', 'Marked done.')}>Mark done</button>
          <button className="btn ghost sm" disabled={busy} onClick={() => go('cancelled', 'Cancelled.')}>Cancel session</button>
        </p>
        <Warn text={warn} /><Note msg={msg} />
      </div>
    </details>
  );
}

export function AddApplication({ userId }) {
  const { act, busy, msg } = useAct();
  const blank = { company: '', role: '', url: '', location: '', status: 'saved', applied_on: '', next_action: '', next_action_date: '' };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [warn, setWarn] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (!open) return <button className="btn sm" onClick={() => setOpen(true)}>+ Add a job</button>;
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <div className="fields">
        <div><label>Company *</label><input value={f.company} onChange={set('company')} /></div>
        <div><label>Role *</label><input value={f.role} onChange={set('role')} /></div>
      </div>
      <div className="fields">
        <div><label>Job posting link</label><input value={f.url} onChange={set('url')} placeholder="https://" /></div>
        <div><label>Location</label><input value={f.location} onChange={set('location')} placeholder="City or Remote" /></div>
      </div>
      <div className="fields">
        <div><label>Status</label><select value={f.status} onChange={set('status')}>{Object.entries(APP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label>Applied on</label><input type="date" value={f.applied_on} onChange={set('applied_on')} /></div>
      </div>
      <div className="fields">
        <div><label>Next action</label><input value={f.next_action} onChange={set('next_action')} placeholder="e.g. Follow up with recruiter" /></div>
        <div><label>By</label><input type="date" value={f.next_action_date} onChange={set('next_action_date')} /></div>
      </div>
      <p className="row-actions">
        <button className="btn sm" disabled={busy} onClick={async () => {
          if (!f.company.trim() || !f.role.trim()) return setWarn('Add the company and the role.');
          if (!httpsOk(f.url)) return setWarn('The link must start with https://');
          setWarn('');
          const row = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v]));
          if (row.status === 'applied' && !row.applied_on) row.applied_on = new Date().toISOString().slice(0, 10);
          if (await act((s) => s.from('job_applications').insert({ ...row, user_id: userId }), 'Added.')) { setF(blank); setOpen(false); }
        }}>Save job</button>
        <button className="btn ghost sm" onClick={() => setOpen(false)}>Cancel</button>
      </p>
      <Warn text={warn} /><Note msg={msg} />
    </div>
  );
}

export function AppStatus({ app }) {
  const { act, busy, msg } = useAct();
  return (
    <span>
      <select aria-label={`Status for ${app.company}`} value={app.status} disabled={busy} style={{ width: 'auto', padding: '4px 8px' }}
        onChange={(e) => {
          const patch = { status: e.target.value };
          if (e.target.value === 'applied' && !app.applied_on) patch.applied_on = new Date().toISOString().slice(0, 10);
          act((s) => s.from('job_applications').update(patch).eq('id', app.id));
        }}>
        {Object.entries(APP_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <button className="btn ghost sm" aria-label={`Remove ${app.company}`} style={{ marginLeft: 6 }} disabled={busy}
        onClick={() => { if (window.confirm(`Remove ${app.company} — ${app.role}?`)) act((s) => s.from('job_applications').delete().eq('id', app.id)); }}>✕</button>
      <Note msg={msg} />
    </span>
  );
}

