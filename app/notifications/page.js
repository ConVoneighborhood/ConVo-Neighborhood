import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import MarkRead from '@/components/MarkRead';

export const dynamic = 'force-dynamic';

export default async function Notifications() {
  const { supabase, user } = await getSession();
  if (!user) redirect('/login');
  const { data } = await supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(100);
  const list = data || [];
  return (
    <>
      <h1>Notifications</h1>
      {list.some((n) => !n.read_at) && <MarkRead />}
      {!list.length && <div className="card"><p>Nothing yet.</p></div>}
      {list.map((n) => (
        <div key={n.id} className={`card ${n.read_at ? '' : 'unread'}`}>
          <p style={{ margin: 0 }}><b>{n.title}</b></p>
          {n.body && <p className="muted" style={{ margin: '4px 0' }}>{n.body}</p>}
          <p className="muted" style={{ margin: 0 }}>{new Date(n.created_at).toLocaleString()}{n.link && <> · <a href={n.link}>Open</a></>}</p>
        </div>
      ))}
    </>
  );
}
