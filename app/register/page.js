'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { about } from '@/lib/roles';

const GROUPS = [
  ['neighbor', 'Neighbor', 'Client, customer or prospect. Access right away.'],
  ['job_seeker', 'Job Seeker', 'Career coaching and job search support. Access right away.'],
  ['resident', 'Resident', 'CVN contractor. Start your application now; full access after approval.'],
  ['kinfolk', 'Kinfolk', 'Partner, mentor or brand ambassador. Full access after approval.'],
];
const TEAM = [
  ['admin_assistant', 'Admin Assistant', "The Owner's administrative support"],
  ['c_suite', 'C-Suite', 'Executive officers'],
  ['board', 'Board of Directors', 'Board members'],
  ['part_owner', 'Part Owner', 'Co-owners of the firm'],
];

export default function Register() {
  const [form, setForm] = useState({ professional_name: '', email: '', password: '', account_type: 'neighbor', country: '', region: '' });
  const [showTeam, setShowTeam] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  // Coming from the website's "Create digital key": preselect the account type, or go straight to Google.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get('type');
    if ([...GROUPS, ...TEAM].some(([v]) => v === t)) {
      setForm((f) => ({ ...f, account_type: t }));
      if (TEAM.some(([v]) => v === t)) setShowTeam(true);
    }
    if (q.get('provider') === 'google') google();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function onSubmit(e) {
    e.preventDefault(); setBusy(true); setError('');
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email: form.email, password: form.password,
      options: { data: { professional_name: form.professional_name, account_type: form.account_type, country: form.country, region: form.region }, emailRedirectTo: `${window.location.origin}/auth/callback` },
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
          <label key={v} className="choice" title={about(v)}><input type="radio" name="g" value={v} checked={form.account_type === v} onChange={set('account_type')} /><span><b>{t}</b><br /><span className="muted">{d}</span></span></label>
        ))}
        <p className="type-about">{about(form.account_type)}</p>
        <p className="muted">Choose carefully: you will sign in with this account type every time.</p>
        <p><button type="button" className="btn ghost sm" onClick={() => setShowTeam(!showTeam)}>{showTeam ? 'Hide' : 'I am on the firm team'}</button></p>
        {showTeam && TEAM.map(([v, t, d]) => (
          <label key={v} className="choice" title={about(v)}><input type="radio" name="g" value={v} checked={form.account_type === v} onChange={set('account_type')} /><span><b>{t}</b><br /><span className="muted">{d}. The Owner approves these accounts.</span></span></label>
        ))}
        <label htmlFor="n">Professional name</label>
        <input id="n" required value={form.professional_name} onChange={set('professional_name')} />
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}><label htmlFor="c">Country</label><input id="c" value={form.country} onChange={set('country')} /></div>
          <div style={{ flex: 1 }}><label htmlFor="r">State or region</label><input id="r" value={form.region} onChange={set('region')} /></div>
        </div>
        <label htmlFor="e">Email</label>
        <input id="e" type="email" required value={form.email} onChange={set('email')} />
        <label htmlFor="p">Password (at least 8 characters)</label>
        <input id="p" type="password" minLength={8} required value={form.password} onChange={set('password')} />
        {error && <p className="error">{error}</p>}
        <p><button className="btn" disabled={busy} style={{ width: '100%' }}>{busy ? 'Creating…' : 'Create account'}</button></p>
      </form>
      <button className="btn gold" style={{ width: '100%' }} onClick={google}>Sign up with Google</button>
      <p className="muted">Google sign-ups start as Neighbors. The Owner can change your account type afterwards.</p>
    </div>
  );
}
