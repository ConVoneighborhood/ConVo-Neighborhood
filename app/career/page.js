import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import CareerCenter from '@/components/CareerCenter';
import { OpenCenter } from '@/components/CareerTools';

export const dynamic = 'force-dynamic';

export default async function Career() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/career');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const { data: mine } = await supabase.from('career_profiles').select('user_id').eq('user_id', user.id).maybeSingle();
  if (mine) {
    return <CareerCenter supabase={supabase} userId={user.id} viewer={profile} profile={profile} />;
  }
  const { data: pipe } = await supabase.rpc('car_pipeline');
  if (isDesk(profile) || (pipe || []).length) redirect('/career/pipeline');
  return (
    <div className="card">
      <h1>Career launchpad</h1>
      <p>Plan your next job with a CVN job consultant: career plan, vision board, coaching sessions and an application tracker.</p>
      <OpenCenter userId={user.id} />
    </div>
  );
}
