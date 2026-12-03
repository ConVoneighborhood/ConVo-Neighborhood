import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import HeroHQ from '@/components/HeroHQ';

export const dynamic = 'force-dynamic';

export default async function HQ() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/hq');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const { data: mine } = await supabase.from('se_roster').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!mine) redirect('/hq/roster');
  return await HeroHQ({ supabase, userId: user.id, viewer: profile });
}
