import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { SITE_URL } from '@/lib/site';
import HandoverStudio from '@/components/HandoverStudio';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Handed over | Neighborhood Portal' };

export default async function Handover({ params }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/handover/${id}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const { data: h } = await supabase.from('handovers').select('*').eq('id', id).maybeSingle();
  if (!h) notFound();
  const [{ data: posts }, { data: people }, { data: contacts }] = await Promise.all([
    supabase.from('handover_posts').select('*').eq('handover_id', id).order('created_at', { ascending: false }).limit(300),
    supabase.rpc('ho_people', { p_id: id }), supabase.rpc('chat_contacts'),
  ]);
  const work = h.project_id ? [`/projects/${h.project_id}`, 'Open the project'] : h.book_id ? [`/books/${h.book_id}`, 'Open the book'] : h.business_id ? [h.business_id === user.id ? '/business' : `/business/${h.business_id}`, 'Open the business'] : null;
  return (
    <>
      <p className="row-actions" style={{ justifyContent: 'space-between' }}><a href="/handover">← Handed over</a>{work && <a href={work[0]}>{work[1]}</a>}</p>
      <HandoverStudio h={h} posts={(posts || []).reverse()} people={people || []} contacts={contacts || []} me={user.id} holds={h.holder_id === user.id} desk={isDesk(profile)} site={SITE_URL} />
    </>
  );
}
