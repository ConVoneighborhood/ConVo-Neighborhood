'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

import { JOIN_AS } from '@/lib/joinAs';
export { JOIN_AS };

function savedRef() {
  try {
    const v = JSON.parse(localStorage.getItem('cvn_ref') || 'null');
    return v && v.code && Date.now() - v.at < 30 * 864e5 ? v.code : null;
  } catch { return null; }
}

export default function ComingSoon({ source = 'portal' }) {
  const [f, setF] = useState({ name: '', email: '', interest: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const chosen = JOIN_AS.find(([v]) => v === f.interest);

  async function onSubmit(e) {
    e.preventDefault();
    if (!f.interest) return setError('Please choose what you would like to join as.');
    setBusy(true); setError('');
    const { error } = await createClient().from('cvn_waitlist').insert({
      email: f.email.trim().toLowerCase(), name: f.name.trim() || null, interest: f.interest,
      note: f.note.trim() || null, ref: savedRef(), source,
    });
    setBusy(false);
    if (error && error.code !== '23505') return setError('That did not go through. Please check your email address and try again.');
    setDone(true);
  }

  return (
    <div className="soon-sign">
      <div className="soon-board" role="img" aria-label="Coming soon: login feature">
        <span className="soon-bolt" aria-hidden="true">🔑</span>
        <span className="soon-big">COMING SOON</span>
        <span className="soon-small">Login feature</span>
      </div>
      <p className="soon-lede">
        We are still testing accounts with our team. Leave your email and we will reach out as soon as your digital key is ready.
      </p>
      {done ? (
        <p className="success" role="status"><b>You&rsquo;re on the list!</b> We&rsquo;ll email {f.email} when accounts open.</p>
      ) : (
        <form onSubmit={onSubmit}>
          <label htmlFor="wl-interest">I would like to join as a…</label>
          <select id="wl-interest" required value={f.interest} onChange={set('interest')}>
            <option value="" disabled>Choose one</option>
            {JOIN_AS.map(([v, t, d]) => <option key={v} value={v}>{t}: {d}</option>)}
          </select>
          {chosen && <p className="type-about"><b>{chosen[1]}:</b> {chosen[2]}</p>}
          <label htmlFor="wl-name">Your name</label>
          <input id="wl-name" autoComplete="name" value={f.name} onChange={set('name')} maxLength={120} />
          <label htmlFor="wl-email">Email</label>
          <input id="wl-email" type="email" autoComplete="email" required value={f.email} onChange={set('email')} maxLength={254} />
          <label htmlFor="wl-note">What are you looking for? (optional)</label>
          <textarea id="wl-note" rows={2} value={f.note} onChange={set('note')} maxLength={1000} />
          {error && <p className="error">{error}</p>}
          <p><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Keep me posted'}</button></p>
        </form>
      )}
      <p className="soon-apply">
        Looking for work? <a href="/careers/">Apply for a job now</a>
      </p>
      <p className="muted" style={{ fontSize: '.85rem' }}>
        You can still <a href="/services/">buy our services</a> today, or call or text <a href="tel:+14045795849">(404) 579-5849</a>.
      </p>
    </div>
  );
}
