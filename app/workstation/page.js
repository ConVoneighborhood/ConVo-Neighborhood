import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isStaff, isDesk, isMaster } from '@/lib/roles';
import { hasWorkstation, PORTAL_APPS } from '@/lib/workstation';
import Workstation from '@/components/Workstation';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Virtual Workstation | ConVo Neighborhood' };

export default async function WorkstationPage() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/workstation');
  if (!hasWorkstation(profile)) redirect('/dashboard');
  const master = isMaster(profile);
  const staff = isStaff(profile) || isDesk(profile);

  // Which portal pages this person may open as windows.
  const allowed = Object.fromEntries(PORTAL_APPS.map((a) => [a.key,
    a.master ? master : a.desk ? isDesk(profile) : a.staff ? staff : a.resident ? profile.account_type === 'resident' : true]));

  const [{ data: lay, error: layErr }, { data: logins }, tasksRes] = await Promise.all([
    supabase.from('workstation_layouts').select('layout').eq('user_id', user.id).maybeSingle(),
    supabase.from('platform_logins').select('platform').eq('user_id', user.id),
    master ? supabase.from('owner_tasks').select('*').order('position') : Promise.resolve({ data: [] }),
  ]);

  return (
    <Workstation
      me={{ id: user.id, professional_name: profile.professional_name, account_type: profile.account_type }}
      master={master}
      allowed={allowed}
      initialLayout={lay?.layout || null}
      saved={(logins || []).map((l) => l.platform)}
      tasks={tasksRes.data || []}
      layoutTable={!layErr}
    />
  );
}
