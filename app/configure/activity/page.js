import { masterSession, CfgHero } from '@/lib/configureServer';
import { TABLE_LABEL } from '@/lib/configure';

export const dynamic = 'force-dynamic';
const OP = { insert: ['Added', 'ok'], update: ['Changed', 'wait'], delete: ['Deleted', 'bad'] };
const val = (v) => { const s = v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v); return s.length > 80 ? s.slice(0, 77) + '…' : s; };

export default async function Activity({ searchParams }) {
  const { supabase } = await masterSession('/configure/activity');
  const sp = await searchParams;
  const t = sp?.table || '';
  let q = supabase.from('cvn_audit').select('*').order('at', { ascending: false }).limit(200);
  if (t) q = q.eq('table_name', t);
  const [{ data: rows }, { data: ppl }] = await Promise.all([q, supabase.from('profiles').select('id,professional_name')]);
  const who = Object.fromEntries((ppl || []).map((p) => [p.id, p.professional_name]));
  const tables = [...new Set((rows || []).map((r) => r.table_name))].sort();
  return (
    <>
      <CfgHero title="🧾 Activity log" sub="Every change on the platform: who, when and what changed. Latest 200 shown." />
      <nav className="tabs"><a href="/configure/activity" className={!t ? 'on' : ''}>Everything</a>{tables.map((x) => <a key={x} href={`/configure/activity?table=${x}`} className={t === x ? 'on' : ''}>{TABLE_LABEL[x] || x}</a>)}</nav>
      {!(rows || []).length && <div className="card"><p>No activity yet.</p></div>}
      {(rows || []).map((r) => (
        <div key={r.id} className="card" style={{ marginBottom: 8, padding: 12 }}>
          <div><span className={`pill ${OP[r.op]?.[1]}`}>{OP[r.op]?.[0] || r.op}</span> <b>{TABLE_LABEL[r.table_name] || r.table_name}</b> <span className="muted">· {r.actor ? who[r.actor] || 'a member' : 'system'} · {new Date(r.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span></div>
          {r.op === 'update' && r.changes && (
            <div style={{ fontSize: '.85rem', marginTop: 4 }}>{Object.entries(r.changes).map(([k, c]) => <div key={k}><span className="muted">{k}:</span> {val(c.from)} → <b>{val(c.to)}</b></div>)}</div>
          )}
          {r.op !== 'update' && r.changes && <div className="muted" style={{ fontSize: '.85rem', marginTop: 4 }}>{val(r.changes.title || r.changes.name || r.changes.professional_name || r.changes.service_name || r.changes.topic || r.changes.body || r.row_key)}</div>}
        </div>
      ))}
    </>
  );
}
