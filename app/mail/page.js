import { mailPage } from '@/lib/mailServer';
import MailBox, { OfficeLine } from '@/components/MailBox';
import MailTabs from '@/components/MailTabs';
import { AddressSignUp } from '@/components/MailPeople';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'CVN Mail | ConVo Neighborhood' };

export default async function Mail({ searchParams }) {
  const { supabase, user, profile, team, market, master } = await mailPage('/mail');
  const q = (await searchParams) || {};
  const [{ data: accs }, { data: book }] = await Promise.all([
    supabase.from('mail_accounts').select('id,address,display_name,kind,user_id,active,confirmed_at').eq('active', true).order('kind'), supabase.rpc('mail_directory'),
  ]);
  const mine = (accs || []).filter((a) => (a.kind === 'office' && master) || (a.kind === 'staff' && a.user_id === user.id));
  const own = mine.find((a) => a.kind === 'staff');
  const { data: m } = team && mine.length ? await supabase.rpc('mail_metrics', { p_days: 1 }) : { data: null };
  const { data: msgs, error } = mine.length
    ? await supabase.from('mail_messages').select('*').in('account_id', mine.map((a) => a.id)).eq('kind', 'direct').order('created_at', { ascending: false }).limit(500)
    : await supabase.from('mail_messages').select('id,direction,subject,body,created_at').eq('member_user_id', user.id).order('created_at', { ascending: false }).limit(200);
  // Neighbors, Kinfolk and Job Seekers: earlier notes with the office were kept by person, not by address.
  const { data: office } = !team && own ? await supabase.from('mail_messages').select('id,direction,subject,body,created_at').eq('member_user_id', user.id).order('created_at', { ascending: false }).limit(100) : { data: [] };
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #ec6d36, #2a1a0c)' }}><p className="pill">CVN Mail</p><h1>{mine.length ? 'Your mailbox' : 'Talk to the master office'}</h1>
        <p style={{ margin: 0, opacity: .92 }}>{mine.length ? 'Every conversation in one place.' : 'You can always have a conversation with us. The Owner and Admin Executive read every message.'}</p></section>
      <MailTabs on="inbox" {...{ team, market, master }} />
      {own && !own.confirmed_at && <AddressSignUp address={own.address} name={profile.professional_name} />}
      {error && <div className="card"><p>Your mail could not load. Refresh the page to try again.</p></div>}
      {team && !mine.length && <div className="card"><p>Your CVN address is switched off right now. Use this page to reach the office.</p></div>}
      {mine.length ? <MailBox accounts={mine} messages={msgs || []} book={book || []} team={team} connected={!!m?.connected} startTo={String(q.to || '')} startSubject={String(q.subject || '')} /> : <OfficeLine messages={msgs || []} />}
      {(office || []).length > 0 && <details className="card"><summary><b>Earlier notes with the master office</b></summary><OfficeLine messages={office} /></details>}
    </>
  );
}
