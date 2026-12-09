'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { BOOK_STATUS, BOOK_PRIORITY, BRANDS, CATEGORIES, brandFromTitle } from '@/lib/books';

function useAct() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function act(fn, ok) {
    setBusy(true); setMsg('');
    const res = await fn(supabase);
    setBusy(false);
    if (res?.error) { setMsg(res.error.message); return null; }
    setMsg(typeof ok === 'function' ? ok(res) : ok || ''); router.refresh(); return res;
  }
  return { act, busy, msg, setMsg, supabase };
}
const Note = ({ msg }) => (msg ? <p className="muted" role="status" style={{ margin: '6px 0 0' }}>{msg}</p> : null);
const httpsOk = (u) => !u || /^https:\/\//i.test(String(u).trim());

export function BookForm({ book, writers, clients, manage, onDone }) {
  const { act, busy, msg } = useAct();
  const router = useRouter();
  const [f, setF] = useState({
    title: book?.title || '', brand: book?.brand || '', category: book?.category || '', status: book?.status || 'completed', priority: book?.priority || 'immediate',
    start_date: book?.start_date || '', deadline: book?.deadline || '', ghostwriter_id: book?.ghostwriter_id || '', ghostwriter_name: book?.ghostwriter_name || '',
    client_id: book?.client_id || '', author: book?.author || 'ConVo Neighborhood', overview: book?.overview || '', notes: book?.notes || '',
    doc_url: book?.doc_url || '', cover_url: book?.cover_url || '', published_url: book?.published_url || '', partnership_links: book?.partnership_links || '',
    price: book?.price ?? '', owned_reference: book?.owned_reference || '',
  });
  const [warn, setWarn] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const statuses = Object.entries(BOOK_STATUS).filter(([k]) => manage || k !== 'published' || f.status === 'published');
  const newBook = !book;
  return (
    <div className="card" style={{ borderColor: '#f6c27a' }}>
      {manage && <><label>Title *</label><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value, brand: f.brand || brandFromTitle(e.target.value) || '' })} /></>}
      <div className="fields">
        {manage && <div><label>Category (shelf)</label><input list="cats" value={f.category} onChange={set('category')} placeholder="e.g. Self-Help & Personal Development" /><datalist id="cats">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist></div>}
        {manage && <div><label>Brand / series</label><input list="brands" value={f.brand} onChange={set('brand')} /><datalist id="brands">{BRANDS.map((b) => <option key={b} value={b} />)}</datalist></div>}
        <div><label>Status</label><select value={f.status} onChange={set('status')}>{statuses.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {manage && <div><label>Priority</label><select value={f.priority} onChange={set('priority')}>{Object.entries(BOOK_PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>}
      </div>
      {manage && (
        <>
          <div className="fields">
            <div><label>Start date</label><input type="date" value={f.start_date} onChange={set('start_date')} /></div>
            <div><label>Deadline</label><input type="date" value={f.deadline} onChange={set('deadline')} /></div>
          </div>
          <div className="fields">
            <div><label>Ghostwriter (member)</label><select value={f.ghostwriter_id} onChange={set('ghostwriter_id')}><option value="">—</option>{writers.map((w) => <option key={w.id} value={w.id}>{w.professional_name}</option>)}</select></div>
            <div><label>…or ghostwriter name</label><input value={f.ghostwriter_name} onChange={set('ghostwriter_name')} placeholder="If not a portal member" /></div>
          </div>
          <div className="fields">
            <div><label>Client (if a member bought it)</label><select value={f.client_id} onChange={set('client_id')}><option value="">CVN-owned title</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.professional_name} · {c.member_id}</option>)}</select></div>
            <div><label>Author</label><input value={f.author} onChange={set('author')} /></div>
          </div>
          <label>Overview</label><textarea rows={2} value={f.overview} onChange={set('overview')} />
        </>
      )}
      <label>Notes (what it still needs)</label><textarea rows={2} value={f.notes} onChange={set('notes')} />
      <div className="fields">
        <div><label>Manuscript (Google Doc link)</label><input value={f.doc_url} onChange={set('doc_url')} placeholder="https://" /></div>
        <div><label>Cover link</label><input value={f.cover_url} onChange={set('cover_url')} placeholder="https://" /></div>
      </div>
      {manage && (
        <div className="fields">
          <div><label>Published / store link</label><input value={f.published_url} onChange={set('published_url')} placeholder="https://" /></div>
          <div><label>Price</label><input type="number" step="0.01" value={f.price} onChange={set('price')} /></div>
          <div><label>Owned / published reference</label><input value={f.owned_reference} onChange={set('owned_reference')} /></div>
          <div><label>Partnership links</label><input value={f.partnership_links} onChange={set('partnership_links')} /></div>
        </div>
      )}
      <p className="row-actions">
        <button className="btn" disabled={busy} onClick={async () => {
          if (manage && !f.title.trim()) return setWarn('Add a title.');
          if (![f.doc_url, f.cover_url, f.published_url].every(httpsOk)) return setWarn('Links must start with https://');
          setWarn('');
          const row = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v]));
          row.price = f.price === '' ? null : Number(f.price);
          if (!manage) for (const k of ['title', 'brand', 'category', 'priority', 'start_date', 'deadline', 'ghostwriter_id', 'ghostwriter_name', 'client_id', 'author', 'overview', 'published_url', 'price', 'owned_reference', 'partnership_links']) delete row[k];
          const res = book
            ? await act((s) => s.from('books').update(row).eq('id', book.id), 'Saved.')
            : await act((s) => s.from('books').insert(row).select('id').single(), 'Book added.');
          if (res) { if (!book && res.data?.id) router.push(`/books/${res.data.id}`); onDone?.(); }
        }}>{book ? 'Save' : 'Add book'}</button>
        {onDone && <button className="btn ghost" onClick={onDone}>Cancel</button>}
      </p>
      {warn && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700 }}>{warn}</p>}
      <Note msg={msg} />
    </div>
  );
}

