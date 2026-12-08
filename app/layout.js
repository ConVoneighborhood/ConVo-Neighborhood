import './globals.css';
import { getSession } from '@/lib/supabase/server';
import { isStaff, isDesk, isMaster } from '@/lib/roles';
import { SITE_URL, PORTAL_HOST } from '@/lib/site';
import { hasWorkstation } from '@/lib/workstation';
import WelcomeSplash from '@/components/WelcomeSplash';

export const metadata = { title: 'Neighborhood Portal | ConVo Neighborhood', description: 'ConVo is Conversation — the CVN workstation portal.', icons: { icon: '/favicon.png' } };

// Anyone on the portal app's own Vercel address is sent to the same page on the website's address.
const sendHome = `if(location.hostname===${JSON.stringify(PORTAL_HOST)})location.replace(${JSON.stringify(SITE_URL)}+location.pathname+location.search+location.hash);`;
// Portal pages opened inside a Virtual Workstation window drop the site header and footer.
const inFrame = `try{if(window.self!==window.top)document.documentElement.classList.add('in-frame')}catch(e){document.documentElement.classList.add('in-frame')}`;
const year = new Date().getFullYear();

export default async function RootLayout({ children }) {
  let profile = null, signedInAt = null, unread = 0, career = false, firm = null, chatUnread = 0, books = false;
  try {
    const s = await getSession();
    profile = s.profile;
    signedInAt = s.user?.last_sign_in_at || null;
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
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: sendHome }} />
        <script dangerouslySetInnerHTML={{ __html: inFrame }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&family=Open+Sans:wght@400;600;700;800&family=Roboto:wght@500;700;900&display=swap" />
        <meta name="theme-color" content="#EC6D36" />
      </head>
      <body>
        <header className="topbar">
          <div className="wrap">
            <a href="/" className="brand" aria-label="ConVo Neighborhood home"><img src="/images/cvn-coin-256.png" alt="ConVo Neighborhood" width="64" height="64" className="brand-coin" /><span>Neighborhood Portal</span></a>
            {profile ? (
              <nav className="topnav" aria-label="Portal">
                <a href="/dashboard">Workstation</a>
                {hasWorkstation(profile) && <a href="/workstation" className="nav-desk">📺 Dual Screen</a>}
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
              </nav>
            ) : (
              <nav className="topnav" aria-label="Website">
                <a href="/services/">Services</a>
                <a href="/contact/">Contact</a>
                <a href="/login">Log in</a>
                <a href="/register" className="btn" style={{ padding: '6px 16px' }}>Create digital key</a>
              </nav>
            )}
          </div>
        </header>
        <div className="hood-strip" aria-hidden="true" />
        {profile && <WelcomeSplash name={profile.professional_name} signedInAt={signedInAt} />}
        <main className="wrap">{children}</main>
        <footer className="sitefoot">
          <div className="wrap foot-top">
            <a className="foot-brand" href="/">
              <img src="/images/cvn-coin-256.png" alt="ConVo Neighborhood" width="64" height="64" />
              <span>{firm?.tagline || 'We just wanna start the conversation… the rest is history.'}</span>
            </a>
            <ul className="foot-contact">
              <li><a href="tel:+16693867921">+1 (669) 386-7921</a></li>
              <li><a href={`mailto:${firm?.email || 'convoneighborhood@gmail.com'}`}>{firm?.email || 'convoneighborhood@gmail.com'}</a></li>
              <li>{firm?.city || 'Austin, Texas'} and remote</li>
            </ul>
          </div>
          <nav className="wrap foot-links" aria-label="Footer">
            <a href="/">Home</a><a href="/services/">Services</a><a href="/how-we-work/">How we work</a><a href="/neighborhood/">The Neighborhood</a>
            <a href="/support/">Support</a><a href="/contact/">Contact</a><a href="/careers/" className="foot-careers">Careers</a>
          </nav>
          <div className="wrap foot-legal">
            <p>© {year} {firm?.name || 'ConVo Neighborhood'}. Branding • Consulting • Business Development.</p>
            <p><a href="/terms/">Terms of use</a> / <a href="/privacy/">Privacy policy</a></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
