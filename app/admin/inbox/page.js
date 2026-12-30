import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isMaster } from '@/lib/roles';
import { ContactedToggle } from '@/components/WaitlistTools';

export const dynamic = 'force-dynamic';
const KINDS = { contact: 'Message', loyalty: 'Loyalty registration', career: 'Career application', job_seeker: 'Job Seeker application', quote: 'Quote request', insurance: 'Insurance interest', waitlist: 'Waiting list' };

// Everything sent through the website's forms, newest first.
export default async function Inbox({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/admin/inbox');
  // The Financial Literacy department sees its own messages here (quotes and insurance interest).
  const { data: money } = await supabase.rpc('cvn_in_department', { p_department: 'Financial Literacy' });
  if (!isDesk(profile) && !money) redirect('/dashboard');
  const show = (await searchParams)?.show || 'new';
  const { data, error } = await supabase.from('cvn_site_messages').select('*').order('created_at', { ascending: false }).limit(500);
  const rows = data || [];
  // Once outside email is on, the Owner and Admin Executive answer from conversation@ instead of a personal email app.
  const { data: mail } = isMaster(profile) ? await supabase.rpc('mail_metrics', { p_days: 1 }) : { data: null };
  const reply = (r, s) => (mail?.connected ? `/mail?to=${encodeURIComponent(r.email)}&subject=${encodeURIComponent(s)}` : `mailto:${r.email}?subject=${encodeURIComponent(s)}`);
  const pick = (k) => rows.filter((r) => k === 'all' || (k === 'new' ? !r.handled : r.kind === k));
  const tabs = [['new', 'New'], ...Object.entries(KINDS).filter(([k]) => isDesk(profile) || ['quote', 'insurance'].includes(k)), ['all', 'All']];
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
          <h3 style={{ marginBottom: 4 }}>{r.kind === 'waitlist' || r.kind === 'insurance' ? r.email : r.name} <span className="pill">{KINDS[r.kind]}</span>{r.department && <> <span className="pill ok">{r.department}</span></>}</h3>
          <p className="muted" style={{ margin: 0 }}>{new Date(r.created_at).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} (Austin time){r.subject ? ` · ${r.subject}` : ''}{r.ref ? ` · Referral ${r.ref}` : ''}</p>
          <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.body}</p>
          <p className="row-actions">
            {r.email && <a className="btn sm" href={reply(r, 'Re: ' + (r.subject || 'your message to ConVo Neighborhood'))}>Reply to {r.email}</a>}
            {r.phone && <a className="btn ghost sm" href={`tel:${r.phone.replace(/[^\d+]/g, '')}`}>Call {r.phone}</a>}
            <label><ContactedToggle id={r.id} contacted={r.handled} table="cvn_site_messages" field="handled" /> Handled</label>
          </p>
        </article>
      ))}
    </>
  );
}
