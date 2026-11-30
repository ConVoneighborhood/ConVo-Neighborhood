'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const GROUPS = [
  ['neighbor', 'Neighbor', 'Client, customer or prospect'],
  ['job_seeker', 'Job Seeker', 'Career coaching and job search support'],
  ['resident', 'Resident', 'CVN contractor'],
  ['kinfolk', 'Kinfolk', 'Partner, mentor or brand ambassador'],
];

export default function Register() {
  const [form, setForm] = useState({ professional_name: '', email: '', password: '', account_type: 'neighbor' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function onSubmit(e) {
    e.preventDefault(); setBusy(true); setError('');
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email: form.email, password: form.password,
      options: { data: { professional_name: form.professional_name, account_type: form.account_type }, emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) return setError(error.message);
    if (data.session) window.location.href = '/dashboard'; else setDone(true);
  }
  async function google() {
    // Google sign-ups start as Neighbors; the Owner can change the account type in Admin.
    await createClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback` } });
  }
  if (done) return <div className="card" style={{ maxWidth: 520, margin: '20px auto' }}><h1>Check your email</h1><p>We sent a confirmation link to <b>{form.email}</b>. Click it to open your workstation.</p></div>;
  return (
    <div className="card" style={{ maxWidth: 560, margin: '20px auto' }}>
      <h1>Join the Neighborhood</h1>
      <form onSubmit={onSubmit}>
        <label>I am joining as a…</label>
        {GROUPS.map(([v, t, d]) => (
          <label key={v} className="choice"><input type="radio" name="g" value={v} checked={form.account_type === v} onChange={set('account_type')} /><span><b>{t}</b><br /><span className="muted">{d}</span></span></label>
        ))}
        <label htmlFor="n">Professional name</label>
        <input id="n" required value={form.professional_name} onChange={set('professional_name')} />
        <label htmlFor="e">Email</label>
        <input id="e" type="email" required value={form.email} onChange={set('email')} />
        <label htmlFor="p">Password (at least 8 characters)</label>
        <input id="p" type="password" minLength={8} required value={form.password} onChange={set('password')} />
        {error && <p className="error">{error}</p>}
        <p><button className="btn" disabled={busy} style={{ width: '100%' }}>{busy ? 'Creating…' : 'Create account'}</button></p>
      </form>
      <button className="btn gold" style={{ width: '100%' }} onClick={google}>Sign up with Google</button>
      <p className="muted">Staff and leadership accounts are set up by the Owner.</p>
    </div>
  );
}
