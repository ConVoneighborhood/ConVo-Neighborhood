import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Stacks of Wealth | Neighborhood Portal' };
const SOW = 'https://stacksofwealth.com';

// The door from the CVN portal into Stacks of Wealth (HR, clock and payroll). It opens by itself once the
// Stacks of Wealth workspace is live, and signs the member in there with a one-time key for their own account.
export default async function StacksOfWealth() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/sow');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const [{ data: team }, { data: worker }] = await Promise.all([supabase.rpc('cafe_team'), supabase.rpc('sow_my_worker')]);
  if (!team && !worker) return <div className="card"><h1>Stacks of Wealth</h1><p>This opens for Residents, Kinfolk and the CVN team.</p></div>;
  const live = await fetch(`${SOW}/portal`, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false);
  if (!live) return <div className="card"><h1>Stacks of Wealth</h1><p>The clock, pay and HR workspace is almost ready. This page will take you straight in when it opens.</p><p><a className="btn" href="/dashboard">Back to your workstation</a></p></div>;
  const { data } = await supabase.functions.invoke('sow-door', { body: {} });
  redirect(data?.key ? `${SOW}/login#key=${encodeURIComponent(data.key)}` : `${SOW}/login`);
}
