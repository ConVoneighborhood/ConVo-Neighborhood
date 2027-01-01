'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PLATFORMS, STEPS } from '@/lib/pathways';

const linkOf = (s, k) => (k === 'repo' ? s.repo && `https://github.com/ConVoneighborhood/${s.repo}${s.branch ? `/tree/${s.branch}` : ''}` : k === 'vercel' ? s.vercel && `https://vercel.com/con-vo-neighborhood/${s.vercel}` : s.live_url);
const SAY = { repo: 'Open the code on GitHub', vercel: 'Open it on Vercel', live_url: 'Open the live site' };
// Opens beside the portal on a computer, and as a normal tab on a phone.
const beside = (e, url) => { if (window.innerWidth < 1000) return; e.preventDefault(); const w = Math.round(window.screen.availWidth * 0.55); window.open(url, 'cvn-platform', `popup,width=${w},height=${window.screen.availHeight},left=${window.screen.availWidth - w},top=0,noopener`); };
const BLANK = { id: null, site_id: '', title: 'My practice', html: '<h1>Hello, Neighborhood</h1>', css: 'body { font-family: Arial, sans-serif; padding: 24px; }', js: '' };
const STATE = { draft: 'Draft', sent: 'Waiting for review', changes: 'Changes asked for', approved: 'Approved' };
// The page runs in a locked box: no access to the portal, your account or any live site.
const build = (d) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>${d.css.replace(/<\/style/gi, '')}</style>${d.html}<script>['log','error','warn'].forEach(k=>{const o=console[k];console[k]=(...a)=>{parent.postMessage({lab:1,k,t:a.map(x=>typeof x==='object'?JSON.stringify(x):String(x)).join(' ')},'*');o(...a)}});onerror=(m,s,l)=>{parent.postMessage({lab:1,k:'error',t:m},'*')}<\/script><script>${d.js.replace(/<\/script/gi, '<\\/script')}<\/script>`;

function Frame({ d, onLog }) {
  const ref = useRef(null);
  useEffect(() => { const f = (e) => { if (e.source === ref.current?.contentWindow && e.data?.lab) onLog?.(`${e.data.k === 'error' ? 'Error: ' : ''}${e.data.t}`); }; window.addEventListener('message', f); return () => window.removeEventListener('message', f); }, [onLog]);
  return <iframe ref={ref} sandbox="allow-scripts" title="Your page" srcDoc={build(d)} />;
}

function Lab({ first, sites, drafts, act, busy }) {
  const [d, setD] = useState(first);
  const [shown, setShown] = useState(first);
  const [part, setPart] = useState('html');
  const [log, setLog] = useState([]);
  const add = useMemo(() => (t) => setLog((l) => [...l.slice(-40), t]), []);
  const run = () => { setLog([]); setShown({ ...d, n: (shown.n || 0) + 1 }); };
  useEffect(() => { const t = setTimeout(() => { setLog([]); setShown((s) => ({ ...d, n: s.n })); }, 700); return () => clearTimeout(t); }, [d]);
  const save = async (send) => {
    if (!d.title.trim()) return;
    if (send && !window.confirm('Send this for review? The Owner and Admin Executives will see it.')) return;
    const id = await act((s) => s.rpc('path_save', { p_id: d.id, p_site: d.site_id || '', p_title: d.title, p_html: d.html, p_css: d.css, p_js: d.js, p_send: send }), send ? 'Sent for review.' : 'Saved.');
    if (id) setD((x) => ({ ...x, id }));
  };
  const load = (x) => { setD(x); setShown(x); setLog([]); };
  return (
    <>
      <div className="card">
        <p>Type on one side and watch the page on the other. Nothing here can touch a live site, so try anything.</p>
        <div className="fields"><div><label htmlFor="lt">Name your work</label><input id="lt" maxLength={120} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></div>
          <div><label htmlFor="ls">Which site is it for?</label><select id="ls" value={d.site_id || ''} onChange={(e) => setD({ ...d, site_id: e.target.value })}><option value="">Just practice</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div></div>
        <div className="chips" role="group" aria-label="Code" style={{ margin: '12px 0' }}>{[['html', 'HTML: the content'], ['css', 'CSS: the look'], ['js', 'JavaScript: the action']].map(([k, n]) => <button key={k} type="button" aria-pressed={part === k} onClick={() => setPart(k)}>{n}</button>)}</div>
        <div className="lab">
          <textarea aria-label={`${part} code`} spellCheck={false} autoCapitalize="off" autoCorrect="off" maxLength={60000} value={d[part]} onChange={(e) => setD({ ...d, [part]: e.target.value })} />
          <div><Frame key={shown.n || 0} d={shown} onLog={add} /></div>
        </div>
        {log.length > 0 && <pre className="lab-log" aria-label="Messages from your code">{log.join('\n')}</pre>}
        <p className="row-actions" style={{ marginTop: 12 }}><button type="button" className="btn" disabled={busy} onClick={() => save(true)}>Send for review</button><button type="button" className="btn ghost" disabled={busy} onClick={() => save(false)}>Save draft</button><button type="button" className="btn ghost" onClick={run}>Run again</button><button type="button" className="btn ghost" onClick={() => load({ ...BLANK })}>Start new</button></p>
      </div>
      {drafts.length > 0 && <div className="card"><h2>My work</h2>{drafts.map((x) => <div key={x.id} className="file-row"><span><b>{x.title}</b> <span className={`pill ${x.status === 'approved' ? 'ok' : x.status === 'draft' ? '' : 'wait'}`}>{STATE[x.status]}</span>{x.review && <span className="muted"> “{x.review}”</span>}</span>
        <span className="row-actions"><button type="button" className="btn ghost sm" onClick={() => { load({ ...x, site_id: x.site_id || '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Open</button><button type="button" className="btn ghost sm" disabled={busy} onClick={() => window.confirm(`Delete “${x.title}”?`) && act((s) => s.rpc('path_delete', { p_id: x.id }), 'Deleted.')}>Delete</button></span></div>)}</div>}
    </>
  );
}

function Review({ x, who, site, act, busy }) {
  const [note, setNote] = useState('');
  return (
    <div className="card"><h3>{x.title}</h3><p className="muted">{who || 'A Resident'}{site ? ` · for ${site}` : ' · practice'}</p>
      <div className="lab"><Frame d={x} /><details><summary>See the code</summary><pre className="lab-log" style={{ maxHeight: 320 }}>{`${x.html}\n\n/* CSS */\n${x.css}\n\n// JavaScript\n${x.js}`}</pre></details></div>
      <label htmlFor={`n${x.id}`}>Note back to them</label><input id={`n${x.id}`} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="row-actions"><button type="button" className="btn" disabled={busy} onClick={() => act((s) => s.rpc('path_review', { p_id: x.id, p_ok: true, p_note: note }), 'Approved.')}>Approve</button><button type="button" className="btn ghost" disabled={busy || !note.trim()} onClick={() => act((s) => s.rpc('path_review', { p_id: x.id, p_ok: false, p_note: note }), 'Sent back.')}>Ask for changes</button></p>
    </div>
  );
}

