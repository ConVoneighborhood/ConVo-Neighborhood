import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isMaster, label } from '@/lib/roles';
import { TABLE_GROUPS } from '@/lib/configure';
import { Broadcast, ChairPanel, MasterToggle } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';

const SECTIONS = [
  ['/admin/inbox', '📥', 'Website inbox', 'Messages and applications from the website forms'],
  ['/admin', '🛡️', 'Command Deck', 'Approvals, member registry, roles, paying'],
  ['/projects', '🏡', 'Projects', 'Every Neighbor project, files, messages'],
  ['/invoices', '🧾', 'Invoices', 'All invoices, send, mark paid'],
  ['/career/pipeline', '🚀', 'Job Seekers', 'Career pipeline, consultants'],
  ['/business/pipeline', '🏪', 'Business Packaging', 'Everyone building a business'],
  ['/hq/roster', '🦸', 'SE Roster', 'Residents, chapters, tasks, alerts'],
  ['/kinfolk', '🤝', 'Alliance Hall', 'Partners, referrals, meetings'],
  ['/onboarding', '📚', 'Onboarding', 'All 36 tests, every stage open'],
  ['/reviews', '✍️', 'Review tools', 'Grading, sign-offs, supervisor forms'],
  ['/books', '📚', 'Library', 'Every book by shelf, ghostwriting, compliance checklist, OCD import'],
  ['/station', '🖥', 'Board Station', 'The team’s digital work station'],
  ['/messages', '💬', 'Messages', 'Chat, groups and video calls'],
  ['/meetings', '🗓', 'Meetings', 'Scheduled video meetings'],
  ['/shop', '🛍', 'Services (member view)', 'What members see and request'],
  ['/checklists', '☑️', 'Checklists', 'Handbooks for every group, marketing analyst, social platforms'],
  ['/typing', '⌨️', 'Typing Room', 'Practice, free typing sites, certificates to review'],
  ['/claude', '✨', 'Claude desk', 'Build with Claude beside your Google files'],
  ['/notifications', '🔔', 'Notifications', 'Your alerts'],
];

