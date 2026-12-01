'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export default function LoginForm({ next, message }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);


  async function onSubmit(e) {
    e.preventDefault(); setBusy(true); setError('');
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError(error.message);
    window.location.href = next;
  }
  async function google() {
    const { error } = await createClient().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
    if (error) setError(error.message);
  }
  return (
    <div className="card" style={{ maxWidth: 460, margin: '20px auto' }}>
      <h1>Log in</h1>
      {message && <p className={message.startsWith('Sign-in did not finish') ? 'error' : 'success'}>{message}</p>}
      <button className="btn gold" style={{ width: '100%' }} onClick={google}>Continue with Google</button>
      <p className="muted" style={{ textAlign: 'center' }}>or</p>
      <form onSubmit={onSubmit}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <label htmlFor="password">Password</label>
        <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="error">{error}</p>}
        <p><button className="btn" disabled={busy} style={{ width: '100%' }}>{busy ? 'Logging in…' : 'Log in'}</button></p>
      </form>
      <p className="muted">New here? <a href="/register">Create your account</a></p>
    </div>
  );
}
