import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isDesk } from '@/lib/roles';
import Checklist from '@/components/Checklist';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Checklists | Neighborhood Portal' };
// The sheet's address is kept in the Google desk (table cvn_files), not in this public code.
const SHEET = 'Social & Community Platforms';
const TABS = [['desk', 'Owner and Admin'], ['handbooks', 'Handbooks'], ['marketing', 'Marketing analyst'], ['platforms', 'Social platforms']];

export default async function Checklists({ searchParams }) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect('/login?next=/checklists');
  const desk = isDesk(profile);
  const { data: marketing } = await supabase.rpc('check_can', { p_list: 'marketing' });
  if (!desk && !marketing) redirect('/dashboard');
  const tabs = desk ? TABS : TABS.filter(([k]) => !['desk', 'handbooks'].includes(k));
  const want = (await searchParams)?.list;
  const tab = tabs.some(([k]) => k === want) ? want : tabs[0][0];
  const { data: items, error } = tab === 'platforms' ? {} : await supabase.rpc('check_list', { p_list: tab });
  let sheet = null, gid = '0';
  if (tab === 'platforms') {
    const { data } = await supabase.from('cvn_files').select('url').eq('title', SHEET).eq('kind', 'sheet').limit(1).maybeSingle();
    if (data) { sheet = data.url.split(/[?#]/)[0].replace(/\/(edit|view|preview)$/, ''); gid = (data.url.match(/gid=(\d+)/) || [])[1] || '0'; }
  }
  return (
    <>
      <h1>Checklists</h1>
      <nav className="tabs" aria-label="Checklists">{tabs.map(([k, n]) => <a key={k} href={`/checklists?list=${k}`} className={k === tab ? 'on' : ''} aria-current={k === tab ? 'page' : undefined}>{n}</a>)}</nav>
      {error && <p className="error">The checklist did not load. Refresh to try again.</p>}
      {tab === 'platforms' ? (
        <div className="card">
          {sheet ? <>
            <div className="station-bar"><p style={{ margin: 0 }}>The master list lives in the OCD. Sign in to Google in this browser to edit it here.</p><a className="btn ghost sm" href={`${sheet}/edit#gid=${gid}`} target="_blank" rel="noopener noreferrer">Open in Google Sheets</a></div>
            <div className="station-frame"><iframe src={`${sheet}/edit?rm=minimal&gid=${gid}#gid=${gid}`} title="Social and community platforms master list" /></div>
          </> : <p>Add the sheet to the <a href="/workspace">Google desk</a> with the title “{SHEET}” and it opens here.</p>}
        </div>
      ) : <Checklist key={tab} list={tab} items={items || []} />}
    </>
  );
}