export default async function Configure() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/configure');
  if (!isMaster(profile)) return <div className="card"><h1>Configure</h1><p>Configure is the master control center. Only the Owner and members the Owner gives master access can open it.</p></div>;
  const owner = profile.account_type === 'owner';
  const [{ data: tables }, { data: people }] = await Promise.all([
    supabase.rpc('cfg_tables'),
    supabase.from('profiles').select('id,professional_name,member_id,account_type,status,is_master,chair,chair_since,chair_invited_at').eq('status', 'approved').order('member_no'),
  ]);
  const { count: newRequests } = await supabase.from('service_requests').select('id', { count: 'exact', head: true }).eq('status', 'new');
  const PANELS = [
    ['/configure/firm', '🏢', 'Firm profile & brand', 'Name, tagline, contact, colors, socials'],
    ['/configure/services', '🛍', 'Services & pricing', 'What CVN sells: anyone can buy'],
    ['/configure/requests', '📥', 'Service requests', `${newRequests || 0} new · turn requests into projects`],
    ['/configure/departments', '🏛', 'Departments', 'Branding, Consulting, Software Engineering…'],
    ['/configure/boards', '🖥', 'Board Station', 'Branding board and office portals for the team'],
    ['/configure/rules', '📏', 'Rules & thresholds', 'SE check-ins, onboarding pass mark, rapport'],
    ['/configure/integrations', '🔌', 'Integrations', 'Supabase, Google, Vercel, Stripe, profitize.ai…'],
    ['/configure/claude', '✨', 'Claude desk', 'Turn it on, daily limits, usage'],
    ['/configure/activity', '🧾', 'Activity log', 'Who changed what, and when'],
  ];
  const counts = Object.fromEntries((tables || []).map((t) => [t.table_name, t.row_count]));
  const masters = (people || []).filter((p) => p.account_type === 'owner' || p.is_master);

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #b3261e, #2a1a0c)' }}>
        <p className="pill">Master control center · CVN</p>
        <h1>⚙ Configure</h1>
        <p style={{ margin: 0, opacity: .92 }}>Full master access: open, clean up, correct and add to anything on the platform. Masters: {masters.map((m) => m.professional_name).join(' & ')}.</p>
      </section>

      <nav className="tabs">
        {[['panels', 'Control panels'], ['sections', 'Every section'], ['data', 'Platform data'], ['broadcast', 'Message everyone'], ['chair', 'Admin Executives'], ['masters', 'Master access']].map(([k, v]) => <a key={k} href={`#${k}`}>{v}</a>)}
      </nav>

      {(owner || profile.chair) && <div className="card" id="chair">
        <h2>⭐ Admin Executives</h2>
        <p className="muted" style={{ marginTop: 0 }}>Invite a Resident, partner or team member. There is no limit. They keep their own portal and get full access when they accept.</p>
        <ChairPanel people={people || []} owner={owner} meId={user.id} />
      </div>}

      <div className="card" id="panels">
        <h2>Control panels</h2>
        <p className="muted" style={{ marginTop: 0 }}>Run the firm: branding, consulting and software engineering, open to anyone who wants to buy.</p>
        <div className="grid">
          {PANELS.map(([href, icon, name, what]) => (
            <a key={href} href={href} className="card project-card" style={{ margin: 0, borderTop: '6px solid #b3261e' }}><b>{icon} {name}</b><p className="muted" style={{ margin: '4px 0 0', fontSize: '.9rem' }}>{what}</p></a>
          ))}
        </div>
      </div>

      <div className="card" id="sections">
        <h2>Every section</h2>
        <p className="muted" style={{ marginTop: 0 }}>As a master, every workstation and tool is open to you, with nothing locked.</p>
        <div className="grid">
          {SECTIONS.map(([href, icon, name, what]) => (
            <a key={href} href={href} className="card project-card" style={{ margin: 0 }}><b>{icon} {name}</b><p className="muted" style={{ margin: '4px 0 0', fontSize: '.9rem' }}>{what}</p></a>
          ))}
        </div>
      </div>

      <div className="card" id="data">
        <h2>Platform data</h2>
        <p className="muted" style={{ marginTop: 0 }}>Open any part of the platform's database to view, correct, add or delete records. Changes are live right away, so take care when deleting.</p>
        {TABLE_GROUPS.map(([group, list]) => (
          <div key={group} style={{ marginBottom: 14 }}>
            <h3 style={{ marginBottom: 6 }}>{group}</h3>
            <div className="row-actions">
              {list.filter(([t]) => t in counts).map(([t, name]) => <a key={t} className="btn ghost sm" href={`/configure/data/${t}`}>{name} <span className="muted">({counts[t]})</span></a>)}
            </div>
          </div>
        ))}
        {(() => {
          const known = new Set(TABLE_GROUPS.flatMap(([, l]) => l.map(([t]) => t)));
          const other = (tables || []).filter((t) => !known.has(t.table_name));
          return other.length ? <div><h3 style={{ marginBottom: 6 }}>Other</h3><div className="row-actions">{other.map((t) => <a key={t.table_name} className="btn ghost sm" href={`/configure/data/${t.table_name}`}>{t.table_name} <span className="muted">({t.row_count})</span></a>)}</div></div> : null;
        })()}
      </div>

      <div className="card" id="broadcast">
        <h2>📣 Message everyone at once</h2>
        <p className="muted" style={{ marginTop: 0 }}>Sends a notification to every approved member, or only the groups you pick.</p>
        <Broadcast />
      </div>

      <div className="card" id="masters">
        <h2>Master access</h2>
        <p className="muted" style={{ marginTop: 0 }}>Masters have full editing access to everything. {owner ? 'Only you, the Owner, can grant or remove it.' : 'Only the Owner can grant or remove it.'}</p>
        {(people || []).map((p) => {
          const on = p.account_type === 'owner' || p.is_master;
          return (
            <div key={p.id} className="file-row" style={{ alignItems: 'center' }}>
              <span>{on ? '👑 ' : ''}<b>{p.professional_name}</b> <span className="muted">· {p.member_id} · {label(p.account_type)}</span></span>
              {p.chair ? <span className="pill ok">Admin Executive</span> : owner && p.account_type !== 'owner' ? <MasterToggle person={p} on={!!p.is_master} /> : on ? <span className="pill ok">Master</span> : null}
            </div>
          );
        })}
      </div>
    </>
  );
}