export function NewBook({ writers, clients }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>+ New book</button>;
  return <BookForm writers={writers} clients={clients} manage onDone={() => setOpen(false)} />;
}

export function EditBook({ book, writers, clients, manage }) {
  const [open, setOpen] = useState(false);
  if (!open) return <button className="btn sm" onClick={() => setOpen(true)}>Edit book</button>;
  return <BookForm book={book} writers={writers} clients={clients} manage={manage} onDone={() => setOpen(false)} />;
}

export function BookCheck({ bookId, step, done, canWork }) {
  const { act, busy, msg } = useAct();
  return (
    <>
      <label className="choice" style={{ margin: 0, flex: 1 }}>
        <input type="checkbox" checked={done} disabled={!canWork || busy}
          onChange={(e) => act((s) => (e.target.checked ? s.from('book_progress').insert({ book_id: bookId, step_id: step.id }) : s.from('book_progress').delete().eq('book_id', bookId).eq('step_id', step.id)))} />
        <span><b style={{ textDecoration: done ? 'line-through' : 'none' }}>{step.title}</b>{step.detail ? <span className="muted"> · {step.detail}</span> : null}</span>
      </label>
      <Note msg={msg} />
    </>
  );
}

export function DeleteBook({ id, title }) {
  const { act, busy } = useAct();
  const router = useRouter();
  return <button className="btn ghost sm" disabled={busy} onClick={async () => { if (window.confirm(`Delete "${title}" from the portal? This cannot be undone.`)) { const r = await act((s) => s.from('books').delete().eq('id', id)); if (r) router.push('/books'); } }}>Delete</button>;
}

