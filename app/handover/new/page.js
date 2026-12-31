import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import HandoverForm from '@/components/HandoverForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Hand something over | Neighborhood Portal' };
const ID = /^[0-9a-f-]{36}$/;

export default async function NewHandover({ searchParams }) {
  const sp = (await searchParams) || {};
  const pick = ['project', 'book', 'business'].find((k) => ID.test(sp[k] || ''));
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/handover/new${pick ? `?${pick}=${sp[pick]}` : ''}`)}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  let start = {};
  if (pick === 'project') {
    const { data: p } = await supabase.from('projects').select('id,title,progress,due_date').eq('id', sp.project).maybeSingle();
    if (p) start = { project_id: p.id, title: p.title.slice(0, 120), progress: p.progress, due_date: p.due_date || '' };
  } else if (pick === 'book') {
    const { data: b } = await supabase.from('books').select('id,title,deadline').eq('id', sp.book).maybeSingle();
    if (b) start = { book_id: b.id, title: b.title.slice(0, 120), due_date: b.deadline || '' };
  } else if (pick === 'business') {
    const { data: b } = await supabase.from('bp_members').select('user_id,business_name').eq('user_id', sp.business).maybeSingle();
    if (b) start = { business_id: b.user_id, title: (b.business_name || '').slice(0, 120) };
  }
  const { data: contacts } = await supabase.rpc('chat_contacts');
  return (
    <>
      <p><a href="/handover">← Handed over</a></p>
      <h1>Hand it over</h1>
      <HandoverForm start={start} contacts={contacts || []} me={user.id} />
    </>
  );
}
