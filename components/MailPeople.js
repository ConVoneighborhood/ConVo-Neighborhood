'use client';
// Pick who to write to by name, and sign up for your own CVN address.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { label } from '@/lib/roles';
import { say } from '@/lib/mail';

const role = (p) => (p.account_type === 'office' ? 'The Owner and Admin Executive read this' : p.position_title || label(p.account_type));

// Names pop up from the first letter typed. Arrow keys and Enter work too.
export function PeoplePicker({ people, value, onChange, outside }) {
  const id = useId();
  const [q, setQ] = useState(value);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const box = useRef(null);
  const chosen = people.find((p) => p.address === value);
  const s = q.trim().toLowerCase();
  const hits = useMemo(() => {
    if (!s) return people;
    const starts = (p) => p.name.toLowerCase().split(/\s+/).some((w) => w.startsWith(s)) || p.name.toLowerCase().startsWith(s) || p.address.startsWith(s);
    return [...people.filter(starts), ...people.filter((p) => !starts(p) && p.name.toLowerCase().includes(s))];
  }, [people, s]).slice(0, 50);
  const pick = (p) => { onChange(p.address); setQ(p.name); setOpen(false); };
  if (chosen && !open) return (
    <div className="mp-field"><span className="mp-label" id={`${id}-l`}>To</span>
      <div className="mp-chosen" aria-labelledby={`${id}-l`}><span><b>{chosen.name}</b><small>{chosen.address}</small></span><button type="button" className="btn ghost sm" onClick={() => { onChange(''); setQ(''); setOpen(true); setTimeout(() => box.current?.focus(), 0); }}>Change</button></div></div>
  );
  return (
    <div className="mp-field" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <label htmlFor={id}>To</label>
      <input id={id} ref={box} role="combobox" autoComplete="off" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={open && hits[at] ? `${id}-${at}` : undefined}
        value={q} placeholder={outside ? 'Type a name, or a full email address' : 'Type a name'} required
        onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setAt(0); setOpen(true); onChange(e.target.value.includes('@') ? e.target.value.trim() : ''); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt(Math.min(at + 1, hits.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)); }
          else if (e.key === 'Enter' && open && hits[at]) { e.preventDefault(); pick(hits[at]); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      {open && (
        <ul id={`${id}-list`} role="listbox" aria-label="People in the portal" className="mp-list">
          {hits.map((p, i) => <li key={p.address} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); pick(p); }} onMouseEnter={() => setAt(i)}><b>{p.name}</b><small>{role(p)}</small></li>)}
          {!hits.length && <li className="muted">{outside ? 'Nobody by that name in the portal. You can type a full email address.' : 'Nobody by that name in the portal.'}</li>}
        </ul>
      )}
    </div>
  );
}

export function AddressSignUp({ address, name }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [v, setV] = useState(address.split('@')[0]);
  const [state, setState] = useState('ok');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true; setState('');
    const t = setTimeout(async () => { const { data } = await supabase.rpc('mail_check_address', { p_local: v }); if (live) setState(data || ''); }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [v, supabase]);
  return (
    <section className="card addr" aria-labelledby="addr-t">
      <div className="addr-grid">
        <form onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setMsg('');
          const { error } = await supabase.rpc('mail_choose_address', { p_local: v }); setBusy(false);
          if (error) return setMsg(say(error)); router.refresh();
        }}>
          <h2 id="addr-t" style={{ marginTop: 0 }}>Sign up for your CVN address</h2>
          <p>{name ? `${name}, this` : 'This'} is how people in the Neighborhood reach you. Use your professional or influencer name. You choose once, so make it one you will be proud to say out loud.</p>
          <label htmlFor="addr-v">Your address</label>
          <div className="addr-input"><input id="addr-v" value={v} maxLength={40} autoCapitalize="none" autoCorrect="off" spellCheck="false" aria-describedby="addr-s" onChange={(e) => setV(e.target.value.toLowerCase().replace(/\s+/g, '.'))} /><span>@convoneighborhood.com</span></div>
          <p id="addr-s" role="status" className={state === 'ok' ? 'addr-ok' : 'muted'}>{state === 'ok' ? '✓ It is yours if you want it.' : state || 'Checking…'}</p>
          <p><button className="btn" disabled={busy || state !== 'ok'}>{busy ? 'Saving…' : 'This is my address'}</button></p>
          {msg && <p role="alert">{msg}</p>}
        </form>
        <figure className="addr-video">
          <video controls playsInline preload="metadata" poster="/videos/cvn-address-sign-up.webp"><source src="/videos/cvn-address-sign-up.mp4" type="video/mp4" /></video>
          <figcaption className="muted">How to sign up, step by step. The words are on the screen.</figcaption>
        </figure>
      </div>
    </section>
  );
}
