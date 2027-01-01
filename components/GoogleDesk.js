'use client';
// Google Docs, Sheets, Forms, Slides and Drive folders opened and edited inside the portal, sorted by department.
import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const KINDS = [['all', 'Everything'], ['doc', 'Docs'], ['sheet', 'Sheets'], ['form', 'Forms'], ['slides', 'Slides'], ['folder', 'Drive']];
const NEW = [['doc', 'Doc', 'https://docs.new'], ['sheet', 'Sheet', 'https://sheets.new'], ['form', 'Form', 'https://forms.new'], ['slides', 'Slides', 'https://slides.new']];
const kindOf = (u) => (/\/document\//.test(u) ? 'doc' : /\/spreadsheets\//.test(u) ? 'sheet' : /\/forms\//.test(u) ? 'form' : /\/presentation\//.test(u) ? 'slides' : /\/folders\//.test(u) ? 'folder' : null);
function frame(f) {
  const id = (f.url.match(/\/(?:d|folders)\/(?:e\/)?([\w-]{15,})/) || [])[1];
  if (f.kind === 'folder') return `https://drive.google.com/embeddedfolderview?id=${id}#list`;
  if (f.kind === 'form') return f.url.replace(/\/(edit|viewform).*$/, '') + '/viewform?embedded=true';
  return `${f.url.split(/[?#]/)[0].replace(/\/(edit|view|preview)$/, '')}/edit`;
}

// One file, with all of Google's own menus and tools, plus our bar above it.
function Pane({ x, desk, onRemove, onClose }) {
  const ref = useRef(null);
  const [form, setForm] = useState(false);
  const src = x.kind === 'form' && form ? `${x.url.split(/[?#]/)[0].replace(/\/(edit|viewform)$/, '')}/edit` : frame(x);
  return (
    <div className="gdesk-pane" ref={ref}>
      <div className="station-bar"><strong>{x.title}</strong><span className="row-actions">
        {x.kind === 'form' && <button type="button" className="btn ghost sm" onClick={() => setForm(!form)}>{form ? 'See the form' : 'Edit questions'}</button>}
        <button type="button" className="btn ghost sm" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : ref.current?.requestFullscreen?.())}>Full screen</button>
        <a className="btn ghost sm" href={x.url} target="_blank" rel="noopener noreferrer">Open in Google</a>
        {desk && <button type="button" className="btn ghost sm" onClick={() => onRemove(x)}>Take off list</button>}
        <button type="button" className="btn ghost sm" onClick={onClose} aria-label={`Close ${x.title}`}>Close</button></span></div>
      <div className="station-frame"><iframe key={src} src={src} title={x.title} allow="clipboard-read; clipboard-write; fullscreen" allowFullScreen /></div>
    </div>
  );
}
const TOOLS = [['/handover/new', '🔁 Handover'], ['/workload', '⏱ My timer'], ['/claude', '✨ Claude'], ['/messages', '💬 Messages'], ['/cafe#rooms', '☕ Team rooms'], ['/pathways', '🛠 Pathways']];

