import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { JOIN_AS } from '@/lib/joinAs';
import { ContactedToggle } from '@/components/WaitlistTools';

export const dynamic = 'force-dynamic';
const NAMES = Object.fromEntries(JOIN_AS.map(([v, t]) => [v, t]));

export default async function Waitlist() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/waitlist');
  if (!isDesk(profile)) redirect('/dashboard');
  const { data } = await supabase.from('cvn_waitlist').select('*').order('created_at', { ascending: false }).limit(500);
  const rows = data || [];
  const count = (k) => rows.filter((r) => r.interest === k).length;
  return (
    <>
      <section className="card">
        <h1>Waiting list ({rows.length})</h1>
        <p className="muted">People who asked for an account while login is coming soon. Reach out, then tick &ldquo;Contacted&rdquo;.</p>
        <div className="ref-stats">{JOIN_AS.map(([v, t]) => <div key={v}><strong>{count(v)}</strong><span>{t}</span></div>)}</div>
      </section>
      <section className="card" style={{ overflowX: 'auto' }}>
        <table><thead><tr><th>Date</th><th>Name</th><th>Email</th><th>Joining as</th><th>Looking for</th><th>Referral</th><th>Contacted</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id}>
              <td>{new Date(r.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td>
              <td>{r.name || '—'}</td><td><a href={`mailto:${r.email}`}>{r.email}</a></td>
              <td>{NAMES[r.interest] || '—'}</td><td>{r.note || '—'}</td><td>{r.ref ? <code>{r.ref}</code> : '—'}</td>
              <td><ContactedToggle id={r.id} contacted={r.contacted} /></td>
            </tr>
          ))}</tbody></table>
      </section>
    </>
  );
}
