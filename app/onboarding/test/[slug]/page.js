import { redirect, notFound } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import TestPlayer from '@/components/TestPlayer';

export const dynamic = 'force-dynamic';

export default async function TestPage({ params }) {
  const { slug } = await params;
  const { supabase, user } = await getSession();
  if (!user) redirect('/login');
  const { data: test } = await supabase.from('onboarding_tests').select('*').eq('slug', slug).maybeSingle();
  if (!test) notFound();
  const [{ data: items }, { data: attempts }] = await Promise.all([
    supabase.from('onboarding_items').select('id,position,kind,prompt,help,required,points,options,media,feedback').eq('test_id', test.id).order('position'),
    supabase.from('onboarding_attempts').select('*').eq('test_id', test.id).eq('user_id', user.id).order('attempt_no', { ascending: false }).limit(1),
  ]);
  const latest = attempts?.[0] || null;
  let review = null;
  if (latest && latest.status !== 'in_progress') {
    const { data } = await supabase.from('onboarding_answers').select('item_id,value,is_correct,points_awarded,grader_comment').eq('attempt_id', latest.id);
    review = data || [];
  }
  return <TestPlayer test={test} items={items || []} latest={latest} review={review} />;
}
