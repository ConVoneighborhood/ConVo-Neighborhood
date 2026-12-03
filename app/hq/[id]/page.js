import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import HeroHQ from '@/components/HeroHQ';

export const dynamic = 'force-dynamic';

export default async function SEView({ params }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/hq/${id}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  if (id === user.id) redirect('/hq');
  const hq = await HeroHQ({ supabase, userId: id, viewer: profile });
  if (!hq) notFound();
  return <><p><a href="/hq/roster">← SE roster</a></p>{hq}</>;
}
