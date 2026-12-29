import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import { sortReleases, when } from '@/lib/releases';
import ReleaseFeed from '@/components/ReleaseFeed';
import ReleaseEditor from '@/components/ReleaseEditor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Release calendar | ConVo Neighborhood' };

export default async function Releases() {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/releases');
  if (!profile || profile.status !== 'approved') redirect('/dashboard');
  const desk = isDesk(profile);
  const { data, error } = await supabase.from('cvn_releases').select('*');
  const rows = sortReleases(data);
  const shown = rows.filter((r) => r.visible);
  const hidden = rows.filter((r) => !r.visible);
  const card = (r) => {
    const w = when(r);
    return (
      <article key={r.id} className="card rel-card">
        {r.image_url && <img src={r.image_url} alt="" loading="lazy" />}
        <p className="row-actions"><span className="pill">{r.kind}</span><span className={`pill ${w.tone}`}>{w.text}</span></p>
        <h3>{r.name}</h3>
        {r.blurb && <p className="muted">{r.blurb}</p>}
        {r.url && <p><a href={r.url}>{r.status === 'open' ? 'Visit' : 'Take a look'} →</a></p>}
        {desk && w.past && <p className="error">This date has passed. Mark it open or move it.</p>}
        {desk && <ReleaseEditor row={r} />}
      </article>
    );
  };
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #e8701a, #2a1a0c)' }}>
        <p className="pill">Release calendar</p>
        <h1>What is next in the Neighborhood</h1>
        <p style={{ margin: 0, opacity: .92 }}>Every opening date in one place, for our Neighbors, Kinfolk and Residents.</p>
      </section>
      {error && <div className="card"><p>The calendar could not load. Refresh the page to try again.</p></div>}
      <ReleaseFeed rows={shown} title="The feed" more={false} />
      <h2>The catalog</h2>
      <div className="grid">{shown.map(card)}</div>
      {desk && (
        <section style={{ marginTop: 26 }}>
          <h2>Only the firm can see these ({hidden.length})</h2>
          <p className="muted">Fill in the line and tick &ldquo;Members can see it&rdquo; when a project is ready to be announced.</p>
          <div className="card"><ReleaseEditor /></div>
          <div className="grid">{hidden.map(card)}</div>
        </section>
      )}
    </>
  );
}
