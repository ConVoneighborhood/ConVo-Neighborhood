'use client';
// Google Docs, Sheets, Forms, Slides and Drive folders opened and edited inside the portal, sorted by department.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const KINDS = [['all', 'Everything'], ['doc', 'Docs'], ['sheet', 'Sheets'], ['form', 'Forms'], ['slides', 'Slides'], ['folder', 'Drive']];
const NEW = [['doc', 'Doc', 'https://docs.new'], ['sheet', 'Sheet', 'https://sheets.new'], ['form', 'Form', 'https://forms.new'], ['slides', 'Slides', 'https://slides.new']];
const kindOf = (u) => (/\/document\//.test(u) ? 'doc' : /\/spreadsheets\//.test(u) ? 'sheet' : /\/forms\//.test(u) ? 'form' : /\/presentation\//.test(u) ? 'slides' : /\/folders\//.test(u) ? 'folder' : null);
function frame(f) {
  const id = (f.url.match(/\/(?:d|folders)\/(?:e\/)?([\w-]{15,})/) || [])[1];
  if (f.kind === 'folder') return `https://drive.google.com/embeddedfolderview?id=${id}#list`;
  if (f.kind === 'form') return f.url.replace(/\/(edit|viewform).*$/, '') + '/viewform?embedded=true';
  return `${f.url.split(/[?#]/)[0].replace(/\/(edit|view|preview)$/, '')}/edit?rm=minimal`;
}

export default function GoogleDesk({ files, departments, desk, full }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [kind, setKind] = useState('all');
  const [dep, setDep] = useState('');
  const [open, setOpen] = useState(null);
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
    const { error } = await supabase.from('cvn_files').delete().eq('id', x.id); setMsg(error ? error.message : 'Taken off the list.'); setOpen(null); router.refresh();
  }
  return (
    <section className={`card gdesk ${full ? 'full' : ''}`} id="google">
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
      <div className="station-tabs" role="tablist" aria-label="File type">{KINDS.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>{n}</button>)}
        <select value={dep} onChange={(e) => setDep(e.target.value)} aria-label="Department"><option value="">All departments</option>{departments.map((d) => <option key={d}>{d}</option>)}</select></div>
      <div className="gdesk-body">
        <div className="gdesk-list">
          {!shown.length && <p className="muted">No files here yet. Add one with its Google link.</p>}
          {groups.map((g) => <div key={g}><h3>{g}</h3><ul>{shown.filter((x) => (x.department || 'General') === g).map((x) => <li key={x.id}><button type="button" aria-pressed={open?.id === x.id} onClick={() => setOpen(x)}><b>{x.title}</b><small>{KINDS.find(([k]) => k === x.kind)[1].replace(/s$/, '')}{x.leaders_only ? ' · Leadership only' : ''}</small></button></li>)}</ul></div>)}
        </div>
        <div className="gdesk-view">
          {open ? (
            <>
              <div className="station-bar"><strong>{open.title}</strong><span className="row-actions"><a className="btn sm" href={open.url} target="_blank" rel="noopener noreferrer">Open in Google</a>{desk && <button type="button" className="btn ghost sm" onClick={() => remove(open)}>Take off list</button>}</span></div>
              <div className="station-frame"><iframe key={open.id} src={frame(open)} title={open.title} allow="clipboard-read; clipboard-write; fullscreen" allowFullScreen /></div>
              <p className="muted">Work here with the Google account that owns or shares the file. On an iPhone, or if it asks you to sign in, use Open in Google.</p>
            </>
          ) : <p className="gdesk-empty">Pick a file to open it here.</p>}
        </div>
      </div>
    </section>
  );
}
