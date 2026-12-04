import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { RequestService, WithdrawRequest } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';
const ST = { new: ['Sent', 'wait'], in_talks: ['We will reach out', 'wait'], project_opened: ['Project opened', 'ok'], declined: ['Declined', 'bad'], withdrawn: ['Withdrawn', 'lock'] };

export default async function Shop() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/shop');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const [{ data: services }, { data: mine }, { data: firm }] = await Promise.all([
    supabase.from('cvn_services').select('*').eq('active', true).order('position'),
    supabase.from('service_requests').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    supabase.from('cvn_settings').select('value').eq('key', 'firm').maybeSingle(),
  ]);
  const groups = [...new Set((services || []).map((s) => s.department || 'More'))];
  const price = (r) => r.price != null ? `${r.price_label ? r.price_label + ' ' : ''}${new Intl.NumberFormat('en-US', { style: 'currency', currency: r.currency || 'USD' }).format(r.price)}${r.unit ? ' / ' + r.unit : ''}` : (r.price_label || 'Quote on request');
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #e8701a, #2a1a0c)' }}>
        <p className="pill">{firm?.value?.name || 'ConVo Neighborhood'} · {firm?.value?.tagline || 'Think for the future.'}</p>
        <h1>Services</h1>
        <p style={{ margin: 0, opacity: .92 }}>Everything CVN offers is open to everyone in the Neighborhood. Request what you need and the team will reach out.</p>
      </section>
      {(mine || []).length > 0 && (
        <div className="card">
          <h2>My requests</h2>
          {mine.map((r) => (
            <div key={r.id} className="file-row" style={{ alignItems: 'center' }}>
              <span><b>{r.service_name}</b> <span className={`pill ${ST[r.status][1]}`}>{ST[r.status][0]}</span>{r.staff_note ? <span className="muted"> · {r.staff_note}</span> : null}</span>
              {r.status === 'new' ? <WithdrawRequest id={r.id} /> : r.project_id ? <a className="btn ghost sm" href={`/projects/${r.project_id}`}>Open project</a> : null}
            </div>
          ))}
        </div>
      )}
      {groups.map((g) => (
        <div key={g}>
          <h2>{g}</h2>
          <div className="grid">
            {(services || []).filter((s) => (s.department || 'More') === g).map((s) => (
              <div key={s.id} className="card" style={{ borderTop: s.featured ? '6px solid var(--gold)' : undefined }}>
                {s.image_url && <img src={s.image_url} alt="" style={{ width: '100%', borderRadius: 12, aspectRatio: '16 / 9', objectFit: 'cover', marginBottom: 8 }} />}
                <h3 style={{ margin: '0 0 4px' }}>{s.featured ? '⭐ ' : ''}{s.name}</h3>
                {s.description && <p className="muted" style={{ marginTop: 0 }}>{s.description}</p>}
                <p style={{ fontWeight: 700 }}>{price(s)}</p>
                <RequestService service={s} />
              </div>
            ))}
          </div>
        </div>
      ))}
      {!(services || []).length && <div className="card"><p>Services are being added. Check back soon.</p></div>}
    </>
  );
}
