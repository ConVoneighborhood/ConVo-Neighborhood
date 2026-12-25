import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { GetMyCode, ShareCode, IssueCode, LogEvent, RewardStatus, RetireCode } from '@/components/ReferralTools';

export const dynamic = 'force-dynamic';
const money = (c) => `$${((c || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const day = (x) => new Date(x).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const ELIGIBLE = ['neighbor', 'job_seeker', 'resident', 'kinfolk'];

export default async function Referrals() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/referrals');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const desk = isDesk(profile);
  if (!desk && !ELIGIBLE.includes(profile.account_type)) redirect('/dashboard');

  const [{ data: stats }, { data: events }] = await Promise.all([
    supabase.rpc('cvn_referral_stats'),
    supabase.from('referral_events').select('*').order('created_at', { ascending: false }).limit(desk ? 100 : 40),
  ]);
  const S = stats || [];
  const { data: myCode } = await supabase.from('referral_codes').select('*').eq('user_id', user.id).maybeSingle();
  const myStats = myCode ? S.find((s) => s.code_id === myCode.id) : null;
  const codeName = Object.fromEntries(S.map((s) => [s.code_id, s.code]));
  let people = [];
  if (desk) {
    const { data } = await supabase.from('profiles').select('id,professional_name,account_type').eq('status', 'approved').order('professional_name');
    const has = new Set((await supabase.from('referral_codes').select('user_id')).data?.map((x) => x.user_id) || []);
    people = (data || []).filter((p) => !has.has(p.id));
  }

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #ec6d36, #7a2f12)' }}>
        <p className="pill">Referral program</p>
        <h1>Share the Neighborhood</h1>
        <p style={{ margin: 0, opacity: .92 }}>
          Your own branded code tracks everyone you send our way: visits, sign-ups and purchases, anywhere in the world.
        </p>
      </section>

      <section className="card">
        <h2>Your referral code</h2>
        {myCode ? (
          <>
            {myCode.status === 'retired' && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700 }}>This code has been retired.</p>}
            <ShareCode code={myCode.code} />
            {myStats && (
              <div className="ref-stats">
                <div><strong>{myStats.visits}</strong><span>visits</span></div>
                <div><strong>{myStats.signups}</strong><span>sign-ups</span></div>
                <div><strong>{myStats.purchases}</strong><span>purchases</span></div>
                <div><strong>{money(myStats.sales_cents)}</strong><span>in sales</span></div>
                <div><strong>{money(myStats.rewards_pending_cents)}</strong><span>rewards pending</span></div>
                <div><strong>{money(myStats.rewards_paid_cents)}</strong><span>rewards paid</span></div>
              </div>
            )}
          </>
        ) : ['neighbor', 'job_seeker', 'resident'].includes(profile.account_type) || profile.account_type === 'kinfolk' || desk ? (
          <>
            <p>Get your permanent code. It is yours alone, carries your name and role, and its number is never given to anyone else.</p>
            <GetMyCode />
          </>
        ) : null}
        <details style={{ marginTop: 14 }}>
          <summary><strong>How it works</strong></summary>
          <ol>
            <li>Share one of your links, or tell people your code.</li>
            <li>When someone opens your link, our website remembers your code for 30 days.</li>
            <li>If they create a digital key or buy a service, it is credited to you.</li>
            <li>Rewards are confirmed by the firm and shown here as pending, approved, then paid.</li>
          </ol>
          <p className="muted">Referral rewards are separate from ownership or shares in the firm unless a signed agreement says otherwise.</p>
        </details>
      </section>

      {!desk && (events || []).length > 0 && (
        <section className="card">
          <h2>Your referral activity</h2>
          <table className="table"><thead><tr><th>Date</th><th>What</th><th>Who</th><th>Sale</th><th>Reward</th></tr></thead>
            <tbody>{events.map((e) => (
              <tr key={e.id}><td>{day(e.created_at)}</td><td>{e.kind}{e.description ? ` · ${e.description}` : ''}</td><td>{e.customer_name || '—'}</td>
                <td>{e.amount_cents != null ? money(e.amount_cents) : '—'}</td><td>{e.reward_cents != null ? `${money(e.reward_cents)} · ${e.reward_status}` : '—'}</td></tr>
            ))}</tbody></table>
        </section>
      )}

      {desk && (
        <>
          <section className="card">
            <h2>All referral codes ({S.length})</h2>
            <p className="muted">One number sequence for every role, starting at 4440. Numbers are never reused, even when a code is retired.</p>
            <IssueCode people={people} />
            <div style={{ overflowX: 'auto', marginTop: 12 }}>
              <table className="table"><thead><tr><th>Code</th><th>Name</th><th>Visits</th><th>Sign-ups</th><th>Purchases</th><th>Sales</th><th>Rewards owed</th><th>Paid</th><th></th></tr></thead>
                <tbody>{S.map((s) => (
                  <tr key={s.code_id} style={s.status === 'retired' ? { opacity: .55 } : undefined}>
                    <td><code>{s.code}</code></td><td>{s.full_name}</td><td>{s.visits}</td><td>{s.signups}</td><td>{s.purchases}</td>
                    <td>{money(s.sales_cents)}</td><td>{money(s.rewards_pending_cents)}</td><td>{money(s.rewards_paid_cents)}</td>
                    <td>{s.status === 'active' ? <RetireCode id={s.code_id} /> : 'retired'}</td>
                  </tr>
                ))}</tbody></table>
            </div>
          </section>
          <section className="card">
            <h2>Record a referral sale or lead</h2>
            <p className="muted">Stripe checkouts show the code as the &ldquo;client reference ID&rdquo; on the payment. Copy the sale here and set the reward.</p>
            <LogEvent codes={S.filter((s) => s.status === 'active')} />
          </section>
          <section className="card">
            <h2>Recent referral activity</h2>
            <div style={{ overflowX: 'auto' }}>
              <table className="table"><thead><tr><th>Date</th><th>Code</th><th>What</th><th>Customer</th><th>Sale</th><th>Reward</th><th>Status</th></tr></thead>
                <tbody>{(events || []).map((e) => (
                  <tr key={e.id}><td>{day(e.created_at)}</td><td><code>{codeName[e.code_id]}</code></td><td>{e.kind}{e.description ? ` · ${e.description}` : ''}</td>
                    <td>{e.customer_name || e.customer_email || '—'}</td><td>{e.amount_cents != null ? money(e.amount_cents) : '—'}</td>
                    <td>{e.reward_cents != null ? money(e.reward_cents) : '—'}</td><td><RewardStatus id={e.id} status={e.reward_status} /></td></tr>
                ))}</tbody></table>
            </div>
          </section>
        </>
      )}
    </>
  );
}
