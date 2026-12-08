import { masterSession, CfgHero } from '@/lib/configureServer';
import { SettingsForm } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';
const HELP = 'Paste the board’s embed or share link (https://…). Miro, Canva, Figma, Google Slides and most board tools have an “Embed” option.';
const FIELDS = [1, 2, 3, 4, 5, 6].map((i) => [
  i === 1 ? 'Board 1 (shown first)' : `Board ${i}`,
  [
    { key: `board${i}_name`, label: 'Name', help: i === 1 ? 'For example: Branding Board' : i === 2 ? 'For example: Office Brand Portal' : undefined },
    { key: `board${i}_url`, label: 'Link', help: HELP },
  ],
]);

export default async function Boards() {
  const { supabase } = await masterSession('/configure/boards');
  const { data } = await supabase.from('cvn_settings').select('value').eq('key', 'boards').maybeSingle();
  return (
    <>
      <CfgHero title="🖥 Board Station" sub="The boards every contractor and leader sees in their Board Station: the branding board, office brand portals and more. Up to six." />
      <div className="card"><SettingsForm settingKey="boards" value={data?.value} fields={FIELDS} after={<a className="btn ghost" href="/station">Open the Board Station</a>} /></div>
    </>
  );
}