export default function Pathways({ sites, done, drafts, me, desk, names, start }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [tab, setTab] = useState(['steps', 'practice', 'platforms', 'review'].includes(start.tab) && (start.tab !== 'review' || desk) ? start.tab : 'steps');
  const [site, setSite] = useState(sites.find((s) => s.id === start.site)?.id || '');
  const [lab, setLab] = useState({ ...BLANK, n: 0 });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const s = sites.find((x) => x.id === site), has = (id, step) => done.some((d) => d.site_id === id && d.step === step), count = (id) => STEPS.filter((x) => has(id, x.id)).length;
  const queue = desk ? drafts.filter((d) => d.status === 'sent') : [];
  async function act(fn, ok) {
    setBusy(true); setMsg(''); const { data, error } = await fn(supabase); setBusy(false);
    setMsg(error ? error.message : ok || ''); if (!error) router.refresh(); return error ? null : data || true;
  }
  const tick = (step, on) => act((c) => (on ? c.from('path_done').insert({ site_id: site, step }) : c.from('path_done').delete().eq('user_id', me).eq('site_id', site).eq('step', step)));
  const practice = (x) => { setLab({ ...BLANK, ...x, id: null, site_id: site, n: lab.n + 1 }); setTab('practice'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  return (
    <>
      <div className="station-tabs" role="tablist" aria-label="Pathways">{[['steps', 'The pathway'], ['practice', 'Practice space'], ['platforms', 'Platforms'], ...(desk ? [['review', `Review${queue.length ? ` (${queue.length})` : ''}`]] : [])].map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
      {msg && <p role="status"><b>{msg}</b></p>}
      {tab === 'steps' && !s && <>
        <h2>Choose a site</h2>
        <div className="path-sites">{sites.map((x) => <div key={x.id} className="card path-site"><h3>{x.name}</h3>{x.notes && <p className="muted">{x.notes}</p>}<div className="bar"><span style={{ width: `${(100 * count(x.id)) / STEPS.length}%` }} /></div><p className="muted">{count(x.id)} of {STEPS.length} steps</p>
          <span className="row-actions"><button type="button" className="btn sm" onClick={() => setSite(x.id)}>{count(x.id) ? 'Keep going' : 'Start'}</button>{x.live_url && <a className="btn ghost sm" href={x.live_url} target="_blank" rel="noopener noreferrer">Live site</a>}</span></div>)}</div>
        {!sites.length && <p className="muted">No sites are listed yet.</p>}
      </>}
      {tab === 'steps' && s && <>
        <div className="work-top"><h2>{s.name}</h2><button type="button" className="btn ghost sm" onClick={() => setSite('')}>All sites</button></div>
        <p className="row-actions">{['live_url', 'repo', 'vercel'].map((k) => linkOf(s, k) && <a key={k} className="btn ghost sm" href={linkOf(s, k)} target="_blank" rel="noopener noreferrer" onClick={(e) => beside(e, linkOf(s, k))}>{SAY[k]}</a>)}</p>
        <div className="path-steps">{STEPS.map((x, i) => { const ok = has(s.id, x.id), to = x.site && linkOf(s, x.site); return (
          <details key={x.id} className={`path-step ${ok ? 'done' : ''}`} open={!ok && STEPS.findIndex((y) => !has(s.id, y.id)) === i}>
            <summary><i>{ok ? '✓' : i + 1}</i>{x.name}</summary>
            <div className="path-in"><p>{x.why}</p><ol>{x.do.map((t) => <li key={t}>{t}</li>)}</ol>
              {x.code && <pre>{x.code}</pre>}
              {x.site && !to && <p className="muted">{x.site === 'repo' ? 'This site’s code is not on our GitHub list yet. Ask the Owner where it lives.' : 'This address is not listed yet.'}</p>}
              <p className="row-actions">{x.lab && <button type="button" className="btn" onClick={() => practice(x.lab)}>Practice this</button>}{to && <a className="btn ghost" href={to} target="_blank" rel="noopener noreferrer" onClick={(e) => beside(e, to)}>{SAY[x.site]}</a>}{(x.open || []).map(([h, n]) => <a key={h} className="btn ghost" href={h}>{n}</a>)}
                <button type="button" className={ok ? 'btn ghost' : 'btn gold'} disabled={busy} onClick={() => tick(x.id, !ok)}>{ok ? 'Undo' : 'I did this step'}</button></p></div>
          </details>); })}</div>
      </>}
      {tab === 'practice' && <Lab key={lab.n} first={lab} sites={sites} drafts={drafts.filter((d) => d.user_id === me)} act={act} busy={busy} />}
      {tab === 'platforms' && <><p>Each one opens in its own window beside the portal, because these companies do not allow their sites to run inside another page. Sign in with your own account or the one the Owner gave you.</p>
        <div className="plat">{PLATFORMS.map(([n, u, t]) => <div key={n} className="card"><h3>{n}</h3><p className="muted">{t}</p><a className="btn sm" href={u} target="_blank" rel="noopener noreferrer" onClick={(e) => beside(e, u)}>Open beside</a></div>)}</div></>}
      {tab === 'review' && desk && (queue.length ? queue.map((x) => <Review key={x.id} x={x} who={names[x.user_id]} site={sites.find((y) => y.id === x.site_id)?.name} act={act} busy={busy} />) : <div className="card"><p>Nothing is waiting for review.</p></div>)}
    </>
  );
}
