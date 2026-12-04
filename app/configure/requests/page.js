import { masterSession, CfgHero } from '@/lib/configureServer';
import { label } from '@/lib/roles';
import { RequestActions } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';
const ST = { new: ['New', 'wait'], in_talks: ['Reaching out', 'wait'], project_opened: ['Project opened', 'ok'], declined: ['Declined', 'bad'], withdrawn: ['Withdrawn', 'lock'] };

export default async function Requests({ searchParams }) {
  const { supabase } = await masterSession('/configure/requests');
  const sp = await searchParams;
  const f = sp?.show || 'open';
  const [{ data: rows }, { data: ppl }] = await Promise.all([
    supabase.from('service_requests').select('*').order('created_at', { ascending: false }),
    supabase.from('profiles').select('id,professional_name,member_id,account_type,status'),
  ]);
  const who = Object.fromEntries((ppl || []).map((p) => [p.id, p]));
  const leads = (ppl || []).filter((p) => p.status === 'approved' && !['neighbor', 'job_seeker'].includes(p.account_type));
  const R = rows || [];
  const shown = R.filter((r) => f === 'all' || (f === 'open' ? ['new', 'in_talks'].includes(r.status) : r.status === f));
  return (
    <>
      <CfgHero title="📥 Service requests" sub={`${R.filter((r) => r.status === 'new').length} new · ${R.filter((r) => r.status === 'in_talks').length} in talks · ${R.filter((r) => r.status === 'project_opened').length} turned into projects`} />
      <nav className="tabs">{[['open', 'Open'], ['project_opened', 'Projects opened'], ['declined', 'Declined'], ['all', 'All']].map(([k, v]) => <a key={k} href={`/configure/requests?show=${k}`} className={f === k ? 'on' : ''}>{v}</a>)}</nav>
      {!shown.length && <div className="card"><p>No requests here. Members request services from the Services page.</p></div>}
      {shown.map((r) => (
        <div key={r.id} className="card file-row">
          <div style={{ flex: 1, minWidth: 220 }}>
            <b>{r.service_name}</b> <span className={`pill ${ST[r.status][1]}`}>{ST[r.status][0]}</span>
            <div className="muted" style={{ fontSize: '.9rem' }}>{who[r.user_id]?.professional_name} · {who[r.user_id]?.member_id} · {label(who[r.user_id]?.account_type)} · {new Date(r.created_at).toLocaleDateString()}</div>
            {r.note && <p style={{ margin: '6px 0 0' }}>{r.note}</p>}
            {r.staff_note && <p className="muted" style={{ margin: '4px 0 0' }}>Firm note: {r.staff_note}</p>}
          </div>
          <RequestActions r={r} leads={leads} />
        </div>
      ))}
    </>
  );
}
