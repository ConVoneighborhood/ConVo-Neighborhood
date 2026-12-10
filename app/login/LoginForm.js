'use client';
import { oauthRedirect } from '@/lib/oauth';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ACCOUNT_TYPES, about, typeMatches, wrongTypeMessage } from '@/lib/roles';
import PasswordField from '@/components/PasswordField';
import AuthPanel, { GoogleButton } from '@/components/AuthPanel';

export default function LoginForm({ next, message, type: startType, provider }) {
  const [type, setType] = useState(ACCOUNT_TYPES[startType] ? startType : '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const needType = () => {
    if (type) return false;
    setError('Choose your account type under “I am a…” first.');
    return true;
  };

  async function onSubmit(e) {
    e.preventDefault();
    if (needType()) return;
    setBusy(true); setError('');
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { setBusy(false); return setError(error.message); }
    // Block sign-in under the wrong "I am a…".
    const { data: profile } = await supabase.from('profiles').select('account_type').eq('id', data.user.id).maybeSingle();
    if (!typeMatches(profile, type)) {
      await supabase.auth.signOut();
      setBusy(false);
      return setError(wrongTypeMessage(type));
    }
    window.location.href = next;
  }
  async function google() {
    if (needType()) return;
    const q = new URLSearchParams({ next, type });
    const { error } = await createClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: oauthRedirect(`/auth/callback?${q}`) } });
    if (error) setError(error.message);
  }
  // Coming from the website's "Continue with Google" with the account type already chosen.
  useEffect(() => { if (provider === 'google' && type && !message) google(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AuthPanel lottie="neighborhood-portal" title="Neighborhood Portal" heading="Sign in"
      lede="Clients, partners, contractors and the whole ConVo team sign in here to reach their own portal.">
      {message && <p className={message.startsWith('Sign-in did not finish') || message.startsWith('This account') ? 'error' : 'success'}>{message}</p>}
      <label htmlFor="type">I am a…</label>
      <select id="type" required value={type} onChange={(e) => setType(e.target.value)}>
        <option value="" disabled>Choose the account type you signed up with</option>
        {Object.entries(ACCOUNT_TYPES).map(([v, t]) => <option key={v} value={v} title={about(v)}>{t.label}</option>)}
      </select>
      {type && <p className="type-about">{about(type)}</p>}
      <details className="type-guide">
        <summary>What do these mean?</summary>
        <dl>{Object.entries(ACCOUNT_TYPES).map(([v, t]) => <div key={v}><dt>{t.label}</dt><dd>{about(v)}</dd></div>)}</dl>
      </details>
      <p className="muted">You can only sign in as the account type you registered with. Signed up under the wrong one? <a href="/contact/?topic=support-business">Ask us</a> and the Owner will reset it.</p>
      <GoogleButton onClick={google} />
      <p className="or-line">or</p>
      <form onSubmit={onSubmit}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="password">Password</label>
        <PasswordField id="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="error">{error}</p>}
        <p><button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in with email'}</button></p>
      </form>
      <p className="auth-alt">New here? <a href="/register">Create your digital key</a></p>
    </AuthPanel>
  );
}
