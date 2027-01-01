import './globals.css';
import { getSession } from '@/lib/supabase/server';
import { isStaff, isDesk, isMaster, isResident } from '@/lib/roles';
import HoodStrip from '@/components/HoodStrip';
import MailStrip from '@/components/MailStrip';
import PortalMenu from '@/components/PortalMenu';
import HandOverButton from '@/components/HandOverButton';
import { SITE_URL, PORTAL_HOST } from '@/lib/site';

export const metadata = { title: 'Neighborhood Portal | ConVo Neighborhood', description: 'ConVo is Conversation — the CVN workstation portal.', icons: { icon: '/favicon.png' } };

// Anyone on the portal app's own Vercel address is sent to the same page on the website's address.
const sendHome = `if(location.hostname===${JSON.stringify(PORTAL_HOST)})location.replace(${JSON.stringify(SITE_URL)}+location.pathname+location.search+location.hash);`;
const year = new Date().getFullYear();

const SOCIAL = [['tumblr', 'Tumblr'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['x', 'X (Twitter)'], ['tiktok', 'TikTok'], ['facebook', 'Facebook'], ['linkedin', 'LinkedIn'], ['pinterest', 'Pinterest']];

export default async function RootLayout({ children }) {
  let profile = null, unread = 0, career = false, firm = null, chatUnread = 0, books = false, team = false, cafeGuest = false, moneyDesk = false, mail = null, mailUnread = 0, sow = false;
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
      const [{ data: t }, { data: fl }, { count: ac }, { data: sw }] = await Promise.all([
        s.supabase.rpc('cafe_team'), s.supabase.rpc('cvn_in_department', { p_department: 'Financial Literacy' }),
        s.supabase.from('book_access').select('book_id', { count: 'exact', head: true }).eq('user_id', profile.id).eq('status', 'approved'),
        s.supabase.rpc('sow_my_worker'),
      ]);
      team = !!t; moneyDesk = !!fl; cafeGuest = (ac || 0) > 0; sow = !!sw;
      const { data: cu } = await s.supabase.rpc('chat_unread_total');
      chatUnread = Number(cu || 0);
      const { data: c } = await s.supabase.from('career_profiles').select('user_id').eq('user_id', profile.id).maybeSingle();
      career = !!c;
      // The running email numbers: the Owner, Admin Executive, staff and contractors.
      if (profile.status === 'approved' && (profile.account_type === 'resident' || isStaff(profile))) {
        const [{ data: mm }, { data: mu }] = await Promise.all([s.supabase.rpc('mail_metrics', { p_days: 1 }), s.supabase.rpc('mail_unread')]);
        mail = mm; mailUnread = Number(mu || 0);
      }
    }
  } catch {}
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: sendHome }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Merriweather:wght@400;700&family=Open+Sans:wght@400;600;700;800&family=Roboto:wght@500;700;900&display=swap" />
        <meta name="theme-color" content="#EC6D36" />
      </head>
      <body>
        <header className="topbar">
          <div className="wrap">
            <a href="/" className="brand" aria-label="ConVo Neighborhood home"><img src="/images/cvn-coin-256.png" alt="ConVo Neighborhood" width="64" height="64" className="brand-coin" /><span>Neighborhood Portal</span></a>
            {profile ? (<>
              {profile.status === 'approved' && <HandOverButton />}
              <PortalMenu alerts={unread + chatUnread + mailUnread}>
                <a href="/dashboard">Workstation</a>
                {(isDesk(profile) || isStaff(profile)) && <a href="/station">🖥 Board Station</a>}
                {profile.status === 'approved' && <a href="/messages" aria-label={`Messages, ${chatUnread} unread`}>💬 Messages{chatUnread > 0 && <span className="badge">{chatUnread}</span>}</a>}
                {profile.status === 'approved' && <a href="/mail" aria-label={`Mail, ${mailUnread} unread`}>✉️ Mail{mailUnread > 0 && <span className="badge">{mailUnread}</span>}</a>}
                {mail && <a href="/metrics">📊 Metrics</a>}
                {profile.status === 'approved' && (['neighbor', 'kinfolk'].includes(profile.account_type) || isDesk(profile) || isStaff(profile)) && <a href="/projects">Projects</a>}
                {profile.status === 'approved' && (profile.account_type === 'neighbor' || isDesk(profile)) && <a href="/invoices">Invoices</a>}
                {profile.status === 'approved' && (career || profile.account_type === 'job_seeker') && <a href="/career">Career</a>}
                {(isDesk(profile) || isStaff(profile)) && <a href="/career/pipeline">Job Seekers</a>}
                {profile.status === 'approved' && (profile.account_type === 'kinfolk' || isDesk(profile) || isStaff(profile)) && <a href="/kinfolk">Alliance Hall</a>}
                {profile.status === 'approved' && isResident(profile) && <a href="/hq">Hero HQ</a>}
                {profile.status === 'approved' && <a href="/business">Business</a>}
                {(isDesk(profile) || isStaff(profile) || books) && <a href="/books">📚 Library</a>}
                {(team || cafeGuest) && <a href="/cafe">☕ Study Hall Café</a>}
                {profile.status === 'approved' && (profile.account_type === 'resident' || isStaff(profile)) && <a href="/event-checklist">🍽 Events</a>}
                {profile.status === 'approved' && (profile.account_type === 'resident' || isStaff(profile) || isDesk(profile)) && <a href="/workload">⏱ Workload</a>}
                {profile.status === 'approved' && <a href="/handover">🔁 Handover</a>}
                {(profile.account_type === 'resident' || isStaff(profile) || isDesk(profile)) && <a href="/fiverr">🎨 Fiverr</a>}
                {team && <a href="/workspace">Google desk</a>}
                {profile.status === 'approved' && <a href="https://stacksofwealth.com/portal">🪙 Stacks of Wealth</a>}
                {profile.status === 'approved' && (profile.account_type === 'resident' || isStaff(profile) || isDesk(profile)) && <a href="/pathways">🛠 Software Internet Pathways</a>}
                {team && <a href="/claude">Claude desk</a>}
                {team && <a href="/goals">My goals</a>}
                {team && <a href="/typing">Typing Room</a>}
                {isDesk(profile) && <a href="/checklists">Checklists</a>}
                {profile.status === 'approved' && <a href="/shop">Services</a>}
                {profile.status === 'approved' && (['neighbor', 'job_seeker', 'resident', 'kinfolk'].includes(profile.account_type) || isDesk(profile)) && <><a href="/referrals">🎟 Referrals</a><a href="/referrals/ads">📣 Ad Studio</a></>}
                {profile.status === 'approved' && <a href="/releases">🗓 Releases</a>}
                {(isDesk(profile) || isStaff(profile)) && <a href="/hq/roster">SE Roster</a>}
                {(profile.account_type === 'resident' || isStaff(profile)) && <a href="/onboarding">Onboarding</a>}
                {isStaff(profile) && <a href="/reviews">Reviews</a>}
                {isDesk(profile) && <a href="/admin">Command Deck</a>}
                {(isDesk(profile) || moneyDesk) && <a href="/admin/inbox">📥 Website inbox</a>}
                {isDesk(profile) && <a href="/waitlist">📝 Waiting list</a>}
                {isMaster(profile) && <a href="/configure" style={{ color: '#f6d36b', fontWeight: 700 }}>⚙ Configure</a>}
                <a href="/notifications" aria-label={`Notifications, ${unread} unread`}>🔔{unread > 0 && <span className="badge">{unread}</span>}</a>
                <form action="/auth/signout" method="post" style={{ margin: 0 }}><button className="btn ghost" style={{ padding: '6px 14px', color: '#fbf3e1' }}>Sign out</button></form>
              </PortalMenu>
            </>) : (
              <nav className="topnav topnav-guest" aria-label="Website">
                <a href="/services/">Services</a>
                <a href="/contact/">Contact</a>
                <a href="tel:+14045795849" className="nav-call" aria-label="Call or text (404) 579-5849">📞 <span>(404) 579-5849</span></a>
                <a href="/login">Log in</a>
                <a href="/register" className="btn" style={{ padding: '6px 16px' }}>Sign up</a>
              </nav>
            )}
          </div>
        </header>
        {mail && <MailStrip first={mail} />}
        <HoodStrip />
        <main className="wrap">{children}</main>
        <footer className="sitefoot">
          <div className="wrap foot-top">
            <a className="foot-brand" href="/">
              <img src="/images/cvn-coin-256.png" alt="ConVo Neighborhood" width="64" height="64" />
              <span>{firm?.tagline || 'We just wanna start the conversation… the rest is history.'}</span>
            </a>
            <div className="foot-reach">
              <a className="foot-phone" href="tel:+14045795849" aria-label="Call ConVo Neighborhood at (404) 579-5849">
                <span className="foot-phone-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="30" height="30"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1A17 17 0 0 1 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1z"/></svg>
                </span>
                <span><small>Call or text us</small>(404) 579-5849</span>
              </a>
              <ul className="foot-contact">
                <li><a href={`mailto:${firm?.email || 'convoneighborhood@gmail.com'}`}>{firm?.email || 'convoneighborhood@gmail.com'}</a></li>
                <li>Brand and Digital Consultancy serving business owners, job seekers, contractors and partners worldwide</li>
                <li>Business mailing address: Austin, TX (mail only)</li>
              </ul>
            </div>
          </div>
          {SOCIAL.some(([k]) => /^https:\/\//.test(firm?.[k] || '')) && (
            <nav className="wrap foot-links" aria-label="Social media">{SOCIAL.filter(([k]) => /^https:\/\//.test(firm?.[k] || '')).map(([k, n]) => <a key={k} href={firm[k]} target="_blank" rel="noopener noreferrer">{n}</a>)}</nav>
          )}
          <nav className="wrap foot-links" aria-label="Footer">
            <a href="/">Home</a><a href="/services/">Services</a><a href="/how-we-work/">How we work</a><a href="/neighborhood/">The Neighborhood</a>
            <a href="/support/">Support</a><a href="/contact/">Contact</a><a href="/careers/" className="foot-careers">Careers</a>
          </nav>
          <div className="wrap foot-legal">
            <p>© {year} {firm?.name || 'ConVo Neighborhood'}. Brand and Digital Consultancy. Branding • Websites &amp; Apps • Consulting • Business Development.</p>
            <p><a href="/terms/">Terms of use</a> / <a href="/privacy/">Privacy policy</a></p>
          </div>
        </footer>
        <script src="/glossary.js" data-auto="off" defer />
      </body>
    </html>
  );
}
