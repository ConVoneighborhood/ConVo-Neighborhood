import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isMaster, isStaff } from '@/lib/roles';
import { HIRE, FIVERR } from '@/lib/handover';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Fiverr | Neighborhood Portal' };

// Residents hire designers for clients through CVN's Fiverr. Each person signs in at Fiverr with their own invited login;
// the portal never holds a Fiverr password.
export default async function Fiverr() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/fiverr');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  if (!(profile.account_type === 'resident' || isStaff(profile) || isDesk(profile))) return <div className="card"><h1>Fiverr</h1><p>This is for Residents and the CVN team.</p></div>;
  const { data } = await supabase.from('handover_freelancers').select('*, handovers(id,title)').neq('status', 'finished').order('created_at', { ascending: false }).limit(200);
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #b4471a, #2a1a0c)' }}>
        <h1>Fiverr</h1>
        <p style={{ margin: '0 0 14px' }}>Talk with freelancers on behalf of the person who needs the work.</p>
        <a className="btn gold" href={FIVERR} target="_blank" rel="noopener noreferrer">Open Fiverr</a>
      </section>
      <div className="card">
        <h2>Signing in</h2>
        <p>Use your own login from the CVN invite, and sign out there when you finish. No invite yet? Ask the Owner or the Admin Executive.</p>
        {isMaster(profile) && <p><b>For you:</b> in Fiverr Pro, open your profile picture, then Administration, then Account Members, then Invite members. <a href="https://help.fiverr.com/hc/en-us/articles/36982067684753-Account-roles-and-management" target="_blank" rel="noopener noreferrer">Fiverr’s guide</a></p>}
      </div>
      <div className="card">
        <h2>Freelancers working now</h2>
        {!(data || []).length && <p>None yet. Open a handover and add the freelancer there.</p>}
        {(data || []).map((x) => <div key={x.id} className="file-row"><div><b>{x.freelancer}</b>{x.job ? ` · ${x.job}` : ''}<div><a href={`/handover/${x.handovers?.id}`}>{x.handovers?.title}</a></div></div><span className="pill">{HIRE[x.status]}</span></div>)}
      </div>
    </>
  );
}
