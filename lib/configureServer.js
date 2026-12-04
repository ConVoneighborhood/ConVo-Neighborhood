import { redirect } from 'next/navigation';
import { getSession } from '@/lib/supabase/server';
import { isMaster } from '@/lib/roles';

export async function masterSession(path) {
  const s = await getSession();
  if (!s.user) redirect(`/login?next=${path}`);
  if (!isMaster(s.profile)) redirect('/configure');
  return s;
}

export function CfgHero({ title, sub }) {
  return (
    <>
      <p><a href="/configure">← Configure</a></p>
      <section className="hero" style={{ background: 'linear-gradient(135deg, #b3261e, #2a1a0c)' }}>
        <p className="pill">⚙ Configure</p>
        <h1>{title}</h1>
        {sub && <p style={{ margin: 0, opacity: .92 }}>{sub}</p>}
      </section>
    </>
  );
}
