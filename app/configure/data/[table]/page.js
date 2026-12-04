import { notFound, redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isMaster } from '@/lib/roles';
import { TABLE_LABEL } from '@/lib/configure';
import { DataEditor } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';

export default async function TableEditor({ params }) {
  const { table } = await params;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=/configure/data/${table}`);
  if (!isMaster(profile)) redirect('/configure');
  if (!/^[a-z_]+$/.test(table)) notFound();
  const { data: columns } = await supabase.rpc('cfg_columns', { p_table: table });
  if (!columns?.length) notFound();
  const pk = columns.filter((c) => c.is_pk).map((c) => c.column_name);
  const order = ['created_at', 'updated_at', 'position', 'member_no'].find((c) => columns.some((x) => x.column_name === c));
  let q = supabase.from(table).select('*').limit(500);
  if (order) q = q.order(order, { ascending: order === 'position' || order === 'member_no' });
  const { data: rows, error } = await q;

  return (
    <>
      <p><a href="/configure#data">← Configure</a></p>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #b3261e, #2a1a0c)' }}>
        <p className="pill">Configure · platform data</p>
        <h1>{TABLE_LABEL[table] || table}</h1>
        <p style={{ margin: 0, opacity: .92 }}>{(rows || []).length}{(rows || []).length === 500 ? '+' : ''} rows · table <code>{table}</code> · {columns.length} fields</p>
      </section>
      {error && <div className="card"><p style={{ color: 'var(--bad)' }}>{error.message}</p></div>}
      {!pk.length ? <div className="card"><p>This table has no key, so rows can be viewed but not edited here.</p></div> : null}
      <DataEditor table={table} columns={columns} rows={rows || []} pk={pk.length ? pk : [columns[0].column_name]} />
    </>
  );
}