export default function GoogleDesk({ files, departments, desk, full }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [kind, setKind] = useState('all');
  const [dep, setDep] = useState('');
  const [open, setOpen] = useState(null);
  const [beside, setBeside] = useState(null);
  const [list, setList] = useState(true);
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ title: '', url: '', department: '', leaders_only: false });
  const [msg, setMsg] = useState('');
  const shown = files.filter((x) => (kind === 'all' || x.kind === kind) && (!dep || x.department === dep));
  const groups = [...new Set(shown.map((x) => x.department || 'General'))].sort();
  async function save(e) {
    e.preventDefault();
    const url = f.url.trim(), k = kindOf(url);
    if (!f.title.trim() || !/^https:\/\/(docs|drive)\.google\.com\//.test(url) || !k) return setMsg('Add a title and paste the link to a Google Doc, Sheet, Form, Slides or Drive folder.');
    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase.from('cvn_files').insert({ title: f.title.trim(), url, kind: k, department: f.department || null, leaders_only: f.leaders_only, created_by: user.id });
    if (error) return setMsg(error.code === '23505' ? 'That file is already here.' : error.message);
    setMsg('Added.'); setF({ title: '', url: '', department: '', leaders_only: false }); setAdd(false); router.refresh();
  }
  async function remove(x) {
    if (!window.confirm(`Take “${x.title}” off this list? The file stays in Google.`)) return;
    const { error } = await supabase.from('cvn_files').delete().eq('id', x.id); setMsg(error ? error.message : 'Taken off the list.'); setOpen(null); setBeside(null); router.refresh();
  }
  return (
    <section className={`card gdesk ${full ? 'full' : ''}`} id="google">
      <nav className="desk-tools" aria-label="Work tools">{TOOLS.map(([h, n]) => <a key={h} href={h}>{n}</a>)}</nav>
      <div className="gdesk-top"><h2>Google desk</h2><span className="row-actions">{NEW.map(([k, n, u]) => <a key={k} className="btn ghost sm" href={u} target="_blank" rel="noopener noreferrer">New {n}</a>)}<button type="button" className="btn sm" onClick={() => setAdd(!add)}>Add a file</button></span></div>
      {add && (
        <form onSubmit={save}>
          <div className="fields"><div><label htmlFor="gt">Title</label><input id="gt" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={200} /></div><div><label htmlFor="gu">Google link</label><input id="gu" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://docs.google.com/…" /></div>
            <div><label htmlFor="gd">Department</label><select id="gd" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })}><option value="">General</option>{departments.map((d) => <option key={d}>{d}</option>)}</select></div></div>
          {desk && <label className="choice"><input type="checkbox" checked={f.leaders_only} onChange={(e) => setF({ ...f, leaders_only: e.target.checked })} /><span>Show to leadership only</span></label>}
          <p><button className="btn">Add it</button></p>
        </form>
      )}
      {msg && <p role="status">{msg}</p>}
      <div className="station-tabs" role="tablist" aria-label="Department">{['', ...departments].map((d) => <button key={d} type="button" role="tab" aria-selected={dep === d} onClick={() => setDep(d)}>{d || 'All departments'}</button>)}</div>
      <div className="chips" role="group" aria-label="File type">{KINDS.map(([k, n]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{n}</button>)}
        {open && <button type="button" aria-pressed={!list} onClick={() => setList(!list)}>{list ? 'Hide the list' : 'Show the list'}</button>}</div>
      <div className={`gdesk-body ${list || !open ? '' : 'wide'}`}>
        {(list || !open) && <div className="gdesk-list">
          {!shown.length && <p className="muted">{dep ? `No files for ${dep} yet.` : 'No files here yet.'} Press “Add a file” and paste its Google link.</p>}
          {groups.map((g) => <div key={g}><h3>{g}</h3><ul>{shown.filter((x) => (x.department || 'General') === g).map((x) => <li key={x.id} className="gdesk-item"><button type="button" aria-pressed={open?.id === x.id || beside?.id === x.id} onClick={() => setOpen(x)}><b>{x.title}</b><small>{KINDS.find(([k]) => k === x.kind)[1].replace(/s$/, '')}{x.leaders_only ? ' · Leadership only' : ''}</small></button>
            {open && open.id !== x.id && <button type="button" className="beside" aria-label={`Open ${x.title} beside ${open.title}`} title="Open beside" onClick={() => setBeside(x)}>⧉</button>}</li>)}</ul></div>)}
        </div>}
        <div className={`gdesk-view ${beside && open ? 'two' : ''}`}>
          {open ? <>
            <Pane key={open.id} x={open} desk={desk} onRemove={remove} onClose={() => { setOpen(beside); setBeside(null); }} />
            {beside && beside.id !== open.id && <Pane key={beside.id} x={beside} desk={desk} onRemove={remove} onClose={() => setBeside(null)} />}
            <p className="muted gdesk-tip">Sign in to the Google account that owns or shares the file. If a file stays blank or asks you to sign in, your browser is blocking Google inside other sites: use Open in Google.</p>
          </> : <p className="gdesk-empty">Pick a file to work on it here.</p>}
        </div>
      </div>
    </section>
  );
}
