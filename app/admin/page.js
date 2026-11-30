import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isOwnerAdmin } from '@/lib/roles';
import PeopleTable from '@/components/PeopleTable';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login');
  if (!isOwnerAdmin(profile)) return <div className="card"><h1>Owner controls</h1><p>Only the Owner and Admins can open this page.</p></div>;
  const { data: people } = await supabase.from('profiles').select('id,email,professional_name,account_type,supervisor_id,created_at').order('created_at', { ascending: false });
  return (
    <>
      <h1>Owner Controls</h1>
      <p className="muted">Set each person's account type and their supervisor or mentor. Only you can create staff and leadership accounts.</p>
      <PeopleTable people={people || []} me={profile} />
    </>
  );
}
