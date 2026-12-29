'use client';
import { oauthRedirect } from '@/lib/oauth';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ACCOUNT_TYPES } from '@/lib/roles';
import PasswordField from '@/components/PasswordField';
import AuthPanel, { GoogleButton } from '@/components/AuthPanel';
import ComingSoon from '@/components/ComingSoon';

export default function LoginForm({ next, message, type: startType, provider }) {
  const [type, setType] = useState(ACCOUNT_TYPES[startType] ? startType : '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const needType = () => false; // team sign-in: the account type comes from the account itself

  async function onSubmit(e) {
    e.preventDefault();
    if (needType()) return;
    setBusy(true); setError('');
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { setBusy(false); return setError(error.message); }
    // While accounts are in testing, only the team's accounts may sign in.
    const { data: open } = await supabase.rpc('cvn_login_open', { p_email: data.user.email });
    if (!open) {
      await supabase.auth.signOut();
      setBusy(false);
      return setError('Accounts are coming soon. Join the waiting list and we will reach out.');
    }
    window.location.href = next;
  }
  async function google() {
    if (needType()) return;
    const q = new URLSearchParams({ next });
    const { error } = await createClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: oauthRedirect(`/auth/callback?${q}`) } });
    if (error) setError(error.message);
  }
  // Coming from the website's "Continue with Google" with the account type already chosen.
  useEffect(() => { if (provider === 'google' && type && !message) google(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const [teamOpen, setTeamOpen] = useState(!!message);
  useEffect(() => { if (window.location.hash === '#team') setTeamOpen(true); }, []); // /login#team opens the team side
  const friendly = message && /database error|saving new user/i.test(message)
    ? 'Accounts are coming soon. Join the waiting list and we will reach out.' : message;

  return (
    <AuthPanel lottie="digital-key" title="Neighborhood Portal" heading={teamOpen ? 'Team sign-in' : 'Join the waiting list'}
      lede="Your own portal for projects, partnerships and work with ConVo Neighborhood.">
      <div className="auth-switch" role="group" aria-label="Choose how to continue">
        <button type="button" aria-pressed={!teamOpen} onClick={() => setTeamOpen(false)}>Waiting list</button>
        <button type="button" aria-pressed={teamOpen} onClick={() => setTeamOpen(true)}>Team sign-in</button>
      </div>
      <div hidden={teamOpen}><ComingSoon source="login" /></div>
      <div id="team" hidden={!teamOpen}>
        {friendly && <p className={friendly.startsWith('Sign-in did not finish') || friendly.startsWith('Accounts') ? 'error' : 'success'}>{friendly}</p>}
        <GoogleButton onClick={google} />
        <p className="or-line">or</p>
        <form onSubmit={onSubmit}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="password">Password</label>
          <PasswordField id="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          {error && <p className="error">{error}</p>}
          <button className="btn soon-go" disabled={busy}>{busy ? 'Signing in…' : 'Sign in with email'}</button>
        </form>
      </div>
    </AuthPanel>
  );
}
