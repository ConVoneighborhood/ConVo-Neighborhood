'use client';
// Career and personal goals. Private unless the owner shares one with their supervisor.
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const AREAS = [['career', 'Career goals'], ['personal', 'Personal goals']];
const BLANK = { area: 'career', title: '', detail: '', due_date: '', shared: false };
const day = (d) => new Date(String(d).length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export default function Goals({ goals }) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState(goals);
  const [form, setForm] = useState(null); // a goal being added (no id) or edited
  const [msg, setMsg] = useState('');
  const today = new Date().toLocaleDateString('en-CA');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function tick(g, done) {
    setMsg(''); setRows((r) => r.map((x) => (x.id === g.id ? { ...x, done, done_at: done ? new Date().toISOString() : null } : x)));
    const { error } = await supabase.from('my_goals').update({ done }).eq('id', g.id);
    if (error) { setRows((r) => r.map((x) => (x.id === g.id ? g : x))); setMsg('That did not save. Try again.'); }
  }
  async function save(e) {
    e.preventDefault();
    if (!form.title.trim()) return setMsg('Write the goal first.');
    const row = { area: form.area, title: form.title.trim(), detail: form.detail?.trim() || null, due_date: form.due_date || null, shared: form.shared };
    const q = form.id ? supabase.from('my_goals').update(row).eq('id', form.id) : supabase.from('my_goals').insert(row);
    const { data, error } = await q.select('*').single();
    if (error) return setMsg('That did not save. Try again.');
    setRows((r) => (form.id ? r.map((x) => (x.id === data.id ? data : x)) : [...r, data])); setMsg(form.id ? 'Goal updated.' : 'Goal added.'); setForm(null);
  }
  async function remove(g) {
    if (!window.confirm(`Delete “${g.title}”? This can’t be undone.`)) return;
    const { error } = await supabase.from('my_goals').delete().eq('id', g.id);
    if (error) return setMsg('That did not delete.');
    setRows((r) => r.filter((x) => x.id !== g.id)); setMsg('Goal deleted.');
  }
  const done = rows.filter((g) => g.done).length;
  return (
    <>
      <div className="card">
        <div className="gdesk-top"><p style={{ margin: 0 }}>{rows.length ? <><b>{done} of {rows.length}</b> reached</> : 'Add your first goal, for work or for yourself.'}</p><button type="button" className="btn sm" onClick={() => setForm(form ? null : BLANK)} aria-expanded={!!form}>{form ? 'Close' : 'Add a goal'}</button></div>
        {rows.length > 0 && <div className="bar" style={{ marginTop: 10 }}><span style={{ width: `${(100 * done) / rows.length}%` }} /></div>}
        {form && (
          <form onSubmit={save}>
            <div className="fields">
              <div><label htmlFor="gt">Goal</label><input id="gt" value={form.title} maxLength={200} onChange={set('title')} autoFocus /></div>
              <div><label htmlFor="ga">Type</label><select id="ga" value={form.area} onChange={set('area')}><option value="career">Career</option><option value="personal">Personal</option></select></div>
              <div><label htmlFor="gd">Target date</label><input id="gd" type="date" value={form.due_date || ''} onChange={set('due_date')} /></div>
            </div>
            <label htmlFor="gn">Next step or notes</label><textarea id="gn" rows={2} value={form.detail || ''} maxLength={1000} onChange={set('detail')} />
            <label className="choice"><input type="checkbox" checked={form.shared} onChange={set('shared')} /><span>Share this goal with my supervisor</span></label>
            <p><button className="btn">Save goal</button></p>
          </form>
        )}
        <p role="status" style={{ margin: msg ? '10px 0 0' : 0 }}>{msg}</p>
      </div>
      {AREAS.map(([k, name]) => {
        const list = rows.filter((g) => g.area === k).sort((a, b) => a.done - b.done);
        return list.length > 0 && (
          <section className="card" key={k}>
            <h2>{name}</h2>
            {list.map((g) => (
              <div className="check-row" key={g.id}>
                <label className="choice"><input type="checkbox" checked={g.done} onChange={(e) => tick(g, e.target.checked)} /><span><b>{g.title}</b>{g.detail && <><br /><span className="muted">{g.detail}</span></>}<br /><small className="muted">{g.done ? `Reached ${day(g.done_at)}` : g.due_date ? `${g.due_date < today ? 'Was due' : 'Due'} ${day(g.due_date)}` : 'No date set'}. {g.shared ? 'Shared with your supervisor' : 'Only you can see this'}.</small></span></label>
                <span className="row-actions"><button type="button" className="btn ghost sm" onClick={() => { setForm({ ...BLANK, ...g }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label={`Edit ${g.title}`}>Edit</button><button type="button" className="btn ghost sm" onClick={() => remove(g)} aria-label={`Delete ${g.title}`}>Delete</button></span>
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}

export function SharedGoals({ rows }) {
  const people = [...new Set(rows.map((r) => r.user_id))];
  return (
    <section className="card">
      <h2>Goals shared with me</h2>
      {people.map((p) => {
        const list = rows.filter((r) => r.user_id === p);
        return <div key={p}><h3>{list[0].name} <span className="muted">{list.filter((g) => g.done).length} of {list.length} reached</span></h3><ul>{list.map((g) => <li key={g.id}>{g.done ? '✓ ' : ''}{g.title}{g.due_date ? `, due ${day(g.due_date)}` : ''}{g.detail && <><br /><span className="muted">{g.detail}</span></>}</li>)}</ul></div>;
      })}
    </section>
  );
}
