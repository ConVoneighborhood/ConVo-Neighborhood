import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import BusinessPackaging from '@/components/BusinessPackaging';

export const dynamic = 'force-dynamic';

export default async function Business() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/business');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const { data: pipe } = await supabase.rpc('bp_pipeline');
  const helping = (pipe || []).filter((r) => r.user_id !== user.id);
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #a87508, #2a1a0c)' }}>
        <p className="pill">ConVo Neighborhood · think for the future</p>
        <h1>Business Packaging</h1>
        <p style={{ margin: 0, opacity: .92 }}>Your business or side hustle, packaged step by step with CVN. Open to everyone in the Neighborhood.</p>
      </section>
      {(isDesk(profile) || helping.length > 0) && (
        <div className="card"><p style={{ margin: 0 }}><b>{helping.filter((r) => r.opt_in).length}</b> members in Business Packaging. <a className="btn sm" href="/business/pipeline">Open the Business Packaging pipeline</a></p></div>
      )}
      <BusinessPackaging supabase={supabase} userId={user.id} viewer={profile} />
    </>
  );
}
