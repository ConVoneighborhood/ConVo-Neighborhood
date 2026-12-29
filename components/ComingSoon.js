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
        <span className="soon-text"><span className="soon-big">COMING SOON</span><span className="soon-small">Login feature</span></span>
      </div>
      <p className="soon-lede">
        The ball is in your hands. Anyone can request a key, any time. We are testing accounts with our team and opening by January 10, 2027. Once you are in, you can follow your projects and invoices, message and meet with your team, and use our self-help tools. Join the list and we will reach out as soon as your account is ready.
      </p>
      <p className="muted" style={{ textAlign: 'center', fontSize: '.9rem' }}>Some accounts may wait, or stay closed, while we finish our technical compliance checks. You can always call, text or buy without one.</p>
      {done ? (
        <p className="success" role="status"><b>You&rsquo;re on the list!</b> We&rsquo;ll email {f.email} when accounts open.</p>
      ) : (
        <form onSubmit={onSubmit}>
          <fieldset className="join-as">
            <legend>I would like to join as a…</legend>
            <div className="join-grid">
              {JOIN_AS.map(([v, t, , short]) => (
                <label key={v} className="join-opt">
                  <input type="radio" name="wl-interest" value={v} required checked={f.interest === v} onChange={set('interest')} />
                  <span><b>{t}</b><small>{short}</small></span>
                </label>
              ))}
            </div>
            {chosen && <p className="join-about">{chosen[2]}</p>}
          </fieldset>
          <label htmlFor="wl-name">Your name</label>
          <input id="wl-name" autoComplete="name" value={f.name} onChange={set('name')} maxLength={120} />
          <label htmlFor="wl-email">Email</label>
          <input id="wl-email" type="email" autoComplete="email" required value={f.email} onChange={set('email')} maxLength={254} />
          <label htmlFor="wl-note">What are you looking for? (optional)</label>
          <textarea id="wl-note" rows={2} value={f.note} onChange={set('note')} maxLength={1000} />
          {error && <p className="error">{error}</p>}
          <button className="btn soon-go" disabled={busy}>{busy ? 'Saving…' : 'Keep me posted'}</button>
        </form>
      )}
      <p className="soon-links">
        <a href="/careers/">Apply for a job</a>
        <a href="/services/">Buy our services</a>
        <a href="tel:+14045795849">Call or text us</a>
      </p>
    </div>
  );
}
