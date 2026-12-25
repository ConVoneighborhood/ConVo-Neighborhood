'use client';
import { oauthRedirect } from '@/lib/oauth';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { about } from '@/lib/roles';
import PasswordField from '@/components/PasswordField';
import AuthPanel, { GoogleButton } from '@/components/AuthPanel';

const GROUPS = [
  ['neighbor', 'Neighbor', 'Also known as prospect, customer or client. Access right away.'],
  ['job_seeker', 'Job Seeker', 'Career coaching and job search support. Access right away.'],
  ['resident', 'Resident', 'Also known as contractor. Start your application now; full access after approval.'],
  ['kinfolk', 'Kinfolk', 'Also known as partner or brand ambassador. Full access after approval.'],
];
const TEAM = [
  ['admin_assistant', 'Admin Assistant', "The Owner's administrative support"],
  ['c_suite', 'C-Suite', 'Executive officers'],
  ['board', 'Board of Directors', 'Board members'],
  ['part_owner', 'Part Owner', 'Co-owners of the firm'],
];

// Referral code saved by the website when someone arrived with ?ref=… (kept 30 days).
function savedRef() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('ref');
    if (fromUrl && /^[a-z]+-\d+$/i.test(fromUrl)) return fromUrl.toLowerCase();
    const v = JSON.parse(localStorage.getItem('cvn_ref') || 'null');
    return v && v.code && Date.now() - v.at < 30 * 864e5 ? v.code : undefined;
  } catch { return undefined; }
}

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
      options: { data: { professional_name: form.professional_name, account_type: form.account_type, country: form.country, region: form.region, ref: savedRef() }, emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    if (error) return setError(error.message);
    if (data.session) window.location.href = '/dashboard'; else setDone(true);
  }
  async function google() {
    // Google sign-ups start as Neighbors; the Owner can change the account type in Admin.
    await createClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: oauthRedirect('/auth/callback') } });
  }
  const intro = { lottie: 'digital-key', title: 'Create digital key', lede: 'Your digital key opens your door to the Neighborhood. Pick the account that fits you, or apply to become a future Resident.' };
  if (done) return (
    <AuthPanel {...intro} heading="Check your email">
      <p>We sent a confirmation link to <b>{form.email}</b>. Click it to open your workstation.</p>
    </AuthPanel>
  );
  return (
    <AuthPanel {...intro} heading="Get your key">
      <form onSubmit={onSubmit}>
        <label>I am joining as a…</label>
        {GROUPS.map(([v, t, d]) => (
          <label key={v} className="choice" title={about(v)}><input type="radio" name="g" value={v} checked={form.account_type === v} onChange={set('account_type')} /><span><b>{t}</b><br /><span className="muted">{d}</span></span></label>
        ))}
        <p><button type="button" className="btn ghost sm" onClick={() => setShowTeam(!showTeam)}>{showTeam ? 'Hide firm team accounts' : 'I am on the firm team'}</button></p>
        {showTeam && TEAM.map(([v, t, d]) => (
          <label key={v} className="choice" title={about(v)}><input type="radio" name="g" value={v} checked={form.account_type === v} onChange={set('account_type')} /><span><b>{t}</b><br /><span className="muted">{d}. The Owner approves these accounts.</span></span></label>
        ))}
        <p className="type-about">{about(form.account_type)}</p>
        <p className="muted">Choose carefully: you will sign in with this account type every time.</p>
        <GoogleButton onClick={google}>Sign up with Google</GoogleButton>
        <p className="muted" style={{ fontSize: '.85rem' }}>Google sign-ups start as Neighbors. The Owner can change your account type afterwards.</p>
        <p className="or-line">or sign up with email</p>
        <label htmlFor="n">Professional name</label>
        <input id="n" required value={form.professional_name} onChange={set('professional_name')} />
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}><label htmlFor="c">Country</label><input id="c" value={form.country} onChange={set('country')} /></div>
          <div style={{ flex: 1 }}><label htmlFor="r">State or region</label><input id="r" value={form.region} onChange={set('region')} /></div>
        </div>
        <label htmlFor="e">Email</label>
        <input id="e" type="email" autoComplete="email" required value={form.email} onChange={set('email')} />
        <label htmlFor="p">Password (at least 8 characters)</label>
        <PasswordField id="p" autoComplete="new-password" minLength={8} value={form.password} onChange={set('password')} />
        {error && <p className="error">{error}</p>}
        <p><button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create my digital key'}</button></p>
      </form>
      <p className="auth-alt">Already have a key? <a href="/login">Sign in</a></p>
    </AuthPanel>
  );
}
