import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isStaff } from '@/lib/roles';
import { day } from '@/lib/projects';
import { EventCheck, EventReady, EventDesk } from '@/components/EventTools';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Events | ConVo Neighborhood' };

export default async function Events({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/event-checklist');
  if (!profile || profile.status !== 'approved' || !(profile.account_type === 'resident' || isStaff(profile))) redirect('/dashboard');
  const desk = isDesk(profile);
  const sp = await searchParams;
  const { data: evs } = await supabase.from('cvn_events').select('*').order('event_date', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false });
  const events = evs || [];
  const ev = events.find((e) => e.id === sp?.id) || events.find((e) => ['planning', 'ready'].includes(e.status)) || events[0];
  if (!ev) return <div className="card"><h1>Events</h1><p>No events yet.</p></div>;

  const [{ data: ts }, { data: rd }, { data: ds }, { data: ps }] = await Promise.all([
    supabase.from('cvn_event_tasks').select('*').eq('event_id', ev.id).order('position'),
    supabase.from('cvn_event_ready').select('user_id').eq('event_id', ev.id),
    supabase.from('cvn_departments').select('name').eq('lead_id', user.id),
    supabase.rpc('event_people', { p_event: ev.id }),
  ]);
  const tasks = ts || [];
  const mine = new Set([profile.department, ...(ds || []).map((d) => d.name)].filter(Boolean));
  const isMine = (t) => t.assignee === user.id || !t.department || mine.has(t.department);
  const names = Object.fromEntries((ps || []).map((p) => [p.id, p.name]));
  const depts = [...new Set(tasks.map((t) => t.department).filter(Boolean))].sort();
  const who = ['mine', 'open'].includes(sp?.who) || depts.includes(sp?.who) ? sp.who : 'all';
  const shown = tasks.filter((t) => (who === 'all' ? true : who === 'mine' ? isMine(t) : who === 'open' ? !t.assignee && !t.done_at : t.department === who));
  const phases = [...new Set(shown.map((t) => t.phase))];
  const done = tasks.filter((t) => t.done_at).length;
  const ready = (rd || []).some((r) => r.user_id === user.id);
  const link = (w) => `/event-checklist?id=${ev.id}&who=${encodeURIComponent(w)}`;

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #a87508, #2a1a0c)' }}>
        <p className="pill">{ev.event_date ? day(ev.event_date) : 'Date to be set'}{ev.venue ? ` · ${ev.venue}` : ''}</p>
        <h1>{ev.title}</h1>
        {ev.summary && <p style={{ margin: 0, opacity: .92 }}>{ev.summary}</p>}
      </section>
      {events.length > 1 && <nav className="tabs" aria-label="Events">{events.map((e) => <a key={e.id} href={`/event-checklist?id=${e.id}`} className={e.id === ev.id ? 'on' : ''}>{e.title}{e.event_date ? ` · ${day(e.event_date)}` : ''}</a>)}</nav>}
      <div className="card">
        <p style={{ margin: 0 }}><b>{done} of {tasks.length} tasks done</b>{desk ? ` · ${(rd || []).length} on the team know their part` : ''}</p>
        <div className="bar" style={{ margin: '10px 0' }}><span style={{ width: `${tasks.length ? (100 * done) / tasks.length : 0}%` }} /></div>
        <div className="row-actions"><EventReady eventId={ev.id} userId={user.id} ready={ready} />{ev.plan_url && <a className="btn ghost" href={ev.plan_url} target="_blank" rel="noreferrer">Open the event plan</a>}</div>
      </div>
      <nav className="tabs" aria-label="Departments">
        {[['all', 'Everything'], ['open', 'Open to take'], ['mine', 'My part'], ...depts.map((d) => [d, d])].map(([k, v]) => <a key={k} href={link(k)} className={who === k ? 'on' : ''}>{v}</a>)}
      </nav>
      {phases.map((p) => (
        <section key={p} className="card">
          <h2>{p}</h2>
          {shown.filter((t) => t.phase === p).map((t) => <div key={t.id} style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}><EventCheck task={t} me={user.id} desk={desk} who={names[t.assignee]} /></div>)}
        </section>
      ))}
      {desk && <EventDesk key={ev.id} event={ev} />}
    </>
  );
}
