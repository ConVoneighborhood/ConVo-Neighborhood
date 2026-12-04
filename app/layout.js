import './globals.css';
import { getSession } from '@/lib/supabase/server';
import { isStaff, isDesk, isMaster } from '@/lib/roles';

export const metadata = { title: 'ConVo Neighborhood Portal', description: 'ConVo is Conversation — the CVN workstation portal.' };

export default async function RootLayout({ children }) {
  let profile = null, unread = 0, career = false, firm = null, chatUnread = 0, books = false;
  try {
    const s = await getSession();
    profile = s.profile;
    const { data: f } = await s.supabase.from('cvn_settings').select('value').eq('key', 'firm').maybeSingle();
    firm = f?.value || null;
    if (profile) {
      const { count } = await s.supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', profile.id).is('read_at', null);
      unread = count || 0;
      const { count: bc } = await s.supabase.from('books').select('id', { count: 'exact', head: true });
      books = (bc || 0) > 0;
      const { data: cu } = await s.supabase.rpc('chat_unread_total');
      chatUnread = Number(cu || 0);
      const { data: c } = await s.supabase.from('career_profiles').select('user_id').eq('user_id', profile.id).maybeSingle();
      career = !!c;
    }
  } catch {}
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <div className="wrap">
            <a href="/" className="brand"><span className="coin">🤝</span> ConVo Neighborhood</a>
            {profile ? (
              <>
                <a href="/dashboard">Workstation</a>
                {profile.status === 'approved' && <a href="/messages" aria-label={`Messages, ${chatUnread} unread`}>💬 Messages{chatUnread > 0 && <span className="badge">{chatUnread}</span>}</a>}
                {profile.status === 'approved' && (['neighbor', 'kinfolk'].includes(profile.account_type) || isDesk(profile) || isStaff(profile)) && <a href="/projects">Projects</a>}
                {profile.status === 'approved' && (profile.account_type === 'neighbor' || isDesk(profile)) && <a href="/invoices">Invoices</a>}
                {profile.status === 'approved' && (career || profile.account_type === 'job_seeker') && <a href="/career">Career</a>}
                {(isDesk(profile) || isStaff(profile)) && <a href="/career/pipeline">Job Seekers</a>}
                {profile.status === 'approved' && (profile.account_type === 'kinfolk' || isDesk(profile) || isStaff(profile)) && <a href="/kinfolk">Alliance Hall</a>}
                {profile.status === 'approved' && profile.account_type === 'resident' && <a href="/hq">Hero HQ</a>}
                {profile.status === 'approved' && <a href="/business">Business</a>}
                {(isDesk(profile) || isStaff(profile) || books) && <a href="/books">📚 Books</a>}
                {profile.status === 'approved' && <a href="/shop">Services</a>}
                {(isDesk(profile) || isStaff(profile)) && <a href="/hq/roster">SE Roster</a>}
                {(profile.account_type === 'resident' || isStaff(profile)) && <a href="/onboarding">Onboarding</a>}
                {isStaff(profile) && <a href="/mentor">Mentor</a>}
                {isDesk(profile) && <a href="/admin">{profile.account_type === 'admin_assistant' ? 'Control Desk' : 'Command Deck'}</a>}
                {isMaster(profile) && <a href="/configure" style={{ color: '#f6d36b', fontWeight: 700 }}>⚙ Configure</a>}
                <a href="/notifications" aria-label={`Notifications, ${unread} unread`}>🔔{unread > 0 && <span className="badge">{unread}</span>}</a>
                <form action="/auth/signout" method="post" style={{ margin: 0 }}><button className="btn ghost" style={{ padding: '6px 14px', color: '#fbf3e1' }}>Sign out</button></form>
              </>
            ) : (
              <>
                <a href="/login">Log in</a>
                <a href="/register" className="btn" style={{ padding: '6px 16px' }}>Join the Neighborhood</a>
              </>
            )}
          </div>
        </header>
        <div className="groove" />
        <main className="wrap">{children}</main>
        <footer className="sitefoot">
          <div className="wrap">
            <b>{firm?.name || 'ConVo Neighborhood'}</b> · {firm?.tagline || 'Think for the future.'}
            {firm?.city ? ` · ${firm.city}` : ''}{firm?.email ? <> · <a href={`mailto:${firm.email}`}>{firm.email}</a></> : null}
            {firm?.website ? <> · <a href={firm.website}>Website</a></> : null}
          </div>
        </footer>
      </body>
    </html>
  );
}
