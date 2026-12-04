import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import Messenger from '@/components/Messenger';

export const dynamic = 'force-dynamic';

export default async function Messages({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/messages');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const sp = await searchParams;
  let start = sp?.c || null;
  if (!start && sp?.to) {
    const { data } = await supabase.rpc('chat_open_direct', { p_user: sp.to });
    if (data) start = data;
  }
  const [{ data: inbox }, { data: contacts }] = await Promise.all([supabase.rpc('chat_inbox'), supabase.rpc('chat_contacts')]);
  return <Messenger me={{ id: user.id, name: profile.professional_name }} initialInbox={inbox || []} contacts={contacts || []} initialConv={start} />;
}
