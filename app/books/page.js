import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isMaster } from '@/lib/roles';
import { BOOK_STATUS, BOOK_PRIORITY, bookPill, CATEGORIES, CATEGORY_ICON } from '@/lib/books';
import { NewBook } from '@/components/BookTools';

export const dynamic = 'force-dynamic';
const d = (x) => (x ? new Date(x + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');

export default async function Books({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/books');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const sp = await searchParams;
  const f = sp?.show || 'active';
  const brandF = sp?.brand || '';
  const catF = sp?.cat || '';
  const q = (sp?.q || '').toLowerCase();
  const [{ data: books }, { data: steps }, { data: prog }, { data: manageRes }] = await Promise.all([
    supabase.from('books').select('*').order('deadline', { ascending: true, nullsFirst: false }),
    supabase.from('book_steps').select('id').eq('active', true),
    supabase.from('book_progress').select('book_id, step_id'),
    supabase.rpc('book_can_manage', { p_book: null }),
  ]);
  const manage = !!manageRes;
  const B = books || [];
  if (!B.length && !manage) redirect('/dashboard');
  let writers = [], clients = [];
  if (manage) {
    const { data } = await supabase.from('profiles').select('id,professional_name,member_id,account_type').eq('status', 'approved').order('professional_name');
    writers = (data || []).filter((p) => !['neighbor', 'job_seeker'].includes(p.account_type)); clients = data || [];
  }
  const active = new Set((steps || []).map((s) => s.id));
  const doneCount = {};
  (prog || []).forEach((p) => { if (active.has(p.step_id)) doneCount[p.book_id] = (doneCount[p.book_id] || 0) + 1; });
  const total = active.size;
  const brands = [...new Set(B.map((b) => b.brand).filter(Boolean))].sort();
  const groups = { active: (b) => !['completed', 'published'].includes(b.status), done: (b) => ['completed', 'published'].includes(b.status), review: (b) => b.status === 'in_review', all: () => true };
  const shown = B.filter(groups[f] || groups.active).filter((b) => !brandF || b.brand === brandF).filter((b) => !catF || (b.category || 'Needs a category') === catF).filter((b) => !q || b.title.toLowerCase().includes(q));
  const today = new Date().toISOString().slice(0, 10);
  const link = (o) => `/books?${new URLSearchParams({ show: f, ...(brandF ? { brand: brandF } : {}), ...(catF ? { cat: catF } : {}), ...(q ? { q } : {}), ...o })}`;
  const inShow = B.filter(groups[f] || groups.active);
  const catCount = (c) => inShow.filter((b) => (b.category || 'Needs a category') === c).length;
  const cats = [...CATEGORIES.filter((c) => catCount(c) > 0), ...[...new Set(inShow.map((b) => b.category).filter((c) => c && !CATEGORIES.includes(c)))]];

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #7a4fc2, #2a1a0c)' }}>
        <p className="pill">Ghostwriting & Books department</p>
        <h1>📚 Library</h1>
        <p style={{ margin: 0, opacity: .92 }}>{B.length} books · {B.filter(groups.active).length} in the works · {B.filter((b) => b.status === 'in_review').length} in review · {B.filter(groups.done).length} completed or published</p>
      </section>
      {manage && <div className="row-actions" style={{ marginBottom: 12 }}><NewBook writers={writers} clients={clients} />{isMaster(profile) || isDesk(profile) ? <a className="btn ghost" href="/books/import">⇣ Import from OCD</a> : null}</div>}
      <nav className="tabs">
        {[['active', 'In the works'], ['review', 'In review'], ['done', 'Completed & published'], ['all', 'All']].map(([k, v]) => <a key={k} href={link({ show: k })} className={f === k ? 'on' : ''}>{v}</a>)}
      </nav>
      <nav className="shelves" aria-label="Shelves">
        <a href={link({ cat: '' })} className={!catF ? 'on' : ''}>All shelves ({inShow.length})</a>
        {cats.map((c) => <a key={c} href={link({ cat: c })} className={catF === c ? 'on' : ''}>{CATEGORY_ICON[c] || '📘'} {c} ({catCount(c)})</a>)}
      </nav>
      <form className="row-actions" style={{ marginBottom: 12 }}>
        {catF && <input type="hidden" name="cat" value={catF} />}
        <input type="hidden" name="show" value={f} />
        <input name="q" defaultValue={sp?.q || ''} placeholder="Search titles…" style={{ flex: 2, minWidth: 180 }} aria-label="Search titles" />
        <select name="brand" defaultValue={brandF} style={{ flex: 1, minWidth: 160 }} aria-label="Brand"><option value="">All brands</option>{brands.map((b) => <option key={b}>{b}</option>)}</select>
        <button className="btn sm">Filter</button>
      </form>
      {!shown.length && <div className="card"><p>{B.length ? 'No books on this shelf match.' : 'The library is empty. Add a book, or import from OCD.'}</p></div>}
      <div className="members">
        {shown.map((b) => {
          const late = b.deadline && b.deadline < today && !groups.done(b);
          return (
            <a key={b.id} href={`/books/${b.id}`} className="card project-card" style={{ borderTop: '6px solid #7a4fc2' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <span className={`pill ${bookPill(b.status)}`}>{BOOK_STATUS[b.status]}</span>
                <span className="muted" style={{ fontSize: '.8rem' }}>{BOOK_PRIORITY[b.priority]}</span>
              </div>
              <h3 style={{ margin: '8px 0 2px', fontSize: '1rem' }}>{b.title}</h3>
              <p className="muted" style={{ margin: 0, fontSize: '.85rem' }}>{CATEGORY_ICON[b.category || 'Needs a category'] || '📘'} {b.category || 'Needs a category'}{b.brand ? ` · ${b.brand}` : ''}{b.client_id ? ' · Client book' : ''}</p>
              <div className="bar" style={{ margin: '10px 0 4px' }}><span style={{ width: `${total ? (100 * (doneCount[b.id] || 0)) / total : 0}%` }} /></div>
              <p className="muted" style={{ margin: 0, fontSize: '.85rem' }}>
                {doneCount[b.id] || 0}/{total} checklist{b.deadline ? <> · <span style={{ color: late ? 'var(--bad)' : undefined, fontWeight: late ? 700 : 400 }}>{late ? '⚠ ' : ''}due {d(b.deadline)}</span></> : ''}
              </p>
              {b.notes && <p style={{ margin: '4px 0 0', fontSize: '.85rem' }}>📝 {b.notes.length > 90 ? b.notes.slice(0, 87) + '…' : b.notes}</p>}
            </a>
          );
        })}
      </div>
    </>
  );
}
