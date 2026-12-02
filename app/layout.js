import './globals.css';
import { getSession } from '@/lib/supabase/server';
import { isStaff, isDesk } from '@/lib/roles';

export const metadata = { title: 'ConVo Neighborhood Portal', description: 'ConVo is Conversation — the CVN workstation portal.' };

export default async function RootLayout({ children }) {
  let profile = null, unread = 0;
  try {
    const s = await getSession();
    profile = s.profile;
    if (profile) {
      const { count } = await s.supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', profile.id).is('read_at', null);
      unread = count || 0;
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
                {profile.status === 'approved' && (['neighbor', 'kinfolk'].includes(profile.account_type) || isDesk(profile) || isStaff(profile)) && <a href="/projects">Projects</a>}
                {profile.status === 'approved' && (profile.account_type === 'neighbor' || isDesk(profile)) && <a href="/invoices">Invoices</a>}
                {(profile.account_type === 'resident' || isStaff(profile)) && <a href="/onboarding">Onboarding</a>}
                {isStaff(profile) && <a href="/mentor">Mentor</a>}
                {isDesk(profile) && <a href="/admin">{profile.account_type === 'admin_assistant' ? 'Control Desk' : 'Command Deck'}</a>}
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
      </body>
    </html>
  );
}
