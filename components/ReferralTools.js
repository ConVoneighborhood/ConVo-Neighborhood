'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

const SITE = 'https://convoneighborhood.com';
export const shareLink = (code, path = '/') => `${SITE}${path}?ref=${encodeURIComponent(code)}`;

function useAct() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function act(fn, ok) {
    setBusy(true); setMsg('');
    const { error } = await fn(supabase);
    setBusy(false);
    if (error) { setMsg(error.message); return false; }
    setMsg(ok || ''); router.refresh(); return true;
  }
  return { act, busy, msg };
}
const Note = ({ msg }) => (msg ? <p className="muted" role="status" style={{ margin: '6px 0 0' }}>{msg}</p> : null);

export function GetMyCode() {
  const { act, busy, msg } = useAct();
  return (
    <div>
      <button className="btn" disabled={busy} onClick={() => act((s) => s.rpc('cvn_referral_code'), 'Your code is ready!')}>
        {busy ? 'Creating…' : 'Get my referral code'}
      </button>
      <Note msg={msg} />
    </div>
  );
}

// Copy and share buttons for a code. On phones, "Share" opens the phone's share sheet (texts, WhatsApp, social apps).
export function ShareCode({ code }) {
  const [copied, setCopied] = useState('');
  const links = [
    ['Home page', shareLink(code, '/')],
    ['Services & prices', shareLink(code, '/services/')],
    ['Website & app packages', shareLink(code, '/services/website/')],
    ['Create a digital key (sign up)', shareLink(code, '/register')],
  ];
  const copy = async (text, label) => {
    try { await navigator.clipboard.writeText(text); setCopied(label); setTimeout(() => setCopied(''), 2000); } catch { setCopied(''); }
  };
  const share = async (url) => {
    const text = `I work with ConVo Neighborhood, a brand and digital consultancy: websites, apps, branding and consulting. Use my code ${code}:`;
    if (navigator.share) { try { await navigator.share({ title: 'ConVo Neighborhood', text, url }); } catch {} }
    else copy(`${text} ${url}`, 'message');
  };
  return (
    <div className="ref-share">
      <div className="ref-code-row">
        <code className="ref-code">{code}</code>
        <button className="btn ghost" onClick={() => copy(code, 'code')}>{copied === 'code' ? 'Copied!' : 'Copy code'}</button>
      </div>
      <ul className="ref-links">
        {links.map(([label, url]) => (
          <li key={url}>
            <span><strong>{label}</strong><br /><small className="muted" style={{ wordBreak: 'break-all' }}>{url}</small></span>
            <span className="ref-link-btns">
              <button className="btn ghost" onClick={() => copy(url, url)}>{copied === url ? 'Copied!' : 'Copy link'}</button>
              <button className="btn" onClick={() => share(url)}>Share</button>
            </span>
          </li>
        ))}
      </ul>
      {copied === 'message' && <p className="muted" role="status">Message and link copied. Paste it anywhere.</p>}
    </div>
  );
}

export function IssueCode({ people }) {
  const { act, busy, msg } = useAct();
  const [who, setWho] = useState('');
  return (
    <div className="fields" style={{ alignItems: 'end' }}>
      <div>
        <label>Issue a code to</label>
        <select value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">Choose a person…</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.professional_name} · {p.account_type.replace('_', ' ')}</option>)}
        </select>
      </div>
      <div>
        <button className="btn" disabled={busy || !who} onClick={() => act((s) => s.rpc('cvn_referral_code', { target: who }), 'Code issued.')}>Issue next number</button>
        <Note msg={msg} />
      </div>
    </div>
  );
}

