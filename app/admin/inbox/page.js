import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { ContactedToggle } from '@/components/WaitlistTools';

export const dynamic = 'force-dynamic';
const KINDS = { contact: 'Message', loyalty: 'Loyalty registration', career: 'Career application', job_seeker: 'Job Seeker application' };

// Everything sent through the website's forms, newest first.
export default async function Inbox({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/admin/inbox');
  if (!isDesk(profile)) redirect('/dashboard');
  const show = (await searchParams)?.show || 'new';
  const { data, error } = await supabase.from('cvn_site_messages').select('*').order('created_at', { ascending: false }).limit(500);
  const rows = data || [];
  const pick = (k) => rows.filter((r) => k === 'all' || (k === 'new' ? !r.handled : r.kind === k));
  const tabs = [['new', 'New'], ...Object.entries(KINDS), ['all', 'All']];
  return (
    <>
      <section className="card">
        <h1>Website inbox</h1>
        <p className="muted">Everything people send through the website&rsquo;s forms. Reply, then tick &ldquo;Handled&rdquo;.</p>
      </section>
      <nav className="tabs">{tabs.map(([k, t]) => <a key={k} href={`/admin/inbox?show=${k}`} className={show === k ? 'on' : ''}>{t} ({pick(k).length})</a>)}</nav>
      {error && <div className="card"><p>The inbox could not load. Refresh the page to try again.</p></div>}
      {!error && !pick(show).length && <div className="card"><p>Nothing here right now.</p></div>}
      {pick(show).map((r) => (
        <article key={r.id} className="card">
          <h3 style={{ marginBottom: 4 }}>{r.name} <span className="pill">{KINDS[r.kind]}</span></h3>
          <p className="muted" style={{ margin: 0 }}>{new Date(r.created_at).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} (Austin time){r.subject ? ` · ${r.subject}` : ''}{r.ref ? ` · Referral ${r.ref}` : ''}</p>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.body}</p>
          <p className="row-actions">
            {r.email && <a className="btn sm" href={`mailto:${r.email}?subject=${encodeURIComponent('Re: ' + (r.subject || 'your message to ConVo Neighborhood'))}`}>Reply to {r.email}</a>}
            {r.phone && <a className="btn ghost sm" href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}>Call {r.phone}</a>}
            <label><ContactedToggle id={r.id} contacted={r.handled} table="cvn_site_messages" field="handled" /> Handled</label>
          </p>
        </article>
      ))}
    </>
  );
}
