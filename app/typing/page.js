import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { TypingTest, Accounts, Certificates, ReviewQueue } from '@/components/TypingRoom';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Typing Room | Neighborhood Portal' };

export default async function Typing() {
  const { supabase, user } = await getSession();
  if (!user) redirect('/login?next=/typing');
  const { data: team } = await supabase.rpc('cafe_team');
  if (!team) redirect('/dashboard');
  const [{ data: platforms }, { data: accounts }, { data: results }, { data: certs }, { data: queue }] = await Promise.all([
    supabase.from('typing_platforms').select('*').eq('active', true).order('position'),
    supabase.from('typing_accounts').select('platform_id,username').eq('user_id', user.id),
    supabase.from('typing_results').select('wpm,accuracy,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(50),
    supabase.from('typing_certificates').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    supabase.rpc('typing_queue'),
  ]);
  return (
    <>
      <h1>Typing Room</h1>
      <nav className="tabs" aria-label="Typing Room"><a href="#practice">Practice</a><a href="#sites">Free typing sites</a><a href="#certificates">My certificates</a>{(queue || []).length > 0 && <a href="#review">Review</a>}</nav>
      <TypingTest results={results || []} />
      <Accounts platforms={platforms || []} accounts={accounts || []} />
      <Certificates platforms={platforms || []} certs={certs || []} userId={user.id} />
      {(queue || []).length > 0 && <ReviewQueue rows={queue} />}
    </>
  );
}
