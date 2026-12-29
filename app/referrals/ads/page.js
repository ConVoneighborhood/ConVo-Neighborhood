import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import AdStudio from '@/components/AdStudio';
import { GetMyCode } from '@/components/ReferralTools';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Ad Studio | ConVo Neighborhood' };

// The website's own price list. If it cannot be read, ads simply leave the price out.
async function priceList() {
  try { const r = await fetch('https://convoneighborhood.com/prices.json', { next: { revalidate: 900 } }); return r.ok ? await r.json() : null; } catch { return null; }
}

export default async function Ads() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/referrals/ads');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  if (!isDesk(profile) && !['neighbor', 'job_seeker', 'resident', 'kinfolk'].includes(profile.account_type)) redirect('/dashboard');
  const [{ data: mine }, { data: pct }, prices] = await Promise.all([
    supabase.from('referral_codes').select('code,status').eq('user_id', user.id).maybeSingle(), supabase.rpc('referral_percent'), priceList(),
  ]);
  const code = mine?.status === 'active' ? mine.code : '';
  return (
    <>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bangers&display=swap" />
      <section className="hero" style={{ background: 'linear-gradient(135deg, #ec6d36, #7a2f12)' }}>
        <p className="pill">Ad Studio</p>
        <h1>Your ads, with your code on them</h1>
        <p style={{ margin: 0, opacity: .92 }}>Pick one, save it, post it. You earn {Number(pct ?? 10)}% of what people pay when they use your code.</p>
      </section>
      {!code && <div className="card">{mine ? <p>Your code has been retired, so ads are off. Message the firm if you have questions.</p> : <><h2>First, get your code</h2><p>It is yours for good, and every ad below will carry it.</p><GetMyCode /></>}</div>}
      <AdStudio code={code} prices={prices} />
      <section className="card">
        <h2>The house rules</h2>
        <ul>
          <li><b>Say it is an ad.</b> Your reward has to be clear. It is already on every picture, video and caption, so leave it there.</li>
          <li><b>Tell the truth.</b> Only talk about things you really used. No promises about income, jobs or results.</li>
          <li><b>Be a good neighbor.</b> No spam, no buying with your own code, and no paid ads that bid on the ConVo Neighborhood name.</li>
          <li><b>You are paid on real payments.</b> Refunds cancel the reward. Discounts come off first.</li>
        </ul>
        <p className="row-actions"><a className="btn ghost sm" href="/terms/#referrals">Full referral terms</a><a className="btn ghost sm" href="/referrals">My code and rewards</a><a className="btn ghost sm" href="/messages">Ask us to make you an ad</a></p>
      </section>
    </>
  );
}
