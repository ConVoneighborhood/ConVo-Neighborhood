import { redirect } from 'next/navigation';
import { mailPage } from '@/lib/mailServer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Work metrics | ConVo Neighborhood' };
const SITE = { contact: 'Messages', quote: 'Quote requests', loyalty: 'Loyalty sign-ups', job_seeker: 'Job Seeker applications', career: 'Career applications', insurance: 'Insurance interest', waitlist: 'Waiting lists' };
const total = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);

// Every product and service on one board. Numbers come from requests, projects, books, releases, tasks and invoices.
export default async function Metrics() {
  const { supabase, team } = await mailPage('/metrics');
  if (!team) redirect('/dashboard');
  const { data: d, error } = await supabase.rpc('cvn_work_metrics');
  if (error || !d) return <div className="card"><p>The numbers could not load. Refresh the page to try again.</p></div>;
  const sum = (k) => d.services.reduce((a, s) => a + s[k], 0);
  const stat = (t, n, note, href) => <div className="card"><h3>{href ? <a href={href}>{t}</a> : t}</h3><p className="stat">{n}</p><p className="muted">{note}</p></div>;
  const done = (d.books.published || 0) + (d.books.completed || 0);
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #2f6fd1, #2a1a0c)' }}><p className="pill">Work metrics</p><h1>What we are working on</h1><p style={{ margin: 0, opacity: .92 }}>All products and services, counted from the portal as the work happens.</p></section>
      <div className="grid">
        {stat('New requests', sum('fresh'), 'waiting for an answer', '/shop')}
        {stat('Working on now', sum('working'), `${sum('late')} past the due date`, '/projects')}
        {stat('On hold', sum('waiting'), 'projects we will come back to')}
        {stat('Finished', sum('done'), 'projects delivered')}
        {stat('Team tasks', d.tasks.open, `${d.tasks.late} late · ${d.tasks.done_week} done this week`)}
        {d.invoices && stat('Invoices paid, 30 days', d.invoices.paid_30, `${d.invoices.unpaid} still unpaid`, '/invoices')}
      </div>
      <section className="card"><h2>By service</h2><div style={{ overflowX: 'auto' }}><table><thead><tr>{['Service', 'New requests', 'Working on', 'Average progress', 'Late', 'On hold', 'Finished'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{d.services.map((s) => <tr key={s.name}><td><b>{s.name}</b><br /><span className="muted">{s.department}</span></td><td>{s.fresh}</td><td>{s.working}</td><td>{s.progress == null ? 'none open' : `${s.progress}%`}</td><td>{s.late}</td><td>{s.waiting}</td><td>{s.done}</td></tr>)}</tbody></table></div>
        <p className="muted">A project counts under the service named on it. Work that is not in the portal does not show here.</p></section>
      <div className="grid">
        <section className="card"><h2>Books: {total(d.books)}</h2><ul>{Object.entries(d.books).sort((a, b) => b[1] - a[1]).map(([k, n]) => <li key={k}><b>{n}</b> {k.replace(/_/g, ' ')}</li>)}</ul><p className="muted">{done ? `${done} finished. ` : ''}<a href="/books">Open the Library</a></p></section>
        <section className="card"><h2>Brands and releases</h2><ul><li><b>{d.releases.open || 0}</b> open now</li><li><b>{d.releases.dated || 0}</b> opening on a date</li><li><b>{d.releases.planned || 0}</b> date coming soon</li></ul><p><a href="/releases">Release calendar</a></p></section>
        <section className="card"><h2>From the website</h2>{Object.keys(d.website).length ? <ul>{Object.entries(d.website).map(([k, x]) => <li key={k}>{SITE[k] || k}: <b>{x.week}</b> this week, <b>{x.open}</b> not handled</li>)}</ul> : <p className="muted">Nothing yet.</p>}</section>
      </div>
    </>
  );
}
