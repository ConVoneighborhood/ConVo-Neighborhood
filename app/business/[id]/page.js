import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { label } from '@/lib/roles';
import BusinessPackaging from '@/components/BusinessPackaging';

export const dynamic = 'force-dynamic';

export default async function MemberBusiness({ params }) {
  const { id } = await params;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/business/${id}`);
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  if (id === user.id) redirect('/business');
  const { data: can } = await supabase.rpc('bp_can_manage', { p_user: id });
  if (!can) notFound();
  const { data: pipe } = await supabase.rpc('bp_pipeline');
  const r = (pipe || []).find((x) => x.user_id === id);
  const links = { job_seeker: `/career/${id}`, resident: `/hq/${id}`, kinfolk: '/kinfolk#partners' };
  return (
    <>
      <p><a href="/business/pipeline">← Business Packaging pipeline</a></p>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #a87508, #2a1a0c)' }}>
        <p className="pill">{r ? `${label(r.account_type)} · ${r.member_id}` : 'Member'}</p>
        <h1>{r?.name || 'Member'}</h1>
        {r && <p style={{ margin: 0, opacity: .92 }}>CVN helper: {r.helper || 'the desk'}{r.paying ? ' · paying' : ''}{links[r.account_type] ? <> · <a href={links[r.account_type]} style={{ color: '#fff' }}>open their workstation</a></> : null}</p>}
      </section>
      <BusinessPackaging supabase={supabase} userId={id} viewer={profile} />
    </>
  );
}
