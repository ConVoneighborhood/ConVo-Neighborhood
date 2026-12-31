import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { BOOK_STATUS, BOOK_PRIORITY, bookPill, CATEGORY_ICON } from '@/lib/books';
import { EditBook, BookCheck, DeleteBook } from '@/components/BookTools';
import WhoHasIt from '@/components/WhoHasIt';
import Linkify from '@/components/Linkify';

export const dynamic = 'force-dynamic';
const d = (x) => (x ? new Date(x + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

export default async function Book({ params }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/books/${id}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const { data: b } = await supabase.from('books').select('*').eq('id', id).maybeSingle();
  if (!b) notFound();
  const [{ data: steps }, { data: prog }, { data: m }, { data: w }] = await Promise.all([
    supabase.from('book_steps').select('*').eq('active', true).order('position'),
    supabase.from('book_progress').select('*').eq('book_id', id),
    supabase.rpc('book_can_manage', { p_book: id }),
    supabase.rpc('book_can_work', { p_book: id }),
  ]);
  const manage = !!m, canWork = !!w;
  let writers = [], clients = [], names = {};
  const { data: ppl } = manage
    ? await supabase.from('profiles').select('id,professional_name,member_id,account_type').eq('status', 'approved').order('professional_name')
    : await supabase.from('profiles').select('id,professional_name,member_id,account_type').in('id', [b.ghostwriter_id, b.client_id].filter(Boolean));
  (ppl || []).forEach((p) => { names[p.id] = p.professional_name; });
  if (manage) { writers = (ppl || []).filter((p) => !['neighbor', 'job_seeker'].includes(p.account_type)); clients = ppl || []; }
  const done = new Set((prog || []).map((p) => p.step_id));
  const count = (steps || []).filter((s) => done.has(s.id)).length;

  return (
    <>
      <p><a href="/books">← Library</a></p>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #7a4fc2, #2a1a0c)' }}>
        <p className="pill">{CATEGORY_ICON[b.category || 'Needs a category'] || '📘'} {b.category || 'Needs a category'}{b.brand ? ` · ${b.brand}` : ''} · {BOOK_PRIORITY[b.priority]}</p>
        <h1 style={{ fontSize: 'clamp(1.4rem, 4vw, 2.2rem)' }}>{b.title}</h1>
        <p style={{ margin: 0, opacity: .92 }}>
          <span className={`pill ${bookPill(b.status)}`}>{BOOK_STATUS[b.status]}</span> · by {b.author || 'ConVo Neighborhood'} · ghostwriter: {b.ghostwriter_id ? names[b.ghostwriter_id] || 'assigned' : b.ghostwriter_name || 'not assigned'}
          {b.client_id ? ` · client: ${names[b.client_id] || 'member'}` : ' · CVN-owned title'}
        </p>
        <WhoHasIt supabase={supabase} book={b.id} canStart={canWork} />
      </section>

      <div className="split">
        <div>
          <div className="card">
            <h2>Details</h2>
            <p style={{ margin: '0 0 4px' }}><b>Start:</b> {d(b.start_date)} · <b>Deadline:</b> {d(b.deadline)}</p>
            {b.overview && <p style={{ whiteSpace: 'pre-wrap' }}>{b.overview}</p>}
            {b.notes && <p><b>📝 Still needs:</b> <Linkify text={b.notes} /></p>}
            <p className="row-actions">
              {b.doc_url && <a className="btn sm" href={b.doc_url} target="_blank" rel="noopener noreferrer">📄 Open manuscript</a>}
              {b.cover_url && <a className="btn ghost sm" href={b.cover_url} target="_blank" rel="noopener noreferrer">🎨 Cover</a>}
              {b.published_url && <a className="btn ghost sm" href={b.published_url} target="_blank" rel="noopener noreferrer">🛒 Store page</a>}
              {b.project_id && <a className="btn ghost sm" href={`/projects/${b.project_id}`}>Project</a>}
            </p>
            {(b.price != null || b.owned_reference || b.partnership_links) && (
              <p className="muted" style={{ fontSize: '.9rem' }}>{[b.price != null && `Price $${Number(b.price).toFixed(2)}`, b.owned_reference && `Reference: ${b.owned_reference}`, b.partnership_links && `Partners: ${b.partnership_links}`].filter(Boolean).join(' · ')}</p>
            )}
            {canWork && <div className="row-actions"><EditBook book={b} writers={writers} clients={clients} manage={manage} />{manage && <DeleteBook id={b.id} title={b.title} />}</div>}
          </div>
        </div>
        <div>
          <div className="card">
            <h2>Compliance checklist</h2>
            <div className="bar" style={{ margin: '0 0 4px' }}><span style={{ width: `${(steps || []).length ? (100 * count) / steps.length : 0}%` }} /></div>
            <p className="muted" style={{ marginTop: 0 }}>{count} of {(steps || []).length} done</p>
            {(steps || []).map((s) => <div key={s.id} className="file-row" style={{ alignItems: 'center' }}><BookCheck bookId={b.id} step={s} done={done.has(s.id)} canWork={canWork} /></div>)}
            {!canWork && <p className="muted">The CVN team updates this as your book moves forward.</p>}
          </div>
        </div>
      </div>
    </>
  );
}
