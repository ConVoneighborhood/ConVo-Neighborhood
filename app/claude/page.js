import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk, isMaster } from '@/lib/roles';
import { deskData } from '@/lib/googleDesk';
import ClaudeDesk from '@/components/ClaudeDesk';
import GoogleDesk from '@/components/GoogleDesk';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Claude desk | Neighborhood Portal' };

export default async function Claude({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/claude');
  const { data: team } = await supabase.rpc('cafe_team');
  if (!team) redirect('/dashboard');
  const ask = (await searchParams)?.ask;
  const [{ data: chats }, google] = await Promise.all([
    supabase.from('claude_chats').select('id,title,messages,updated_at').order('updated_at', { ascending: false }).limit(30), deskData(supabase),
  ]);
  return (
    <>
      <ClaudeDesk chats={chats || []} ask={typeof ask === 'string' ? ask.slice(0, 2000) : ''} connected={!!process.env.ANTHROPIC_API_KEY} owner={isMaster(profile)} />
      <GoogleDesk {...google} desk={isDesk(profile)} full />
    </>
  );
}
