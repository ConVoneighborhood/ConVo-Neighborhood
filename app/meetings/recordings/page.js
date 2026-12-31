import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { RecordingDesk } from '@/components/Recordings';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Recordings | Neighborhood Portal' };

export default async function Recordings() {
  const { supabase, user } = await getSession();
  if (!user) redirect('/login?next=/meetings/recordings');
  const { data: ok } = await supabase.rpc('rec_admin');
  if (!ok) return <div className="card"><h1>Recordings</h1><p>Only the Owner and Admin can open recordings. Released training videos are in the <a href="/cafe">Study Hall Café</a>.</p></div>;
  const { data, error } = await supabase.rpc('rec_list');
  return (
    <>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #2f6fd1, #2a1a0c)' }}><h1>🎬 Recordings</h1><p style={{ margin: 0 }}>Every meeting lands here first. Watch it, then put it in the Study Hall Café, approve it as content, keep it private or delete it.</p></section>
      {error ? <div className="card"><p>Recordings could not load. Refresh to try again.</p></div> : <RecordingDesk list={data || []} />}
    </>
  );
}
