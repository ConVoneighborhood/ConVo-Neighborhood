import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { ImportFromOCD } from '@/components/BookTools';

export const dynamic = 'force-dynamic';

export default async function ImportBooks() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/books/import');
  if (!isDesk(profile)) redirect('/books');
  const [{ data: set }, { data: books }] = await Promise.all([
    supabase.from('cvn_settings').select('value').eq('key', 'books').maybeSingle(),
    supabase.from('books').select('id,title,overview,doc_url,notes,start_date,deadline,ghostwriter_name,owned_reference,partnership_links,brand'),
  ]);
  const v = set?.value || {};
  return (
    <>
      <p><a href="/books">← Library</a></p>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #7a4fc2, #2a1a0c)' }}>
        <p className="pill">Ghostwriting & Books</p>
        <h1>⇣ Import from OCD</h1>
        <p style={{ margin: 0, opacity: .92 }}>Brings books from OCD → “{v.ocd_tab || 'Our Books Compliance'}” into the portal. New titles are added and blank fields are filled. Nothing already in the portal is overwritten.</p>
      </section>
      <div className="card">
        <p style={{ marginTop: 0 }}>This reads the sheet through your own Google sign-in in this browser, so be signed into Google as <b>convoneighborhood@gmail.com</b> (or another account that can open the OCD).</p>
        <p className="muted"><a href={`https://docs.google.com/spreadsheets/d/${v.ocd_sheet_id}`} target="_blank" rel="noopener noreferrer">Open the OCD sheet</a> · change the sheet under Configure → Platform data → Settings (key “books”).</p>
        <ImportFromOCD sheetId={v.ocd_sheet_id} tab={v.ocd_tab || 'Our Books Compliance'} existing={books || []} />
      </div>
    </>
  );
}
