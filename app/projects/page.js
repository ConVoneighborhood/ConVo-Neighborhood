import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isStaff, theme } from '@/lib/roles';
import { PROJECT_STATUS, day, pillFor } from '@/lib/projects';
import { NewProject } from '@/components/ProjectTools';
import { OpenWork } from '@/components/WorkTools';

export const dynamic = 'force-dynamic';

export default async function Projects({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/projects');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const desk = isDesk(profile);
  const sp = await searchParams;
  const show = sp?.show || 'active';

  const { data: projects } = await supabase.from('projects').select('*').order('updated_at', { ascending: false });
  const team = profile.account_type === 'resident' || isStaff(profile);
  const { data: open } = team ? await supabase.rpc('prj_open_tasks') : { data: null };
  let people = [];
  if (desk) {
    const { data } = await supabase.from('profiles').select('id,professional_name,member_id,account_type,status').eq('status', 'approved').order('professional_name');
    people = data || [];
  }
  const names = Object.fromEntries(people.map((p) => [p.id, p.professional_name]));
  const all = projects || [];
  const closed = (p) => ['delivered', 'cancelled'].includes(p.status);
  const list = all.filter((p) => (show === 'all' ? true : show === 'closed' ? closed(p) : !closed(p)));
  const t = theme('neighbor');

  return (
    <>
      <section className="hero" style={{ background: `linear-gradient(135deg, ${t.color}, #2a1a0c)` }}>
        <p className="pill">{desk ? 'Firm view · every project' : 'Neighborhood porch'}</p>
        <h1>{desk ? 'Projects' : 'Your projects'}</h1>
        <p style={{ margin: 0, opacity: .9 }}>{all.filter((p) => !closed(p)).length} active · {all.filter(closed).length} delivered or closed</p>
      </section>

      {desk && <div style={{ marginBottom: 16 }}><NewProject
        clients={people}
        leads={people.filter((p) => !['neighbor', 'job_seeker'].includes(p.account_type))} /></div>}

      <nav className="tabs" style={{ marginBottom: 16 }}>
        {[['active', 'Active'], ['closed', 'Delivered & closed'], ['all', 'All']].map(([k, v]) => (
          <a key={k} href={`/projects?show=${k}`} className={show === k ? 'on' : ''}>{v}</a>
        ))}
      </nav>

      {!list.length && (
        <div className="card">
          <p>{desk ? 'No projects here yet. Open one with “New project”.' : 'No projects yet. When the firm opens a project for you, you will see its status, files, invoices and messages here.'}</p>
        </div>
      )}

      {team && <OpenWork tasks={open || []} />}

      <div className="grid">
        {list.map((p) => (
          <a key={p.id} href={`/projects/${p.id}`} className="card project-card">
            <span className={`pill ${pillFor(p.status)}`}>{PROJECT_STATUS[p.status]}</span>
            <h3 style={{ margin: '8px 0 2px' }}>{p.title}</h3>
            <p className="muted" style={{ margin: 0 }}>{[p.service, desk && names[p.client_id]].filter(Boolean).join(' · ')}</p>
            <div className="bar" style={{ margin: '12px 0 6px' }}><span style={{ width: `${p.progress}%` }} /></div>
            <p className="muted" style={{ margin: 0 }}>{p.progress}% done{p.due_date ? ` · due ${day(p.due_date)}` : ''}</p>
          </a>
        ))}
      </div>
    </>
  );
}
