import { mailPage } from '@/lib/mailServer';
import MailBox, { OfficeLine } from '@/components/MailBox';
import MailTabs from '@/components/MailTabs';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'CVN Mail | ConVo Neighborhood' };

export default async function Mail({ searchParams }) {
  const { supabase, user, team, market, master } = await mailPage('/mail');
  const q = (await searchParams) || {};
  const { data: accs } = team ? await supabase.from('mail_accounts').select('id,address,display_name,kind,user_id,active').eq('active', true).order('kind') : { data: [] };
  const mine = (accs || []).filter((a) => (a.kind === 'office' && master) || (a.kind === 'staff' && a.user_id === user.id));
  const { data: m } = mine.length ? await supabase.rpc('mail_metrics', { p_days: 1 }) : { data: null };
  const { data: msgs, error } = mine.length
    ? await supabase.from('mail_messages').select('*').in('account_id', mine.map((a) => a.id)).eq('kind', 'direct').order('created_at', { ascending: false }).limit(500)
    : await supabase.from('mail_messages').select('id,direction,subject,body,created_at').eq('member_user_id', user.id).order('created_at', { ascending: false }).limit(200);
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #ec6d36, #2a1a0c)' }}><p className="pill">CVN Mail</p><h1>{mine.length ? 'Your mailbox' : 'Talk to the master office'}</h1>
        <p style={{ margin: 0, opacity: .92 }}>{mine.length ? 'Every conversation in one place.' : 'You can always have a conversation with us. The Owner and Admin Executive read every message.'}</p></section>
      <MailTabs on="inbox" {...{ team, market, master }} />
      {error && <div className="card"><p>Your mail could not load. Refresh the page to try again.</p></div>}
      {team && !mine.length && <div className="card"><p>You do not have a CVN address yet. The Owner or Admin Executive creates it with your professional name. Until then, use this page to reach the office.</p></div>}
      {mine.length ? <MailBox accounts={mine} messages={msgs || []} book={(accs || []).filter((a) => a.kind !== 'marketing')} connected={!!m?.connected} startTo={String(q.to || '')} startSubject={String(q.subject || '')} /> : <OfficeLine messages={msgs || []} />}
    </>
  );
}
