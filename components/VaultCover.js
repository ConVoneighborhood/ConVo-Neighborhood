'use client';
// A platform's username and password, hidden under the CVN coin Lottie. Click the coin: it bursts away and the login shows.
import { useRef, useState } from 'react';
import Lottie from '@/components/Lottie';

const IDLE = [0, 60];
const UNLOCK = [60, 100];

export default function VaultCover({ platform, name, saved, onSaved }) {
  const lot = useRef(null);
  const [state, setState] = useState('locked'); // locked | opening | open
  const [creds, setCreds] = useState({ username: '', password: '' });
  const [edit, setEdit] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');

  async function unlock() {
    if (state !== 'locked') return;
    setState('opening');
    setMsg('');
    lot.current?.play(UNLOCK);
    const r = await fetch(`/api/vault?platform=${encodeURIComponent(platform)}`, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setMsg(j.error || 'Could not open the vault.');
    else { setCreds({ username: j.username || '', password: j.password || '' }); if (!j.username && !j.password) setEdit(true); }
  }
  function lock() { setState('locked'); setEdit(false); setCreds({ username: '', password: '' }); setCopied(''); }

  async function save(e) {
    e.preventDefault();
    setBusy(true); setMsg('');
    const r = await fetch('/api/vault', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ platform, ...creds }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg(j.error || 'Could not save.');
    setEdit(false); setMsg('Saved and locked in the vault.'); onSaved?.(platform, true);
  }
  async function remove() {
    if (!window.confirm(`Remove your saved ${name} login?`)) return;
    const r = await fetch(`/api/vault?platform=${encodeURIComponent(platform)}`, { method: 'DELETE' });
    if (r.ok) { setCreds({ username: '', password: '' }); setEdit(true); onSaved?.(platform, false); setMsg('Removed.'); }
  }
  async function copy(what) {
    try { await navigator.clipboard.writeText(creds[what]); setCopied(what); setTimeout(() => setCopied(''), 1500); } catch {}
  }

  return (
    <div className="vault">
      <div className={`vault-body ${state === 'locked' ? 'hidden' : ''}`} aria-hidden={state === 'locked'}>
        {edit ? (
          <form onSubmit={save} className="vault-form">
            <label>Username or email<input value={creds.username} onChange={(e) => setCreds({ ...creds, username: e.target.value })} autoComplete="off" /></label>
            <label>Password<input type="password" value={creds.password} onChange={(e) => setCreds({ ...creds, password: e.target.value })} autoComplete="new-password" /></label>
            <div className="row-actions"><button className="btn sm" disabled={busy}>{busy ? 'Saving…' : 'Save to vault'}</button><button type="button" className="btn ghost sm" onClick={lock}>Cover it</button></div>
          </form>
        ) : (
          <>
            <div className="vault-line"><span className="muted">Username</span><b>{creds.username || '—'}</b><button className="ws-mini" onClick={() => copy('username')}>{copied === 'username' ? 'Copied' : 'Copy'}</button></div>
            <div className="vault-line"><span className="muted">Password</span><b className="mono">{creds.password || '—'}</b><button className="ws-mini" onClick={() => copy('password')}>{copied === 'password' ? 'Copied' : 'Copy'}</button></div>
            <div className="row-actions"><button className="btn sm" onClick={lock}>🔒 Cover it</button><button className="btn ghost sm" onClick={() => setEdit(true)}>Edit</button>{saved && <button className="btn ghost sm" onClick={remove}>Remove</button>}</div>
          </>
        )}
        {msg && <p className={msg.startsWith('Saved') || msg === 'Removed.' ? 'success' : 'error'}>{msg}</p>}
      </div>
      {state !== 'open' && (
        <button type="button" className={`vault-cover ${state}`} onClick={unlock} aria-label={`Show your ${name} login`}>
          <Lottie ref={lot} name="cvn-vault" segment={IDLE} className="vault-anim" onComplete={() => setState('open')} />
          {state === 'locked' && <span className="vault-hint">{saved ? 'Tap the coin to show your login' : 'Tap the coin to add your login'}</span>}
        </button>
      )}
    </div>
  );
}
