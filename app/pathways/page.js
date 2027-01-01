import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isStaff } from '@/lib/roles';
import Pathways from '@/components/Pathways';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Software Internet Pathways | ConVo Neighborhood' };

export default async function PathwaysPage({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/pathways');
  const desk = isDesk(profile);
  if (!profile || profile.status !== 'approved' || !(desk || isStaff(profile) || profile.account_type === 'resident')) redirect('/dashboard');
  const sp = await searchParams;
  const [{ data: sites, error }, { data: done }, { data: drafts }, { data: people }] = await Promise.all([
    supabase.from('path_sites').select('*').eq('active', true).order('position'),
    supabase.from('path_done').select('site_id,step').eq('user_id', user.id),
    supabase.from('path_drafts').select('*').order('updated_at', { ascending: false }).limit(200),
    desk ? supabase.from('profiles').select('id,professional_name').eq('status', 'approved') : Promise.resolve({ data: [] }),
  ]);
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #0f5257, #2a1a0c)' }}>
        <h1>Software Internet Pathways</h1>
        <p style={{ margin: 0, opacity: .92 }}>How we build software, step by step, for every business we help. Learn it, practice it here, then send your work in.</p>
      </section>
      {error ? <p className="error">This page did not load. Refresh to try again.</p>
        : <Pathways sites={sites || []} done={done || []} drafts={drafts || []} me={user.id} desk={desk} names={Object.fromEntries((people || []).map((p) => [p.id, p.professional_name]))} start={{ tab: sp?.tab, site: sp?.site }} />}
    </>
  );
}
