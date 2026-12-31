import { BusinessOptIn, BusinessDetails, BPCheck } from '@/components/BusinessTools';

const d = (x) => (x ? new Date(x).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');

// One member's Business Packaging card. Used on /business, /business/[id] and inside the job seeker launchpad.
export default async function BusinessPackaging({ supabase, userId, viewer, compact = false }) {
  const isSelf = viewer.id === userId;
  const [{ data: b }, { data: steps }, { data: prog }, { data: canManage }] = await Promise.all([
    supabase.from('bp_members').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('bp_steps').select('*').eq('active', true).order('position'),
    supabase.from('bp_progress').select('*').eq('user_id', userId),
    supabase.rpc('bp_can_manage', { p_user: userId }),
  ]);
  const manage = !!canManage;
  const done = new Set((prog || []).map((x) => x.step_id));
  const count = (steps || []).filter((x) => done.has(x.id)).length;
  const total = (steps || []).length;

  return (
    <div className="card" id="business" style={{ borderTop: '6px solid #a87508' }}>
      <h2 style={{ marginTop: 0 }}>🏪 Business Packaging</h2>
      {!b?.opt_in ? (
        isSelf ? <>
          <p style={{ marginTop: 0 }}><b>Think for the future.</b> Anyone in the Neighborhood can build their own business or side hustle with CVN. When you are ready, you can choose to invest some of your own money to package your business, step by step. This is <b>only by your choice</b>.</p>
          {!compact && <ol className="muted" style={{ paddingLeft: 20 }}>{(steps || []).map((s) => <li key={s.id}>{s.title}</li>)}</ol>}
          <BusinessOptIn c={b} userId={userId} />
          {b?.opted_at && count > 0 && <p className="muted">You paused before · {count} steps were already done and are kept.</p>}
        </> : <p className="muted" style={{ marginTop: 0 }}>Not started. Only the member can choose to start Business Packaging.{b?.opted_at && count > 0 ? ` Paused · ${count} steps done.` : ''}</p>
      ) : (
        <>
          <p style={{ marginTop: 0 }}><b>{b.business_name || 'The business'}</b> · {b.kind === 'business' ? 'Full business' : 'Side hustle'}{b.opted_at ? <span className="muted"> · started {d(b.opted_at)}</span> : null}</p>
          {b.idea && <p className="muted" style={{ marginTop: 0 }}>{b.idea}</p>}
          <div className="bar" style={{ margin: '8px 0 4px' }}><span style={{ width: `${total ? (100 * count) / total : 0}%` }} /></div>
          <p className="muted" style={{ marginTop: 0 }}>{count} of {total} steps done{!manage ? ' · the CVN team checks these off as each one is delivered' : ''}</p>
          {(steps || []).map((st) => (
            <div key={st.id} className="file-row" style={{ alignItems: 'center' }}>
              <BPCheck userId={userId} step={st} done={done.has(st.id)} manage={manage} />
            </div>
          ))}
          {(isSelf || manage) && <p><a className="btn gold sm" href={`/handover/new?business=${userId}`}>Handed over</a></p>}
          {(isSelf || manage) && <BusinessDetails c={b} isSelf={isSelf} />}
        </>
      )}
    </div>
  );
}
