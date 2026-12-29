import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { GetMyCode, ShareCode, IssueCode, LogEvent, RewardStatus, RetireCode, PercentSetting, SyncStripe } from '@/components/ReferralTools';
import { isOwnerAdmin } from '@/lib/roles';
import Term from '@/components/Term';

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

  const [{ data: stats }, { data: events }, { data: pct }, { data: heads }, { data: sync }] = await Promise.all([
    supabase.rpc('cvn_referral_stats'),
    supabase.from('referral_events').select('*').order('created_at', { ascending: false }).limit(desk ? 100 : 40),
    supabase.rpc('referral_percent'),
    desk ? supabase.rpc('cvn_referral_headcount') : Promise.resolve({ data: [] }),
    desk ? supabase.from('cvn_settings').select('value').eq('key', 'referral_sync').maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const percent = Number(pct ?? 10);
  const ROLE_NAME = { neighbor: 'Neighbors', kinfolk: 'Kinfolk', resident: 'Residents', team: 'Firm team' };
  const ROLE_WHO = { neighbor: 'customers, prospects and clients', kinfolk: 'partners and brand ambassadors', resident: 'contractors', team: 'issued by the firm' };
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
          Your own code earns you {percent}% of every payment from the people you send us: every purchase, and every renewal of a managed plan, for as long as they pay. Any CVN product or service, anywhere in the world.
        </p>
      </section>

      <section className="card">
        <h2>Your referral code</h2>
        {myCode ? (
          <>
            {myCode.status === 'retired' && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700 }}>This code has been retired.</p>}
            <ShareCode code={myCode.code} />
            {myCode.status === 'active' && <p><a className="btn gold" href="/referrals/ads">📣 Get my picture and video ads</a></p>}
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
            <p>Get your permanent code. It is yours alone, carries your name and role (for example <code>neighbor-0</code>, <code>kinfolk-0</code> or <code>resident-0</code>), and its number is never given to anyone else.</p>
            <GetMyCode />
          </>
        ) : null}
        <details style={{ marginTop: 14 }}>
          <summary><strong>How it works</strong></summary>
          <ol>
            <li>Share one of your links, or tell people your code.</li>
            <li>When someone opens your link, our website remembers your code for 30 days.</li>
            <li>If they sign up or send us a message or quote request, it shows here as yours.</li>
            <li>Every time they pay for a product or service, you earn <strong>{percent}% of that payment</strong>. Managed plans pay you again every month, quarter or year they renew. Portal invoices count too.</li>
            <li>It works across every CVN platform that takes payment through the firm. If a platform is sold, codes keep working with its new owner's payment system.</li>
            <li>Rewards show here as pending, then approved, then paid.</li>
          </ol>
          <p className="muted">Codes are for <Term t="neighbor">Neighbors</Term>, <Term t="kinfolk">Kinfolk</Term> and <Term t="resident">Residents</Term>. Referral rewards are separate from ownership or shares in the firm unless a signed agreement says otherwise. <a href="/terms/#referrals">Full referral terms</a></p>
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
            <h2>Head count by role</h2>
            <p className="muted">Each role counts from 0. A code&rsquo;s number is the order that person joined, so the counts are an official head count for events and planning. A number is never given out twice.</p>
            <div className="ref-stats" style={{ marginTop: 0, marginBottom: 18 }}>
              {(heads || []).map((h) => (
                <div key={h.role}><strong>{h.issued}</strong><span><Term t={h.role}>{ROLE_NAME[h.role]}</Term> ({ROLE_WHO[h.role]})<br />{h.active} active · next code {h.role}-{h.issued}</span></div>
              ))}
            </div>
            <h2>All referral codes ({S.length})</h2>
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
            <h2>Reward and Stripe tracking</h2>
            <p>Code holders earn <strong>{percent}%</strong> of every payment a referred buyer makes, including every renewal.</p>
            {isOwnerAdmin(profile) && <PercentSetting percent={percent} />}
            <p className="muted" style={{ marginTop: 14 }}>
              Paid Stripe checkouts that carry a code, and every renewal on those plans, are credited automatically each hour.
              {sync?.value?.last ? ` Last check: ${new Date(sync.value.last * 1000).toLocaleString('en-US')}.` : ' Automatic tracking starts once the Stripe read key is added in Supabase.'}
            </p>
            <SyncStripe />
          </section>
          <section className="card">
            <h2>Record a sale by hand</h2>
            <p className="muted">For sales outside Stripe or on another platform. Leave the reward empty to use {percent}% automatically.</p>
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
