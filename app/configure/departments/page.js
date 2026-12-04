import { masterSession, CfgHero } from '@/lib/configureServer';
import { ListEditor } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';

export default async function Departments() {
  const { supabase } = await masterSession('/configure/departments');
  const [{ data: rows }, { data: ppl }] = await Promise.all([
    supabase.from('cvn_departments').select('*').order('position'),
    supabase.from('profiles').select('id,professional_name').eq('status', 'approved').not('account_type', 'in', '(neighbor,job_seeker)').order('professional_name'),
  ]);
  const names = Object.fromEntries((ppl || []).map((p) => [p.id, p.professional_name]));
  const fields = [
    { key: 'name', label: 'Department', required: true },
    { key: 'lead_id', label: 'Department lead', type: 'select', options: [['', '—'], ...(ppl || []).map((p) => [p.id, p.professional_name])] },
    { key: 'description', label: 'What it covers', type: 'textarea' },
    { key: 'active', label: 'Active', type: 'checkbox', default: true },
  ];
  return (
    <>
      <CfgHero title="🏛 Departments" sub="The firm’s departments. They appear in the member registry and on services." />
      <ListEditor table="cvn_departments" fields={fields} addLabel="+ Add a department"
        rows={(rows || []).map((r) => ({ ...r, _title: r.name, _summary: `Lead: ${names[r.lead_id] || '—'}${r.description ? ' · ' + r.description : ''}` }))} />
    </>
  );
}
