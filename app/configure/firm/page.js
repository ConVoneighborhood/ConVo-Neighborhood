import { masterSession, CfgHero } from '@/lib/configureServer';
import { SettingsForm } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';
const FIELDS = [
  ['Identity', [
    { key: 'name', label: 'Firm name' }, { key: 'short_name', label: 'Acronym' }, { key: 'tagline', label: 'Tagline' }, { key: 'motto', label: 'Motto' },
    { key: 'about', label: 'About the firm', type: 'textarea' }, { key: 'logo_url', label: 'Logo link', help: 'https:// link to the logo image (Drive, website…)' },
  ]],
  ['Brand colors', [{ key: 'color_primary', label: 'Primary', type: 'color' }, { key: 'color_accent', label: 'Accent', type: 'color' }, { key: 'color_dark', label: 'Dark', type: 'color' }]],
  ['Contact', [{ key: 'email', label: 'Email' }, { key: 'phone', label: 'Phone' }, { key: 'city', label: 'City' }, { key: 'website', label: 'Website' }, { key: 'portal', label: 'Portal link' }]],
  ['Social', [{ key: 'instagram', label: 'Instagram', help: 'Paste full https:// links. Filled ones show at the bottom of every portal page.' }, { key: 'x', label: 'X (Twitter)' }, { key: 'facebook', label: 'Facebook' }, { key: 'linkedin', label: 'LinkedIn' }, { key: 'youtube', label: 'YouTube' }, { key: 'tiktok', label: 'TikTok' }, { key: 'tumblr', label: 'Tumblr' }, { key: 'pinterest', label: 'Pinterest' }]],
];

export default async function Firm() {
  const { supabase } = await masterSession('/configure/firm');
  const { data } = await supabase.from('cvn_settings').select('value').eq('key', 'firm').maybeSingle();
  return (
    <>
      <CfgHero title="🏢 Firm profile & brand" sub="Name, tagline, contact details and brand colors used across the portal (footer, pages and messages)." />
      <div className="card"><SettingsForm settingKey="firm" value={data?.value} fields={FIELDS} /></div>
    </>
  );
}