export function LogEvent({ codes }) {
  const { act, busy, msg } = useAct();
  const blank = { code_id: '', kind: 'purchase', customer_name: '', customer_email: '', description: '', amount: '', reward: '', external_ref: '' };
  const [f, setF] = useState(blank);
  const set = (x) => (e) => setF({ ...f, [x]: e.target.value });
  const cents = (v) => (v === '' ? null : Math.round(parseFloat(v) * 100));
  return (
    <div>
      <div className="fields">
        <div><label>Referral code</label>
          <select value={f.code_id} onChange={set('code_id')}>
            <option value="">Choose…</option>
            {codes.map((c) => <option key={c.code_id} value={c.code_id}>{c.code} · {c.full_name}</option>)}
          </select>
        </div>
        <div><label>What happened</label>
          <select value={f.kind} onChange={set('kind')}><option value="purchase">Purchase</option><option value="lead">Lead</option><option value="signup">Sign-up</option></select>
        </div>
      </div>
      <div className="fields">
        <div><label>Customer name</label><input value={f.customer_name} onChange={set('customer_name')} /></div>
        <div><label>Customer email</label><input type="email" value={f.customer_email} onChange={set('customer_email')} /></div>
      </div>
      <label>Service or product</label><input value={f.description} onChange={set('description')} placeholder="Website & App Development, Plus" />
      <div className="fields">
        <div><label>Sale amount ($)</label><input inputMode="decimal" value={f.amount} onChange={set('amount')} /></div>
        <div><label>Reward to the code holder ($)</label><input inputMode="decimal" value={f.reward} onChange={set('reward')} /></div>
      </div>
      <label>Stripe payment or invoice ID (optional)</label><input value={f.external_ref} onChange={set('external_ref')} />
      <p><button className="btn" disabled={busy || !f.code_id} onClick={async () => {
        const ok = await act((s) => s.from('referral_events').insert({
          code_id: f.code_id, kind: f.kind, customer_name: f.customer_name || null, customer_email: f.customer_email || null,
          description: f.description || null, amount_cents: cents(f.amount), reward_cents: cents(f.reward), external_ref: f.external_ref || null,
        }), 'Saved.');
        if (ok) setF(blank);
      }}>Save</button></p>
      <Note msg={msg} />
    </div>
  );
}

export function RewardStatus({ id, status }) {
  const { act, busy } = useAct();
  return (
    <select aria-label="Reward status" value={status} disabled={busy}
      onChange={(e) => act((s) => s.from('referral_events').update({ reward_status: e.target.value }).eq('id', id))}>
      {['pending', 'approved', 'paid', 'void'].map((x) => <option key={x} value={x}>{x}</option>)}
    </select>
  );
}

export function RetireCode({ id }) {
  const { act, busy } = useAct();
  return <button className="btn ghost" disabled={busy} onClick={() => { if (confirm('Retire this code? Its number is never reused.')) act((s) => s.from('referral_codes').update({ status: 'retired' }).eq('id', id)); }}>Retire</button>;
}

export function PercentSetting({ percent }) {
  const { act, busy, msg } = useAct();
  const [v, setV] = useState(String(percent));
  return (
    <div className="fields" style={{ alignItems: 'end' }}>
      <div><label>Reward on every payment (%)</label><input inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} /></div>
      <div>
        <button className="btn" disabled={busy} onClick={() => act((s) => s.rpc('cvn_set_referral_percent', { p: Number(v) }), 'Saved. New payments use this percentage.')}>Save percentage</button>
        <Note msg={msg} />
      </div>
    </div>
  );
}

export function SyncStripe() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  return (
    <div>
      <button className="btn ghost" disabled={busy} onClick={async () => {
        setBusy(true); setMsg('');
        const { data, error } = await supabase.functions.invoke('referral-sync');
        setBusy(false);
        if (error) return setMsg(error.message);
        if (!data?.configured) return setMsg('Automatic tracking turns on once the Stripe read key is added (see the note above).');
        setMsg(data.ok ? `Done: ${data.purchases} new purchases and ${data.renewals} renewals credited.` : `Stripe said: ${data.error}`);
        router.refresh();
      }}>{busy ? 'Checking Stripe…' : 'Check Stripe now'}</button>
      <Note msg={msg} />
    </div>
  );
}
