'use client';
// Plays once after every sign-in to a registered account: the visionary rises in, frames the welcome with his
// hands, then the splash fades away. Tied to the account's last sign-in time, so it shows once per log in.
import { useEffect, useState } from 'react';

const KEY = 'cvn-welcome-seen';

export default function WelcomeSplash({ name, signedInAt }) {
  const [phase, setPhase] = useState('off'); // off | in | out

  useEffect(() => {
    if (!signedInAt) return;
    try {
      if (window.self !== window.top) return; // not inside workstation windows
      if (localStorage.getItem(KEY) === signedInAt) return;
      localStorage.setItem(KEY, signedInAt);
    } catch { return; }
    setPhase('in');
    const t1 = setTimeout(() => setPhase('out'), 3400);
    const t2 = setTimeout(() => setPhase('off'), 4100);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [signedInAt]);

  if (phase === 'off') return null;
  const close = () => { setPhase('out'); setTimeout(() => setPhase('off'), 600); };

  return (
    <div className={`welcome ${phase}`} role="dialog" aria-label="Welcome" onClick={close}>
      <div className="welcome-rays" aria-hidden="true" />
      <div className="welcome-frame">
        <span className="wf-c tl" /><span className="wf-c tr" /><span className="wf-c bl" /><span className="wf-c br" />
        <img src="/images/cvn-coin-256.png" alt="" width="64" height="64" className="welcome-coin" />
        <p className="welcome-kicker">Your digital key opened the door</p>
        <h2>Welcome home{name ? `, ${name}` : ''}.</h2>
        <p className="welcome-line">Picture it. We’ll build it together.</p>
      </div>
      <img src="/images/welcome-visionary.webp" alt="" className="welcome-man" width="731" height="796" />
      <div className="welcome-groove" aria-hidden="true" />
      <button type="button" className="welcome-skip" onClick={close}>Skip</button>
    </div>
  );
}
