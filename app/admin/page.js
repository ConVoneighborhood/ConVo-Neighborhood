import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import CommandDeck from '@/components/CommandDeck';
import { ChairPanel } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login');
  if (!isDesk(profile)) return <div className="card"><h1>Command Deck</h1><p>Only the Owner, Part Owners, Admins and Admin Executives can open this page.</p></div>;
  const [{ data: people }, { data: alerts }, { data: deps }] = await Promise.all([
    supabase.from('profiles').select('id,member_id,member_no,email,professional_name,account_type,status,approved_by,approved_at,paying,country,region,department,role_category,notes,supervisor_id,created_at,chair,chair_since,chair_invited_at').order('member_no'),
    supabase.from('notifications').select('*').eq('user_id', user.id).is('read_at', null).order('created_at', { ascending: false }).limit(8),
    supabase.from('cvn_departments').select('name').eq('active', true).order('position'),
  ]);
  const owner = profile.account_type === 'owner';
  return (
    <>
      <CommandDeck people={people || []} me={profile} alerts={alerts || []} departments={(deps || []).map((d) => d.name)} />
      {(owner || profile.chair) && <div className="card" id="chair"><h2>⭐ Admin Executives</h2><ChairPanel people={(people || []).filter((p) => p.status === 'approved')} owner={owner} meId={user.id} /></div>}
    </>
  );
}
