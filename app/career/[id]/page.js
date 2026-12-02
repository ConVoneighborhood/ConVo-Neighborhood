import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import CareerCenter from '@/components/CareerCenter';

export const dynamic = 'force-dynamic';

export default async function MemberCareer({ params }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/career/${id}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  if (id === user.id) redirect('/career');
  const center = await CareerCenter({ supabase, userId: id, viewer: profile, profile });
  if (!center) notFound();
  return <><p><a href="/career/pipeline">← Job seeker pipeline</a></p>{center}</>;
}
