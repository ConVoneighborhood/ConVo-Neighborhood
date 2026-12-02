import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { INVOICE_STATUS, money, day, pillFor } from '@/lib/projects';
import { InvoiceActions } from '@/components/ProjectTools';

export const dynamic = 'force-dynamic';

export default async function Invoices() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/invoices');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const desk = isDesk(profile);
  const { data } = await supabase.from('invoices').select('*, projects(title)').order('created_at', { ascending: false });
  const rows = data || [];
  let names = {};
  if (desk) {
    const { data: ppl } = await supabase.from('profiles').select('id,professional_name');
    names = Object.fromEntries((ppl || []).map((p) => [p.id, p.professional_name]));
  }
  const totals = {};
  rows.filter((i) => i.status === 'sent').forEach((i) => { totals[i.currency] = (totals[i.currency] || 0) + Number(i.amount); });
  const paid = {};
  rows.filter((i) => i.status === 'paid').forEach((i) => { paid[i.currency] = (paid[i.currency] || 0) + Number(i.amount); });
  const sum = (o) => Object.entries(o).map(([c, n]) => money(n, c)).join(' + ') || money(0);

  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #e8701a, #2a1a0c)' }}>
        <p className="pill">{desk ? 'Firm view · all invoices' : 'Neighborhood porch'}</p>
        <h1>Invoices</h1>
        <p style={{ margin: 0, opacity: .9 }}>Due: {sum(totals)} · Paid: {sum(paid)}</p>
      </section>
      {!rows.length && <div className="card"><p>No invoices yet.</p></div>}
      {rows.map((i) => (
        <div key={i.id} className="card file-row">
          <div>
            <b>{i.number}</b> <span className={`pill ${pillFor(i.status)}`}>{INVOICE_STATUS[i.status]}</span>
            <div>{i.description}</div>
            <div className="muted" style={{ fontSize: '.85rem' }}>
              {money(i.amount, i.currency)}{i.due_date ? ` · due ${day(i.due_date)}` : ''}{i.paid_at ? ` · paid ${day(i.paid_at)}` : ''}
              {desk && names[i.client_id] ? ` · ${names[i.client_id]}` : ''}
              {i.projects?.title ? <> · <a href={`/projects/${i.project_id}`}>{i.projects.title}</a></> : ''}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            {i.client_id === user.id && i.status === 'sent' && i.pay_link && <a className="btn gold sm" href={i.pay_link} target="_blank" rel="noopener noreferrer">Pay now</a>}
            {desk && <InvoiceActions invoice={i} />}
          </div>
        </div>
      ))}
    </>
  );
}
