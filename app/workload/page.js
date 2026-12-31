import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isStaff } from '@/lib/roles';
import Workload from '@/components/Workload';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Workload | ConVo Neighborhood' };

export default async function WorkloadPage() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/workload');
  const desk = isDesk(profile);
  if (!profile || profile.status !== 'approved' || !(desk || isStaff(profile) || profile.account_type === 'resident')) redirect('/dashboard');
  const [{ data: jobs, error }, { data: rhythm }] = await Promise.all([supabase.rpc('work_board'), supabase.rpc('work_rhythm')]);
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #a87508, #2a1a0c)' }}>
        <h1>Workload</h1>
        <p style={{ margin: 0, opacity: .92 }}>Every order in line, what we can take this week, and how long the work really takes.</p>
      </section>
      {error || !rhythm ? <p className="error">The workload did not load. Refresh to try again.</p> : <Workload jobs={jobs || []} rhythm={rhythm} desk={desk} />}
    </>
  );
}
