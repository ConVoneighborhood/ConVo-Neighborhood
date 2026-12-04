import { masterSession, CfgHero } from '@/lib/configureServer';
import { ListEditor } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';

export default async function Services() {
  const { supabase } = await masterSession('/configure/services');
  const [{ data: rows }, { data: deps }] = await Promise.all([
    supabase.from('cvn_services').select('*').order('position'),
    supabase.from('cvn_departments').select('name').eq('active', true).order('position'),
  ]);
  const fields = [
    { key: 'name', label: 'Service or product', required: true },
    { key: 'department', label: 'Department', type: 'select', options: [['', '—'], ...(deps || []).map((d) => [d.name, d.name])] },
    { key: 'description', label: 'Description', type: 'textarea' },
    { key: 'price', label: 'Price', type: 'number', placeholder: 'Leave empty for a quote' },
    { key: 'currency', label: 'Currency', type: 'select', options: ['USD', 'GHS', 'GBP', 'EUR', 'CAD', 'NGN'].map((c) => [c, c]), default: 'USD' },
    { key: 'price_label', label: 'Price wording', placeholder: 'e.g. Starting at, Quote on request' },
    { key: 'unit', label: 'Per', placeholder: 'e.g. project, hour, month' },
    { key: 'image_url', label: 'Image link', https: true },
    { key: 'featured', label: 'Featured', type: 'checkbox' },
    { key: 'active', label: 'Visible to members', type: 'checkbox', default: true },
  ];
  const price = (r) => r.price != null ? `${r.price_label ? r.price_label + ' ' : ''}${new Intl.NumberFormat('en-US', { style: 'currency', currency: r.currency || 'USD' }).format(r.price)}${r.unit ? ' / ' + r.unit : ''}` : (r.price_label || 'Quote on request');
  return (
    <>
      <CfgHero title="🛍 Services & pricing" sub="Everything CVN sells: services, products and packages. Anyone can buy, including Neighbors, Job Seekers, Residents and Kinfolks. Members see the visible ones under Services." />
      <ListEditor table="cvn_services" fields={fields} addLabel="+ Add a service or product"
        rows={(rows || []).map((r) => ({ ...r, _title: `${r.featured ? '⭐ ' : ''}${r.name}`, _summary: `${r.department || 'No department'} · ${price(r)}${r.description ? ' · ' + r.description : ''}` }))} />
    </>
  );
}
