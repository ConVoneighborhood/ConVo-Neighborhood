import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isStaff, isDesk, isMaster } from '@/lib/roles';
import BoardStation from '@/components/BoardStation';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Board Station | Neighborhood Portal' };

// The digital board station: every contractor's and leader's work station. The boards (branding board,
// office brand portals and anything else) are set by the Owner in Configure → Board Station, and open
// here in a frame next to the portal's own tools.
export default async function Station() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/station');
  if (!(isStaff(profile) || isDesk(profile))) {
    return <div className="card"><h1>Board Station</h1><p>The Board Station is the work station for CVN contractors and leadership. Once your account is approved for the team, it opens here.</p></div>;
  }
  const { data } = await supabase.from('cvn_settings').select('value').eq('key', 'boards').maybeSingle();
  const v = data?.value || {};
  const boards = [1, 2, 3, 4, 5, 6]
    .map((i) => ({ name: (v[`board${i}_name`] || '').trim(), url: (v[`board${i}_url`] || '').trim() }))
    .filter((b) => /^https:\/\//i.test(b.url))
    .map((b, i) => ({ ...b, name: b.name || `Board ${i + 1}` }));
  const tools = [
    ['/dashboard', 'Workstation', 'Your home in the portal'],
    ['/projects', 'Projects', 'Client work and deadlines'],
    ['/messages', 'Messages', 'Chat, groups and video calls'],
    ['/meetings', 'Meetings', 'Scheduled video meetings'],
    ['/reviews', 'Review tools', 'Grading and sign-offs'],
    ['/books', 'Library', 'Every CVN book, by shelf'],
    ...(isDesk(profile) ? [['/admin', 'Command Deck', 'Members and approvals']] : []),
    ...(isMaster(profile) ? [['/configure/boards', 'Set up boards', 'Add or change the boards']] : []),
  ];
  return (
    <>
      <section className="hero">
        <p className="pill">Open 24/7 · CVN team</p>
        <h1>🖥 Board Station</h1>
        <p style={{ margin: 0, opacity: .92 }}>Your digital work station: the branding board, our office brand portals and every portal tool in one place.</p>
      </section>
      <div className="card">
        {boards.length
          ? <BoardStation boards={boards} />
          : <p>No boards are connected yet. {isMaster(profile) ? <a href="/configure/boards">Add the branding board and office portals</a> : 'The Owner will connect the branding board and office portals here.'}</p>}
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Portal tools</h2>
        <ul className="station-tools">
          {tools.map(([href, name, text]) => <li key={href}><a href={href}><strong>{name}</strong><span className="muted">{text}</span></a></li>)}
        </ul>
      </div>
    </>
  );
}
