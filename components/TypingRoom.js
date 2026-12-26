'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { uploadFiles } from '@/components/Presenter';
import { PASSAGES, score } from '@/lib/typing';

const day = (d) => new Date(String(d).length === 10 ? `${d}T12:00:00` : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const STATUS = { submitted: ['wait', 'Waiting for review'], approved: ['ok', 'Approved'], returned: ['bad', 'Needs another look'] };

export function TypingTest({ results }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [length, setLength] = useState(60);
  const [n, setN] = useState(0);
  const [typed, setTyped] = useState('');
  const [start, setStart] = useState(null);
  const [now, setNow] = useState(0);
  const [last, setLast] = useState(null);
  const [msg, setMsg] = useState('');
  const box = useRef(null);
  const text = useMemo(() => Array.from({ length: PASSAGES.length }, (_, i) => PASSAGES[(n + i) % PASSAGES.length]).join(' '), [n]);
  const left = start ? Math.max(0, length - Math.floor((now - start) / 1000)) : length;
  const over = !!last;

  useEffect(() => {
    if (!start || over) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [start, over]);
  useEffect(() => { if (start && !over && now - start >= length * 1000) finish(); }, [now]); // eslint-disable-line react-hooks/exhaustive-deps

  async function finish() {
    const r = score(text, typed, length);
    setLast(r);
    if (typed.length < 20) return setMsg('Too short to save. Try again when you are ready.');
    const { error } = await supabase.from('typing_results').insert({ ...r, seconds: length });
    setMsg(error ? 'Your score did not save.' : 'Score saved.'); if (!error) router.refresh();
  }
  function type(e) {
    if (over) return;
    if (!start) { const t = Date.now(); setStart(t); setNow(t); }
    setTyped(e.target.value.slice(0, text.length));
  }
  function again(len = length) { setLength(len); setN((n + 1) % PASSAGES.length); setTyped(''); setStart(null); setLast(null); setMsg(''); setTimeout(() => box.current?.focus(), 0); }

  // Show a window of the text around the cursor so the line being typed is always visible.
  const from = Math.max(0, text.lastIndexOf(' ', Math.max(0, typed.length - 90)) + 1);
  const view = text.slice(from, from + 420);
  const best = results.reduce((a, r) => Math.max(a, r.wpm), 0);
  return (
    <section className="card" id="practice">
      <div className="gdesk-top"><h2>Practice</h2><label className="type-length">Length <select value={length} onChange={(e) => again(Number(e.target.value))} disabled={!!start && !over}><option value={60}>1 minute</option><option value={180}>3 minutes</option><option value={300}>5 minutes</option></select></label></div>
      <p className="type-text" aria-label="Text to type">{[...view].map((c, i) => { const k = from + i; return <span key={k} className={k < typed.length ? (typed[k] === c ? 'hit' : 'miss') : k === typed.length ? 'next' : ''}>{c}</span>; })}</p>
      <label htmlFor="type-box">Type the text here. The clock starts with your first letter.</label>
      <textarea id="type-box" ref={box} value={typed} onChange={type} onPaste={(e) => e.preventDefault()} disabled={over} spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="off" />
      <div className="type-foot">
        <span><b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b> left</span>
        {last && <span role="status"><b>{last.wpm}</b> words a minute, <b>{last.accuracy}%</b> accuracy. {msg}</span>}
        <button type="button" className={`btn sm ${over ? '' : 'ghost'}`} onClick={() => again()}>{over ? 'Try again' : 'Start over'}</button>
      </div>
      {results.length > 0 && <p className="muted" style={{ margin: '12px 0 0' }}>Best: {best} words a minute. Last score: {results[0].wpm} words a minute at {results[0].accuracy}% on {day(results[0].created_at)}.</p>}
    </section>
  );
}

export function Accounts({ platforms, accounts }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [names, setNames] = useState(Object.fromEntries(accounts.map((a) => [a.platform_id, a.username])));
  const [saved, setSaved] = useState(names);
  const [msg, setMsg] = useState({});
  async function save(p) {
    const username = (names[p.id] || '').trim();
    const q = username ? supabase.from('typing_accounts').upsert({ platform_id: p.id, username }, { onConflict: 'user_id,platform_id' }) : supabase.from('typing_accounts').delete().eq('platform_id', p.id).eq('user_id', (await supabase.auth.getUser()).data.user.id);
    const { error } = await q;
    setMsg({ [p.id]: error ? 'That did not save.' : 'Saved.' }); if (!error) { setSaved({ ...saved, [p.id]: username }); router.refresh(); }
  }
  return (
    <section className="card" id="sites">
      <h2>Free typing sites</h2>
      <p>Create your own account on a site, then save your username here. Never enter a password on this page.</p>
      {platforms.map((p) => (
        <div className="type-site" key={p.id}>
          <div><a href={p.url} target="_blank" rel="noopener noreferrer"><b>{p.name}</b></a><br /><span className="muted">{[p.best_for, p.cost].filter(Boolean).join('. ')}.{p.certificate ? ` Certificate: ${p.certificate}.` : ''}{p.notes ? ` ${p.notes}` : ''}</span></div>
          <form onSubmit={(e) => { e.preventDefault(); save(p); }}>
            <input aria-label={`Your ${p.name} username`} placeholder="Your username" maxLength={120} value={names[p.id] || ''} onChange={(e) => setNames({ ...names, [p.id]: e.target.value })} />
            <button className="btn sm" disabled={(names[p.id] || '').trim() === (saved[p.id] || '')}>Save</button>
            <small role="status">{msg[p.id]}</small>
          </form>
        </div>
      ))}
    </section>
  );
}

function OpenFile({ path }) {
  const supabase = useMemo(() => createClient(), []);
  const [bad, setBad] = useState(false);
  async function open() {
    const w = window.open('', '_blank');
    const { data } = await supabase.storage.from('cvn-files').createSignedUrl(path, 600);
    if (data?.signedUrl && w) w.location = data.signedUrl; else { w?.close(); setBad(true); }
  }
  return <><button type="button" className="btn ghost sm" onClick={open}>Open certificate</button>{bad && <small className="error">The file did not open.</small>}</>;
}

export function Certificates({ platforms, certs, userId }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const today = new Date().toLocaleDateString('en-CA');
  const blank = { platform_id: platforms[0]?.id || '', wpm: '', accuracy: '', taken_on: today };
  const [f, setF] = useState(blank);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const input = useRef(null);
  async function send(e) {
    e.preventDefault();
    if (!file) return setMsg('Choose your certificate file.');
    if (!/^(image\/|application\/pdf)/.test(file.type)) return setMsg('Use a PDF or a picture of the certificate.');
    setBusy(true); setMsg('');
    try {
      const [up] = await uploadFiles(supabase, `typing/${userId}`, [file]);
      const { error } = await supabase.from('typing_certificates').insert({ platform_id: f.platform_id || null, wpm: Number(f.wpm), accuracy: Number(f.accuracy), taken_on: f.taken_on, file_path: up.path });
      if (error) { await supabase.storage.from('cvn-files').remove([up.path]); throw error; }
      setMsg('Turned in. Your supervisor or the Owner will review it.'); setF(blank); setFile(null); if (input.current) input.current.value = ''; router.refresh();
    } catch (x) { setMsg(x.message || 'That did not send. Try again.'); }
    setBusy(false);
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <section className="card" id="certificates">
      <h2>My certificates</h2>
      <form onSubmit={send}>
        <div className="fields">
          <div><label htmlFor="tp">Typing site</label><select id="tp" value={f.platform_id} onChange={set('platform_id')}>{platforms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div><label htmlFor="tw">Words a minute</label><input id="tw" type="number" min="1" max="250" required value={f.wpm} onChange={set('wpm')} /></div>
          <div><label htmlFor="ta">Accuracy %</label><input id="ta" type="number" min="1" max="100" required value={f.accuracy} onChange={set('accuracy')} /></div>
          <div><label htmlFor="td">Test date</label><input id="td" type="date" max={today} required value={f.taken_on} onChange={set('taken_on')} /></div>
          <div><label htmlFor="tf">Certificate (PDF or picture)</label><input id="tf" ref={input} type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} /></div>
        </div>
        <p><button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Turn it in'}</button></p>
        <p role="status">{msg}</p>
      </form>
      {certs.map((c) => (
        <div className="file-row" key={c.id}>
          <span><span className={`pill ${STATUS[c.status][0]}`}>{STATUS[c.status][1]}</span> {c.wpm} words a minute, {c.accuracy}% on {day(c.taken_on)}{c.review_note && <><br /><span className="muted">{c.review_note}</span></>}</span>
          <OpenFile path={c.file_path} />
        </div>
      ))}
    </section>
  );
}

export function ReviewQueue({ rows }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [note, setNote] = useState({});
  const [msg, setMsg] = useState('');
  async function review(c, status) {
    if (status === 'returned' && !(note[c.id] || '').trim()) return setMsg('Add a note that says what to fix, then return it.');
    const { error } = await supabase.rpc('typing_review', { p_id: c.id, p_status: status, p_note: note[c.id] || null });
    setMsg(error ? error.message : `${c.name}: ${status}.`); if (!error) router.refresh();
  }
  return (
    <section className="card" id="review">
      <h2>Review certificates</h2>
      <p role="status">{msg}</p>
      {rows.map((c) => (
        <div className="file-row" key={c.id}>
          <span><span className={`pill ${STATUS[c.status][0]}`}>{STATUS[c.status][1]}</span> <b>{c.name}</b>{c.member_id ? ` (${c.member_id})` : ''}<br />{c.wpm} words a minute, {c.accuracy}% on {day(c.taken_on)}{c.platform ? `, ${c.platform}` : ''}{c.username ? ` as ${c.username}` : ''}{c.review_note && <><br /><span className="muted">{c.review_note}</span></>}</span>
          <span className="row-actions"><OpenFile path={c.file_path} />
            {c.status === 'submitted' && <><input aria-label={`Note for ${c.name}`} placeholder="Note" maxLength={500} style={{ width: 170, padding: '6px 10px' }} value={note[c.id] || ''} onChange={(e) => setNote({ ...note, [c.id]: e.target.value })} />
              <button type="button" className="btn sm" onClick={() => review(c, 'approved')}>Approve</button><button type="button" className="btn ghost sm" onClick={() => review(c, 'returned')}>Return</button></>}</span>
        </div>
      ))}
    </section>
  );
}
