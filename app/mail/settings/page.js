import { redirect } from 'next/navigation';
import { mailPage } from '@/lib/mailServer';
import MailTabs from '@/components/MailTabs';
import { AddressSwitch, Connection, GiveAddress, MailSettings } from '@/components/MailTools';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mail settings | ConVo Neighborhood' };

export default async function Settings() {
  const { supabase, team, market, master } = await mailPage('/mail/settings');
  if (!master) redirect('/mail');
  const [{ data: accs }, { data: s }, { data: all }] = await Promise.all([supabase.from('mail_accounts').select('*').order('created_at'), supabase.from('cvn_settings').select('value').eq('key', 'mail').maybeSingle(),
    supabase.from('profiles').select('id,professional_name,email,account_type,is_master').eq('status', 'approved').order('professional_name')]);
  const people = (all || []).filter((p) => p.is_master || !['neighbor', 'job_seeker', 'kinfolk'].includes(p.account_type)).map((p) => ({ ...p, master: p.is_master || ['owner', 'admin_assistant'].includes(p.account_type) }));
  const v = s?.value || {};
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #7a4fc2, #2a1a0c)' }}><p className="pill">Mail settings</p><h1>Addresses, goals and the connection</h1></section>
      <MailTabs on="settings" {...{ team, market, master }} />
      <section className="card"><h2>Outside email <span className={`pill ${v.connected ? 'ok' : 'wait'}`}>{v.connected ? 'On' : 'Not on yet'}</span></h2>
        {!v.connected && <ol>
          <li>Create a free account at <a href="https://resend.com/signup" target="_blank" rel="noreferrer">resend.com</a>.</li>
          <li>In Resend, add two domains: <b>convoneighborhood.com</b> and <b>news.convoneighborhood.com</b>. Turn on receiving for the first one.</li>
          <li>Copy the records Resend shows you into the domain&rsquo;s DNS at Hostinger. These are SPF and DKIM. Before you add the receiving (MX) record, make sure nobody still uses an old mailbox on this domain, because its mail would come here instead.</li>
          <li>Add one more DNS record for DMARC. Type <b>TXT</b>, name <b>_dmarc</b>, value <b>v=DMARC1; p=none;</b></li>
          <li>In Resend, create an API key with full access. Add a webhook to <code>https://kdctghthbbdcnbvkdzdp.supabase.co/functions/v1/mail-webhook</code> with the received, delivered, bounced and complained email events.</li>
          <li>Save both secrets in <a href="https://supabase.com/dashboard/project/kdctghthbbdcnbvkdzdp/functions/secrets" target="_blank" rel="noreferrer">Supabase</a> as <b>RESEND_API_KEY</b> and <b>RESEND_WEBHOOK_SECRET</b>. Never paste them in a chat or an email.</li>
          <li>Press the button.</li></ol>}
        <Connection /></section>
      <div className="grid">
        <section className="card"><h2>Change someone&rsquo;s address</h2><p className="muted">Every approved member gets one by themselves. Mail to the old address still arrives.</p><GiveAddress people={all || []} /></section>
        <section className="card"><h2>Goals and rules</h2><MailSettings key={JSON.stringify(v)} value={v} people={people} /></section>
      </div>
      <section className="card"><h2>Addresses</h2><ul>{(accs || []).map((a) => <li key={a.id}><b>{a.address}</b> · {a.display_name} {a.kind === 'office' ? '(master office)' : a.kind === 'marketing' ? '(marketing)' : <AddressSwitch id={a.id} active={a.active} />}</li>)}</ul></section>
    </>
  );
}
