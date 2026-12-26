import { masterSession, CfgHero } from '@/lib/configureServer';
import { SettingsForm } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';
const FIELDS = [['Daily limits', [
  { key: 'daily_per_person', label: 'Messages per person each day', type: 'number' },
  { key: 'daily_firm', label: 'Messages for the whole firm each day', type: 'number' },
]]];

export default async function ClaudeSettings() {
  const { supabase } = await masterSession('/configure/claude');
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  const [{ data }, { data: use }] = await Promise.all([
    supabase.from('cvn_settings').select('value').eq('key', 'claude').maybeSingle(),
    supabase.from('claude_usage').select('day,messages').gte('day', `${day.slice(0, 7)}-01`),
  ]);
  const sum = (r) => r.reduce((a, x) => a + x.messages, 0);
  const on = !!process.env.ANTHROPIC_API_KEY;
  return (
    <>
      <CfgHero title="Claude desk" sub="Turn Claude on inside the portal and set how much the team can use it." />
      <div className="card">
        <h2>{on ? 'Claude is connected' : 'Turn Claude on'}</h2>
        {!on && (
          <ol>
            <li>Sign in at <a href="https://platform.claude.com" target="_blank" rel="noopener noreferrer">platform.claude.com</a>, add credit, set a monthly spend limit and create an API key. This is billed separately from a Claude subscription.</li>
            <li>In Vercel, open the portal project, then Settings, then Environment Variables. Add <code>ANTHROPIC_API_KEY</code> and paste the key there. Never paste it into the portal, a sheet or a chat.</li>
            <li>Redeploy the portal. The Claude desk turns on for the approved team.</li>
          </ol>
        )}
        <p>{sum((use || []).filter((x) => x.day === day))} messages today, {sum(use || [])} this month.</p>
        <SettingsForm settingKey="claude" value={data?.value} fields={FIELDS} />
      </div>
    </>
  );
}
