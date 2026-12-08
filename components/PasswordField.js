'use client';
// A password box with a Show / Hide button, so people can check what they typed.
import { useState } from 'react';

export default function PasswordField({ id, value, onChange, autoComplete = 'current-password', minLength, required = true }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="pw-field">
      <input id={id} type={shown ? 'text' : 'password'} autoComplete={autoComplete} minLength={minLength} required={required}
        value={value} onChange={onChange} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
      <button type="button" className="pw-toggle" onClick={() => setShown((s) => !s)} aria-controls={id} aria-pressed={shown}
        aria-label={shown ? 'Hide password' : 'Show password'}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
          {shown && <path d="M3 3l18 18" />}
        </svg>
        <span>{shown ? 'Hide' : 'Show'}</span>
      </button>
    </div>
  );
}
