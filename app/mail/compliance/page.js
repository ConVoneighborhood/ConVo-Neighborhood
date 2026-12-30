import { redirect } from 'next/navigation';
import { mailPage } from '@/lib/mailServer';
import { spamState, pct } from '@/lib/mail';
import MailTabs from '@/components/MailTabs';
import { DailyCheck, Pause, Resume } from '@/components/MailTools';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Email daily check | ConVo Neighborhood' };

export default async function Compliance() {
  const { supabase, user, team, market, master } = await mailPage('/mail/compliance');
  if (!team) redirect('/mail');
  const [{ data: m, error }, { data: today }] = await Promise.all([supabase.rpc('mail_metrics', { p_days: 7 }), supabase.rpc('mail_today')]);
  if (error || !m) return <div className="card"><p>The numbers could not load. Refresh the page to try again.</p></div>;
  const { data: checks } = await supabase.from('mail_checks').select('*, profiles(professional_name)').eq('day', today).order('updated_at');
  const mine = (checks || []).find((c) => c.user_id === user.id);
  const s = spamState(m.spam_rate), g = spamState(m.gmail_rate);
  const card = (t, n, goal) => <div className="card"><h3>{t}</h3><p className="stat">{n}</p><p className="muted">{goal ? (n >= goal ? `Goal of ${goal} reached` : `Goal: ${goal}`) : 'No goal set yet'}</p></div>;
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #3f8f4a, #2a1a0c)' }}><p className="pill">Email compliance</p><h1>Keep our name out of spam</h1><p style={{ margin: 0, opacity: .92 }}>Two minutes a day, everybody, every day we send.</p></section>
      <MailTabs on="compliance" {...{ team, market, master }} />
      {m.marketing_paused && <div className="card" style={{ borderColor: 'var(--bad)' }}><h2>Marketing is paused</h2><p>Either the spam number reached 0.3% or someone pressed pause. Regular email still works. Find out who complained and why, fix the list or the message, then turn it back on.</p>{master && <Resume />}</div>}
      <div className="grid">
        {card('Emails today', m.today.direct, m.goal_direct)}
        {card('Marketing today', m.today.marketing, m.goal_marketing)}
        <div className="card"><h3>Spam number, 30 days</h3><p className="stat">{pct(m.spam_rate)}</p><p><span className={`pill ${s.tone}`}>{s.word}</span></p><p className="muted">{m.spam_30} marked as spam out of {m.delivered_30} delivered</p></div>
        <div className="card"><h3>Gmail spam number</h3><p className="stat">{pct(m.gmail_rate)}</p><p><span className={`pill ${g.tone}`}>{m.gmail_rate == null ? 'Not entered yet' : g.word}</span></p><p className="muted">{m.gmail_day ? `Entered ${m.gmail_day}` : 'The Owner or Admin Executive enters it'}</p></div>
        <div className="card"><h3>Bounced, 30 days</h3><p className="stat">{m.bounced_30}</p><p className="muted">addresses that did not work</p></div>
        <div className="card"><h3>Waiting to send</h3><p className="stat">{m.waiting}</p><p className="muted">up to {m.daily_limit} emails in 24 hours</p></div>
      </div>
      <section className="card"><h2>My daily check {mine && <span className="pill ok">Done today</span>}</h2><DailyCheck key={mine?.updated_at || 'new'} mine={mine} master={master} /></section>
      <section className="card"><h2>Done today: {m.checks} of {m.team}</h2>
        {master ? <ul>{(checks || []).map((c) => <li key={c.user_id}>{c.profiles?.professional_name || 'Team member'}{c.note ? `: ${c.note}` : ''}</li>)}</ul> : <p className="muted">The Owner and Admin Executive see who has finished.</p>}
        {master && !m.marketing_paused && <Pause />}</section>
      <section className="card"><h2>The last 7 days</h2><div style={{ overflowX: 'auto' }}><table><thead><tr>{['Day', 'Emails', 'Marketing', 'Inside portal', 'Received', 'Spam reports', 'Bounced'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{[...m.days].reverse().map((d) => <tr key={d.day}><td>{d.day}</td><td>{d.direct}</td><td>{d.marketing}</td><td>{d.inside}</td><td>{d.received}</td><td>{d.spam}</td><td>{d.bounced}</td></tr>)}</tbody></table></div></section>
      <section className="card">
        <h2>What the spam number means</h2>
        <p>When someone presses &ldquo;Report spam&rdquo; on our email, that is one spam report. The number is spam reports divided by delivered emails.</p>
        <ul><li><span className="pill ok">Under 0.1%</span> Our goal. That is fewer than 1 report in every 1,000 emails.</li><li><span className="pill wait">0.1% up to 0.3%</span> Slow down. Look at who we wrote to and what we said.</li><li><span className="pill bad">0.3% or more</span> Stop. That is 3 in every 1,000. Our marketing pauses by itself, because inboxes may start sending all our mail to spam.</li></ul>
        <p><b>Why small lists are touchy:</b> 1 report out of 100 emails is already 1%. So we only write to people who said yes.</p>
        <p><b>Why there are two numbers:</b> Gmail does not tell us about each report. It shows its own number in <a href="https://postmaster.google.com" target="_blank" rel="noreferrer">Google Postmaster Tools</a>, and only once we send enough email. The Owner or Admin Executive copies it here.</p>
        <h2>SPF, DKIM and DMARC</h2>
        <ul><li><b>SPF is the guest list.</b> It says which services may send email for convoneighborhood.com.</li><li><b>DKIM is the wax seal.</b> It proves the email is from us and nobody changed it on the way.</li><li><b>DMARC is the instruction at the door.</b> It tells inboxes what to do with email that fails those tests, and where to send us reports.</li></ul>
        <h2>Who does what</h2>
        <ul><li><b>Everyone:</b> write only to people who asked or who you work with, answer your inbox, and finish the check.</li><li><b>Marketing lead:</b> record how each person said yes, and write campaigns people want.</li><li><b>Owner and Admin Executive:</b> answer conversation@, send campaigns, read every spam report and enter the Gmail number.</li></ul>
      </section>
    </>
  );
}
