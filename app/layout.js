import './globals.css';
import { getSession } from '@/lib/supabase/server';
import { isStaff, isOwnerAdmin } from '@/lib/roles';

export const metadata = { title: 'ConVo Neighborhood Portal', description: 'ConVo is Conversation — the CVN workstation portal.' };

export default async function RootLayout({ children }) {
  let profile = null;
  try { ({ profile } = await getSession()); } catch {}
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <div className="wrap">
            <a href="/" className="brand"><span className="coin">🤝</span> ConVo Neighborhood</a>
            {profile ? (
              <>
                <a href="/dashboard">Workstation</a>
                {(profile.account_type === 'resident' || isStaff(profile)) && <a href="/onboarding">Onboarding</a>}
                {isStaff(profile) && <a href="/mentor">Mentor</a>}
                {isOwnerAdmin(profile) && <a href="/admin">Admin</a>}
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
