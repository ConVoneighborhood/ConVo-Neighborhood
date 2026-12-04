import { masterSession, CfgHero } from '@/lib/configureServer';
import { ListEditor } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';
const STATUS = [['connected', '✅ Connected'], ['in_use', '🟢 In use'], ['planned', '🗓 Planned'], ['waiting', '⏳ Waiting on info'], ['not_connected', '⚪ Not connected']];

export default async function Integrations() {
  const { supabase } = await masterSession('/configure/integrations');
  const { data: rows } = await supabase.from('cvn_integrations').select('*').order('position');
  const label = Object.fromEntries(STATUS);
  const fields = [
    { key: 'name', label: 'Integration', required: true },
    { key: 'status', label: 'Status', type: 'select', options: STATUS, default: 'not_connected' },
    { key: 'phase', label: 'Build phase', type: 'number' },
    { key: 'purpose', label: 'Purpose' },
    { key: 'feeds', label: 'Feeds or uses' },
    { key: 'link', label: 'Dashboard link', https: true },
    { key: 'notes', label: 'Notes', type: 'textarea' },
  ];
  return (
    <>
      <CfgHero title="🔌 Integrations" sub="Every connected service, from System Setup → Integrations & Data. Never paste passwords, API keys or secrets here. Keep those in each service’s own dashboard." />
      <ListEditor table="cvn_integrations" fields={fields} addLabel="+ Add an integration"
        rows={(rows || []).map((r) => ({ ...r, _title: `${label[r.status]?.split(' ')[0] || ''} ${r.name}`, _summary: [label[r.status]?.replace(/^\S+ /, ''), r.phase && `Phase ${r.phase}`, r.purpose, r.notes].filter(Boolean).join(' · ') }))} />
    </>
  );
}
