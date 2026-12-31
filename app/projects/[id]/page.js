import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, label } from '@/lib/roles';
import { PROJECT_STATUS, STEPS, INVOICE_STATUS, money, day, when, pillFor } from '@/lib/projects';
import { PostUpdate, AddFile, RemoveFile, InvoiceEditor, InvoiceActions, MessageBox } from '@/components/ProjectTools';
import Linkify from '@/components/Linkify';
import { ProjectPartners } from '@/components/KinTools';
import { ProjectWork } from '@/components/WorkTools';

export const dynamic = 'force-dynamic';

export default async function Project({ params }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/projects/${id}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');

  const { data: p } = await supabase.from('projects').select('*').eq('id', id).maybeSingle();
  if (!p) notFound();
  const [{ data: updates }, { data: files }, { data: invoices }, { data: messages }, { data: people }] = await Promise.all([
    supabase.from('project_updates').select('*').eq('project_id', id).order('created_at', { ascending: false }),
    supabase.from('project_files').select('*').eq('project_id', id).order('created_at', { ascending: false }),
    supabase.from('invoices').select('*').eq('project_id', id).order('created_at', { ascending: false }),
    supabase.from('project_messages').select('*').eq('project_id', id).order('created_at'),
    supabase.rpc('prj_people', { p_project: id }),
  ]);
  const who = Object.fromEntries((people || []).map((x) => [x.id, x]));
  const name = (uid) => (uid === user.id ? 'You' : who[uid]?.name || 'ConVo Neighborhood');
  const manage = isDesk(profile) || p.lead_id === user.id;
  const { data: mem } = await supabase.from('project_members').select('user_id').eq('project_id', id);
  const partners = (mem || []).map((m) => ({ id: m.user_id, name: who[m.user_id]?.name || 'Partner' }));
  let candidates = [];
  if (manage && isDesk(profile)) {
    const { data } = await supabase.from('profiles').select('id,professional_name').eq('status', 'approved').in('account_type', ['kinfolk', 'resident']).order('professional_name');
    candidates = data || [];
  }
  const isClient = p.client_id === user.id;
  const onTeam = manage || !isClient;
  let work = null;
  if (onTeam) {
    const [{ data: tasks }, { data: wants }, { data: team }] = await Promise.all([
      supabase.from('project_tasks').select('*').eq('project_id', id).order('position').order('created_at'),
      supabase.from('project_task_wants').select('task_id,user_id'),
      manage ? supabase.rpc('prj_team', { p_project: id }) : Promise.resolve({ data: [] }),
    ]);
    const names = Object.fromEntries([...(people || []), ...(team || [])].map((x) => [x.id, x.name]));
    work = { tasks: tasks || [], wants: wants || [], team: team || [], names };
  }
  const stepAt = STEPS.indexOf(p.status);
  const due = (invoices || []).filter((i) => i.status === 'sent');

  return (
    <>
      <p><a href="/projects">← All projects</a></p>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #e8701a, #2a1a0c)' }}>
        <p className="pill">{PROJECT_STATUS[p.status]}{p.service ? ` · ${p.service}` : ''}</p>
        <h1>{p.title}</h1>
        <p style={{ margin: 0, opacity: .9 }}>
          {!isClient && who[p.client_id] ? `Client: ${who[p.client_id].name} (${who[p.client_id].member_id}) · ` : ''}
          Lead: {p.lead_id ? name(p.lead_id) : 'being assigned'}
          {p.due_date ? ` · Due ${day(p.due_date)}` : ''}
        </p>
      </section>

      <div className="card">
        <ol className="steps">
          {STEPS.map((s, i) => <li key={s} className={i < stepAt ? 'done' : i === stepAt ? 'now' : ''}>{PROJECT_STATUS[s]}</li>)}
        </ol>
        <div className="bar" style={{ marginTop: 14 }}><span style={{ width: `${p.progress}%` }} /></div>
        <p className="muted" style={{ margin: '6px 0 0' }}>{p.progress}% complete{['on_hold', 'cancelled'].includes(p.status) ? ` · ${PROJECT_STATUS[p.status]}` : ''}</p>
        {p.description && <p style={{ whiteSpace: 'pre-wrap' }}><Linkify text={p.description} /></p>}
        {isClient && due.length > 0 && <p><a className="btn gold" href="#invoices">{due.length} invoice{due.length > 1 ? 's' : ''} due</a></p>}
      </div>

      {work && <ProjectWork project={p} {...work} me={user.id} manage={manage} />}

      <div className="split">
        <div>
          <div className="card" id="messages">
            <h2>Messages</h2>
            {!(messages || []).length && <p className="muted">No messages yet. Questions, feedback and approvals go here.</p>}
            <div className="thread">
              {(messages || []).map((m) => (
                <div key={m.id} className={`bubble ${m.sender_id === user.id ? 'mine' : ''}`}>
                  <div className="muted" style={{ fontSize: '.8rem' }}>{name(m.sender_id)}{who[m.sender_id] && m.sender_id !== user.id && who[m.sender_id].account_type !== 'neighbor' ? ` · ${label(who[m.sender_id].account_type)}` : ''} · {when(m.created_at)}</div>
                  <div style={{ whiteSpace: 'pre-wrap' }}><Linkify text={m.body} /></div>
                </div>
              ))}
            </div>
            <MessageBox projectId={p.id} />
          </div>

          <div className="card">
            <h2>Updates</h2>
            {(updates || []).map((u) => (
              <div key={u.id} className="timeline">
                <div className="muted" style={{ fontSize: '.85rem' }}>{when(u.created_at)} · {name(u.author_id)}{u.status ? ` · ${PROJECT_STATUS[u.status]}` : ''}{u.progress != null ? ` · ${u.progress}%` : ''}</div>
                <div style={{ whiteSpace: 'pre-wrap' }}><Linkify text={u.body} /></div>
              </div>
            ))}
          </div>
        </div>

        <div>
          {manage && <PostUpdate project={p} />}

          {(partners.length > 0 || candidates.length > 0) && (
            <div className="card">
              <h2>Project team</h2>
              <p className="muted" style={{ marginTop: 0 }}>Kinfolk partners and Residents on this project can see messages and files, not invoices.</p>
              {candidates.length > 0 ? <ProjectPartners projectId={p.id} partners={partners} candidates={candidates} />
                : partners.map((x) => <div key={x.id} className="file-row"><span>🤝 {x.id === user.id ? 'You' : x.name}</span></div>)}
            </div>
          )}

          <div className="card">
            <h2>Files</h2>
            {!(files || []).length && <p className="muted">No files yet. Share links to Drive folders, drafts and finals here.</p>}
            {(files || []).map((f) => (
              <div key={f.id} className="file-row">
                <div><a href={f.url} target="_blank" rel="noopener noreferrer"><b>📎 {f.name}</b></a>
                  <div className="muted" style={{ fontSize: '.85rem' }}>{name(f.added_by)} · {day(f.created_at)}{f.note ? ` · ${f.note}` : ''}</div></div>
                {(manage || f.added_by === user.id) && <RemoveFile id={f.id} />}
              </div>
            ))}
            <AddFile projectId={p.id} />
          </div>

          <div className="card" id="invoices">
            <h2>Invoices</h2>
            {!(invoices || []).length && <p className="muted">No invoices yet.</p>}
            {(invoices || []).map((i) => (
              <div key={i.id} className="file-row">
                <div>
                  <b>{i.number}</b> <span className={`pill ${pillFor(i.status)}`}>{INVOICE_STATUS[i.status]}</span>
                  <div>{i.description}</div>
                  <div className="muted" style={{ fontSize: '.85rem' }}>{money(i.amount, i.currency)}{i.due_date ? ` · due ${day(i.due_date)}` : ''}{i.paid_at ? ` · paid ${day(i.paid_at)}` : ''}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  {isClient && i.status === 'sent' && i.pay_link && <a className="btn gold sm" href={i.pay_link} target="_blank" rel="noopener noreferrer">Pay now</a>}
                  {manage && <InvoiceActions invoice={i} />}
                </div>
              </div>
            ))}
            {manage && <InvoiceEditor clientId={p.client_id} projectId={p.id} />}
          </div>
        </div>
      </div>
    </>
  );
}