// ---- Import from OCD (Google Sheets) ---------------------------------------------------------
const STATUS_MAP = (v = '') => {
  const s = v.trim().toLowerCase();
  if (s === 'completed') return 'completed';
  if (s === 'published') return 'published';
  if (s === 'not started' || !s) return 'not_started';
  if (s === 'w/ ghost writer(s)') return 'with_ghostwriter';
  return 'in_progress';
};
const PRIORITY_MAP = (v = '') => {
  const s = v.toLowerCase();
  if (s.includes('immediate')) return 'immediate';
  if (s.includes('reserach') || s.includes('research')) return 'research';
  if (s.includes('not a priority')) return 'low';
  return 'normal';
};
const toDate = (v) => {
  const m = String(v || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null;
};

function loadSheet(sheetId, tab) {
  return new Promise((resolve, reject) => {
    const cb = `__cvnBooks${Date.now()}`;
    const s = document.createElement('script');
    const timer = setTimeout(() => { cleanup(); reject(new Error('Google did not answer. Sign into Google in this browser with the account that owns the OCD, then try again.')); }, 15000);
    function cleanup() { clearTimeout(timer); delete window[cb]; s.remove(); }
    window[cb] = (res) => { cleanup(); res?.status === 'error' ? reject(new Error(res.errors?.[0]?.detailed_message || 'Google returned an error')) : resolve(res); };
    s.onerror = () => { cleanup(); reject(new Error('Could not reach the OCD sheet. Sign into Google in this browser with the account that owns it, then try again.')); };
    s.src = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=responseHandler:${cb}&headers=1&sheet=${encodeURIComponent(tab)}`;
    document.head.appendChild(s);
  });
}

export function ImportFromOCD({ sheetId, tab, existing }) {
  const { act, busy, msg, setMsg, supabase } = useAct();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const have = new Map(existing.map((b) => [b.title.trim().toLowerCase(), b]));

  async function preview() {
    setErr(''); setMsg('');
    try {
      const res = await loadSheet(sheetId, tab);
      const cols = res.table.cols.map((c) => (c.label || '').trim().toLowerCase());
      const idx = (name, nth = 0) => { let n = -1; for (let i = 0; i < cols.length; i++) if (cols[i] === name && ++n === nth) return i; return -1; };
      const I = { title: idx('books'), status: idx('milestone'), priority: idx('priority'), start: idx('start date'), deadline: idx('deadline'), gw: idx('ghostwriter'),
        owned: idx('owned published reference'), overview: idx('overview'), notes: idx('notes'), links: Math.max(idx('parternship links'), idx('partnership links')) };
      const cell = (r, i) => (i < 0 ? '' : String(r.c?.[i]?.f ?? r.c?.[i]?.v ?? '').trim());
      const out = res.table.rows.map((r) => {
        const title = cell(r, I.title);
        if (!title) return null;
        const notes = cell(r, I.notes);
        return {
          title, brand: brandFromTitle(title), status: STATUS_MAP(cell(r, I.status)), priority: PRIORITY_MAP(cell(r, I.priority)),
          start_date: toDate(cell(r, I.start)), deadline: toDate(cell(r, I.deadline)), ghostwriter_name: cell(r, I.gw) || null,
          owned_reference: cell(r, I.owned) || null, overview: cell(r, I.overview) || null,
          doc_url: /^https:\/\//i.test(notes) ? notes : null, notes: /^https:\/\//i.test(notes) ? null : (notes || null),
          partnership_links: cell(r, I.links) || null, source: 'ocd',
        };
      }).filter(Boolean);
      setRows(out);
    } catch (e) { setErr(e.message); }
  }

  // Only completed books come into the Library; works in progress stay in OCD.
  const done = (r) => ['completed', 'published'].includes(r.status);
  const skipped = (rows || []).filter((r) => !done(r) && !have.has(r.title.toLowerCase())).length;
  const fresh = (rows || []).filter((r) => done(r) && !have.has(r.title.toLowerCase()));
  const fill = (rows || []).filter((r) => have.has(r.title.toLowerCase())).map((r) => {
    const b = have.get(r.title.toLowerCase()); const patch = {};
    for (const k of ['overview', 'doc_url', 'notes', 'start_date', 'deadline', 'ghostwriter_name', 'owned_reference', 'partnership_links', 'brand']) if (!b[k] && r[k]) patch[k] = r[k];
    return Object.keys(patch).length ? { id: b.id, patch } : null;
  }).filter(Boolean);

  return (
    <div>
      <p className="row-actions"><button className="btn" disabled={busy} onClick={preview}>1 · Read the OCD sheet</button></p>
      {err && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700 }}>{err}</p>}
      {rows && (
        <div className="card">
          <p style={{ marginTop: 0 }}>Found <b>{rows.length}</b> books in OCD: <b>{fresh.length}</b> new to the portal, <b>{fill.length}</b> already here with blank fields OCD can fill. <b>{skipped}</b> not completed yet stay in OCD (only completed books enter the Library). Existing portal edits are never overwritten.</p>
          <div className="pick-list" style={{ maxHeight: 260 }}>
            {fresh.map((r) => <div key={r.title} className="file-row" style={{ padding: '4px 0' }}><span>➕ {r.title}</span><span className="muted">{r.status.replace('_', ' ')}{r.deadline ? ` · ${r.deadline}` : ''}</span></div>)}
          </div>
          <p className="row-actions">
            <button className="btn" disabled={busy || (!fresh.length && !fill.length)} onClick={async () => {
              const r1 = fresh.length ? await act((s) => s.from('books').insert(fresh)) : { ok: true };
              if (!r1) return;
              for (const x of fill) { const r = await act((s) => s.from('books').update(x.patch).eq('id', x.id)); if (!r) return; }
              setMsg(`Imported ${fresh.length} new books${fill.length ? ` and filled in ${fill.length}` : ''}.`); setRows(null);
            }}>2 · Import {fresh.length} new{fill.length ? ` + fill ${fill.length}` : ''}</button>
          </p>
        </div>
      )}
      <Note msg={msg} />
    </div>
  );
}
