'use client';
// A checklist grouped by section. Daily, weekly and monthly items clear themselves when the next period starts.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const CADENCE = [['once', 'One time'], ['daily', 'Every day'], ['weekly', 'Every week'], ['monthly', 'Every month']];
const ask = (list, x) => `/claude?ask=${encodeURIComponent(list === 'handbooks'
  ? `Help me with the ${x.section} handbook for ConVo Neighborhood. Step: ${x.title}. ${x.detail || ''} Ask me up to three questions first, then write it.`
  : `Help me with this ${list === 'desk' ? 'Owner and Admin' : 'marketing'} task for ConVo Neighborhood: ${x.title}. ${x.detail || ''}`)}`;

export default function Checklist({ list, items }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [rows, setRows] = useState(items);
  const [msg, setMsg] = useState('');
  const [add, setAdd] = useState(false);
  const sections = [...new Set(rows.map((x) => x.section))];
  const [f, setF] = useState({ section: sections[0] || '', title: '', detail: '', cadence: 'once' });
  const done = rows.filter((x) => x.done).length;

  async function tick(x, on) {
    setMsg('');
    setRows((r) => r.map((y) => (y.id === x.id ? { ...y, done: on, done_name: null, done_at: null } : y)));
    const { error } = await supabase.rpc('check_set', { p_item: x.id, p_done: on });
    if (error) { setRows((r) => r.map((y) => (y.id === x.id ? x : y))); setMsg('That did not save. Try again.'); }
  }
  async function save(e) {
    e.preventDefault();
    if (!f.section.trim() || !f.title.trim()) return setMsg('Add a section and a task.');
    const row = { list, section: f.section.trim(), title: f.title.trim(), detail: f.detail.trim() || null, cadence: f.cadence, position: 900 };
    const { data, error } = await supabase.from('check_items').insert(row).select('id').single();
    if (error) return setMsg(error.code === '23505' ? 'That task is already in this section.' : error.message);
    setRows((r) => [...r, { ...row, id: data.id, done: false }]); setF({ ...f, title: '', detail: '' }); setAdd(false); setMsg('Task added.'); router.refresh();
  }
  async function remove(x) {
    if (!window.confirm(`Remove “${x.title}” from ${x.section}?`)) return;
    const { error } = await supabase.from('check_items').update({ active: false }).eq('id', x.id);
    if (error) return setMsg(error.message);
    setRows((r) => r.filter((y) => y.id !== x.id)); setMsg('Task removed.');
  }

  return (
    <>
      <div className="card">
        <div className="gdesk-top"><p style={{ margin: 0 }}><b>{done} of {rows.length}</b> checked off</p><button type="button" className="btn sm" onClick={() => setAdd(!add)} aria-expanded={add}>Add a task</button></div>
        <div className="bar" style={{ marginTop: 10 }}><span style={{ width: `${rows.length ? (100 * done) / rows.length : 0}%` }} /></div>
        {add && (
          <form onSubmit={save}>
            <div className="fields">
              <div><label htmlFor="cs">Section</label><input id="cs" list="cs-list" value={f.section} maxLength={80} onChange={(e) => setF({ ...f, section: e.target.value })} /><datalist id="cs-list">{sections.map((s) => <option key={s} value={s} />)}</datalist></div>
              <div><label htmlFor="ct">Task</label><input id="ct" value={f.title} maxLength={200} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
              <div><label htmlFor="cc">How often</label><select id="cc" value={f.cadence} onChange={(e) => setF({ ...f, cadence: e.target.value })}>{CADENCE.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
            </div>
            <label htmlFor="cd">Details</label><input id="cd" value={f.detail} maxLength={600} onChange={(e) => setF({ ...f, detail: e.target.value })} />
            <p><button className="btn">Save task</button></p>
          </form>
        )}
        <p role="status" style={{ margin: msg ? '10px 0 0' : 0 }}>{msg}</p>
      </div>
      {sections.map((s) => {
        const mine = rows.filter((x) => x.section === s);
        return (
          <section className="card" key={s}>
            <h2>{s} <span className="muted" style={{ font: '600 .95rem var(--font-body)' }}>{mine.filter((x) => x.done).length} of {mine.length}</span></h2>
            {mine.map((x) => (
              <div className="check-row" key={x.id}>
                <label className="choice"><input type="checkbox" checked={x.done} onChange={(e) => tick(x, e.target.checked)} /><span><b>{x.title}</b>{x.detail && <><br /><span className="muted">{x.detail}</span></>}{x.done && x.done_name && <><br /><small className="muted">Checked off by {x.done_name}, {new Date(x.done_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Chicago' })}</small></>}</span></label>
                <span className="row-actions"><a className="btn ghost sm" href={ask(list, x)}>Build with Claude</a><button type="button" className="btn ghost sm" onClick={() => remove(x)} aria-label={`Remove ${x.title}`}>Remove</button></span>
              </div>
            ))}
          </section>
        );
      })}
    </>
  );
}
