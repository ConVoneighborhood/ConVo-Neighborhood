import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { deskData } from '@/lib/googleDesk';
import GoogleDesk from '@/components/GoogleDesk';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Google desk | Neighborhood Portal' };
export default async function Workspace() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/workspace');
  const { data: team } = await supabase.rpc('cafe_team');
  if (!team) redirect('/dashboard');
  return <GoogleDesk {...await deskData(supabase)} desk={isDesk(profile)} full />;
}
