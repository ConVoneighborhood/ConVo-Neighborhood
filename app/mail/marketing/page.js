import { redirect } from 'next/navigation';
import { mailPage } from '@/lib/mailServer';
import MailTabs from '@/components/MailTabs';
import { AddContact, SendCampaign, WriteCampaign } from '@/components/MailTools';
import { stamp } from '@/lib/mail';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Email marketing | ConVo Neighborhood' };

export default async function Marketing() {
  const { supabase, team, market, master } = await mailPage('/mail/marketing');
  if (!market) redirect('/mail');
  const [{ data: contacts }, { data: blocked }, { data: camps }, { data: m }] = await Promise.all([
    supabase.from('mail_contacts').select('*').order('created_at', { ascending: false }).limit(1000), supabase.from('mail_suppressions').select('email'),
    supabase.from('mail_campaigns').select('*').order('created_at', { ascending: false }).limit(50), supabase.rpc('mail_metrics', { p_days: 1 })]);
  const stop = new Set((blocked || []).map((b) => b.email));
  const live = (contacts || []).filter((c) => !c.unsubscribed_at && !stop.has(c.email));
  const counts = await Promise.all((camps || []).filter((c) => c.status === 'sending').slice(0, 20).map(async (c) => {
    const base = () => supabase.from('mail_messages').select('id', { count: 'exact', head: true }).eq('campaign_id', c.id);
    const [{ count: sent }, { count: wait }, { count: spam }] = await Promise.all([base().eq('status', 'sent'), base().in('status', ['queued', 'sending']), base().not('complained_at', 'is', null)]);
    return [c.id, { sent, wait, spam }];
  }));
  const tally = Object.fromEntries(counts);
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #a87508, #2a1a0c)' }}><p className="pill">Email marketing</p><h1>News people asked for</h1><p style={{ margin: 0, opacity: .92 }}>Sent from neighbors@news.convoneighborhood.com. Replies go to conversation@.</p></section>
      <MailTabs on="marketing" {...{ team, market, master }} />
      {m && !m.connected && <div className="card"><p>You can build the list and write campaigns now. Sending turns on when outside email is connected.</p></div>}
      <div className="grid"><div className="card"><h2>Write a campaign</h2><WriteCampaign /></div><div className="card"><h2>Add someone who said yes</h2><AddContact /></div></div>
      <section className="card"><h2>Campaigns</h2>{!(camps || []).length && <p className="muted">None yet.</p>}
        {(camps || []).map((c) => <article key={c.id} className="mail-msg out"><b>{c.subject}</b> <span className="pill">{c.status === 'sending' ? (tally[c.id]?.wait ? 'Going out' : 'Sent') : c.status === 'cancelled' ? 'Cancelled' : 'Ready for review'}</span><p className="muted">{stamp(c.sent_at || c.created_at)}{tally[c.id] ? ` · ${tally[c.id].sent} sent, ${tally[c.id].wait} waiting, ${tally[c.id].spam} spam reports` : ''}</p><details><summary>Read it</summary><p className="mail-body">{c.body}</p></details>{master && ['draft', 'ready'].includes(c.status) && m?.connected && <SendCampaign id={c.id} count={live.length} />}</article>)}</section>
      <section className="card"><h2>The list: {live.length} {live.length === 1 ? 'person' : 'people'}</h2><div style={{ overflowX: 'auto' }}><table><thead><tr><th>Person</th><th>How they said yes</th><th>Status</th></tr></thead><tbody>{(contacts || []).map((c) => <tr key={c.id}><td>{c.name || c.email}<br /><span className="muted">{c.name ? c.email : ''}</span></td><td>{c.source}</td><td>{c.unsubscribed_at ? 'Unsubscribed' : stop.has(c.email) ? 'Blocked: bounced or spam' : 'On the list'}</td></tr>)}</tbody></table></div></section>
    </>
  );
}
