import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isMaster } from '@/lib/roles';
import { day } from '@/lib/projects';
import { HO_STATUS, HO_PILL } from '@/lib/handover';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Handover | Neighborhood Portal' };

export default async function Handovers({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/handover');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const show = (await searchParams)?.show || 'open';
  const [{ data, error }, { data: loose }] = await Promise.all([
    supabase.rpc('ho_list'),
    isDesk(profile) ? supabase.from('projects').select('id,title').is('lead_id', null).not('status', 'in', '(delivered,cancelled)').order('updated_at') : { data: [] },
  ]);
  const all = data || [];
  const mine = (h) => h.status !== 'done' && ((h.status === 'final' && isMaster(profile)) || h.holder_id === user.id || (h.my_role === 'reviewer' && ['none', 'more_time'].includes(h.my_decision)));
  const lists = { you: all.filter(mine), open: all.filter((h) => h.status !== 'done'), done: all.filter((h) => h.status === 'done') };
  const list = lists[show] || lists.open;
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #b4471a, #2a1a0c)' }}>
        <h1>Handover</h1>
        <p style={{ margin: '0 0 14px' }}>Every project has one name on it, all the way to the finish.</p>
        <a className="btn gold" href="/handover/new">Handover</a>
      </section>
      <nav className="tabs">{[['open', 'In motion'], ['you', 'Waiting on you'], ['done', 'Finished']].map(([k, v]) => <a key={k} href={`/handover?show=${k}`} className={show === k ? 'on' : ''}>{v} ({lists[k].length})</a>)}</nav>
      {error && <div className="card"><p>The list could not load. Refresh the page to try again.</p></div>}
      {(loose || []).length > 0 && show !== 'done' && <div className="card" style={{ borderColor: 'var(--bad)' }}><h2>Nobody is on these yet</h2>
        {loose.map((p) => <div key={p.id} className="file-row"><a href={`/projects/${p.id}`}><b>{p.title}</b></a><a className="btn sm" href={`/handover/new?project=${p.id}`}>Handover</a></div>)}</div>}
      {!error && !list.length && <div className="card"><p>{show === 'you' ? 'Nothing is waiting on you.' : show === 'done' ? 'Finished work will show here.' : 'Nothing has been handed over yet.'}</p></div>}
      <div className="grid">
        {list.map((h) => (
          <a key={h.id} href={`/handover/${h.id}`} className="card project-card" style={{ borderTop: `6px solid ${h.color_a}` }}>
            <span className="who-plate"><small>{h.status === 'done' ? 'Finished by' : 'Handed over to'}</small><b>{h.holder}</b><em>{h.holder_role}{h.to_ai ? ', with AI' : ''}</em></span>
            <span className={`pill ${HO_PILL[h.status]}`}>{HO_STATUS[h.status]}</span>
            <h3 style={{ margin: '8px 0 2px' }}>{h.title}</h3>
            <p style={{ margin: 0 }}>{h.next_move}</p>
            <div className="bar" style={{ margin: '12px 0 6px' }}><span style={{ width: `${h.progress}%` }} /></div>
            <p className="muted" style={{ margin: 0 }}>{h.progress}% done{h.due_date ? ` · by ${day(h.due_date)}` : ''}</p>
          </a>
        ))}
      </div>
    </>
  );
}
