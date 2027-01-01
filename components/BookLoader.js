'use client';
// Load many EPUB files at once. Each is matched to its book by title, and becomes a page-turning book.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { readBook } from '@/lib/epub';

const key = (s) => s.toLowerCase().replace(/\.(epub|html?)$/, '').replace(/&/g, 'and').replace(/^(the|a) /, '').replace(/\((\d+)\)$/, '').replace(/[^a-z0-9]+/g, '');
export const match = (books, ...names) => { const keys = names.filter(Boolean).map(key); return books.find((b) => keys.includes(key(b.title))) || books.find((b) => keys.some((k) => k.length > 9 && (key(b.title).startsWith(k) || k.startsWith(key(b.title))))) || null; };
export default function BookLoader({ books, paged }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (i, o) => setRows((r) => r.map((x, n) => (n === i ? { ...x, ...o } : x)));
  async function save(i, html, id) {
    const { error } = await supabase.rpc('book_text_save', { p_book: id, p_html: html });
    set(i, error ? { state: error.message } : { state: 'Ready to read', ok: true, html: null });
  }
  async function load(files) {
    const list = [...files].filter((f) => /\.(epub|html?)$/i.test(f.name)); if (!list.length) return;
    setBusy(true); setRows(list.map((f) => ({ name: f.name, state: 'Waiting' })));
    for (let i = 0; i < list.length; i += 1) {
      set(i, { state: 'Reading' });
      try {
        const b = await readBook(list[i]), hit = match(books, list[i].name, b.title);
        if (b.html.length < 200) set(i, { state: 'This file has no words in it.' });
        else if (hit) { set(i, { book: hit.title }); await save(i, b.html, hit.id); } else set(i, { state: 'Which book is this?', html: b.html });
      } catch (e) { set(i, { state: e.message || 'This file could not be read.' }); }
    }
    setBusy(false); router.refresh();
  }
  return (
    <details className="card" id="load"><summary><b>Load books for page turning</b> <span className="muted">{paged} of {books.length} ready</span></summary>
      <p>Choose the EPUB files, as many as you like. In Google Docs: File, Download, EPUB. Loading a book again replaces its pages.</p>
      <input type="file" multiple accept=".epub,.html,.htm" aria-label="Book files" disabled={busy} onChange={(e) => load(e.target.files)} />
      <ul className="load-list">{rows.map((r, i) => <li key={i}><b>{r.book || r.name}</b> <span className={r.ok ? 'pill ok' : 'muted'}>{r.state}</span>
        {r.html && <select aria-label={`Book for ${r.name}`} value="" onChange={async (e) => { const b = books.find((x) => x.id === e.target.value); set(i, { book: b.title, state: 'Saving' }); await save(i, r.html, b.id); router.refresh(); }}><option value="">Choose the book…</option>{books.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select>}</li>)}</ul>
    </details>
  );
}
