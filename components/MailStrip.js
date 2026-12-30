'use client';
// The running numbers at the top of the workstation for the Owner, Admin Executive, staff and contractors.
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { spamState, pct } from '@/lib/mail';

export default function MailStrip({ first }) {
  const supabase = useMemo(() => createClient(), []);
  const [m, setM] = useState(first);
  useEffect(() => {
    const load = async () => { if (document.hidden) return; const { data } = await supabase.rpc('mail_metrics', { p_days: 1 }); if (data) setM(data); };
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, [supabase]);
  if (!m?.today) return null;
  const goal = (n, g) => (g ? `${n} of ${g}` : n);
  const s = spamState(m.spam_rate);
  return (
    <a className="mailstrip" href="/mail/compliance" aria-label="Email numbers today. Open the daily check.">
      <span><b>{goal(m.today.direct, m.goal_direct)}</b> emails today</span>
      <span><b>{goal(m.today.marketing, m.goal_marketing)}</b> marketing today</span>
      <span><b>{m.today.inside}</b> inside the portal</span>
      <span>Spam <b>{pct(m.spam_rate)}</b> <i className={`pill ${s.tone}`}>{m.marketing_paused ? 'Marketing paused' : s.word}</i></span>
      <span>Daily check <b>{m.checks} of {m.team}</b> {!m.mine && <i className="pill wait">Yours is open</i>}</span>
    </a>
  );
}
