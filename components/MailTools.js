'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { CHECKS, say } from '@/lib/mail';

function useRun() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const run = async (fn, args, ok) => {
    setBusy(true); setMsg('');
    const { data, error } = await supabase.rpc(fn, args);
    setBusy(false); setMsg(error ? say(error) : typeof ok === 'function' ? ok(data) : ok);
    if (!error) router.refresh();
    return !error;
  };
  return { supabase, router, busy, setBusy, msg, setMsg, run };
}

export function DailyCheck({ mine, master }) {
  const { busy, msg, run } = useRun();
  const list = [...CHECKS.team, ...(master ? CHECKS.master : [])];
  const [on, setOn] = useState(mine?.items || []);
  const [gmail, setGmail] = useState(mine?.gmail_rate ?? '');
  const [note, setNote] = useState(mine?.note || '');
  const all = list.every(([k]) => on.includes(k));
  return (
    <form onSubmit={(e) => { e.preventDefault(); run('mail_save_check', { p_items: on, p_gmail: master && gmail !== '' ? Number(gmail) : null, p_note: note }, 'Saved. Thank you for looking out for the firm.'); }}>
      {list.map(([k, t]) => <label key={k} className="rel-check" style={{ marginBottom: 10 }}><input type="checkbox" checked={on.includes(k)} onChange={(e) => setOn(e.target.checked ? [...on, k] : on.filter((x) => x !== k))} /> {t}</label>)}
      {master && <label>Gmail spam number from Postmaster Tools (percent)<input type="number" step="0.01" min="0" max="100" value={gmail} onChange={(e) => setGmail(e.target.value)} placeholder="Leave empty if it shows no data" /></label>}
      <label>Anything the office should know?<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button className="btn" disabled={busy || !all}>{busy ? 'Saving…' : mine ? 'Update my check' : 'Finish my check'}</button>
      {!all && <p className="muted">Tick every line to finish.</p>}<p role="status">{msg}</p>
    </form>
  );
}

export function Connection() {
  const { supabase, router, busy, setBusy, msg, setMsg } = useRun();
  const [r, setR] = useState(null);
  async function check() {
    setBusy(true); setMsg('');
    const { data, error } = await supabase.functions.invoke('mail-worker', { body: { check: true } });
    setBusy(false);
    if (error) return setMsg('The check did not run. Try again in a minute.');
    setR(data); setMsg(data.ok ? 'Outside email is on.' : data.message || 'Not ready yet. See below.'); router.refresh();
  }
  return <><button type="button" className="btn" disabled={busy} onClick={check}>{busy ? 'Checking…' : 'Check the connection'}</button><p role="status">{msg}</p>
    {r?.domains && <ul>{r.domains.map((d) => <li key={d.name}><b>{d.name}</b>: {d.status === 'verified' ? 'ready' : d.status.replace(/_/g, ' ')}</li>)}<li><b>Incoming mail secret</b>: {r.webhook ? 'added' : 'not added yet'}</li></ul>}</>;
}

export function GiveAddress({ people }) {
  const { busy, msg, run } = useRun();
  const slug = (n) => (n || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '').slice(0, 40);
  const [f, setF] = useState({ user: '', local: '', name: '' });
  return (
    <form onSubmit={async (e) => { e.preventDefault(); if (await run('mail_give_address', { p_user: f.user, p_local: f.local, p_name: f.name }, (d) => `${d} is ready.`)) setF({ user: '', local: '', name: '' }); }}>
      <label>Who is it for?<select required value={f.user} onChange={(e) => { const p = people.find((x) => x.id === e.target.value); setF({ user: e.target.value, name: p?.professional_name || '', local: slug(p?.professional_name) }); }}><option value="">Choose a person</option>{people.map((p) => <option key={p.id} value={p.id}>{p.professional_name || p.email}</option>)}</select></label>
      <label>Name people see<input required maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label>Address (before @convoneighborhood.com)<input required maxLength={41} value={f.local} onChange={(e) => setF({ ...f, local: e.target.value })} /></label>
      <button className="btn" disabled={busy}>Create the address</button><p role="status">{msg}</p>
    </form>
  );
}
export function AddressSwitch({ id, active }) {
  const { busy, msg, run } = useRun();
  return <><button type="button" className="btn ghost sm" disabled={busy} onClick={() => run('mail_set_active', { p_account: id, p_active: !active }, '')}>{active ? 'Close' : 'Reopen'}</button> {msg}</>;
}
export function MailSettings({ value, people }) {
  const { busy, msg, run } = useRun();
  const [f, setF] = useState({ goal_direct: value.goal_direct ?? '', goal_marketing: value.goal_marketing ?? '', daily_limit: value.daily_limit ?? 100, postal_address: value.postal_address || '', marketers: value.marketers || [] });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={(e) => { e.preventDefault(); const p = { postal_address: f.postal_address, marketers: f.marketers, daily_limit: Number(f.daily_limit) || 100 }; for (const k of ['goal_direct', 'goal_marketing']) if (f[k] !== '') p[k] = Number(f[k]); run('mail_save_settings', { p }, 'Saved.'); }}>
      <label>Daily goal: emails to people<input type="number" min="0" value={f.goal_direct} onChange={set('goal_direct')} /></label>
      <label>Daily goal: marketing emails<input type="number" min="0" value={f.goal_marketing} onChange={set('goal_marketing')} /></label>
      <label>Most emails in 24 hours, sent and received (100 on the free plan)<input type="number" min="1" value={f.daily_limit} onChange={set('daily_limit')} /></label>
      <label>Firm mailing address (street or PO box, printed on marketing email by law)<input maxLength={300} value={f.postal_address} onChange={set('postal_address')} placeholder="PO Box 000, Austin, TX 78700" /></label>
      <fieldset style={{ border: 0, padding: 0, margin: '0 0 12px' }}><legend><b>Who runs email marketing with you?</b></legend>
        {people.filter((p) => !p.master).map((p) => <label key={p.id} className="rel-check"><input type="checkbox" checked={f.marketers.includes(p.id)} onChange={(e) => setF({ ...f, marketers: e.target.checked ? [...f.marketers, p.id] : f.marketers.filter((x) => x !== p.id) })} /> {p.professional_name || p.email}</label>)}
        {!people.some((p) => !p.master) && <p className="muted">Contractors and staff show here once they are approved.</p>}</fieldset>
      <button className="btn" disabled={busy}>Save</button><p role="status">{msg}</p>
    </form>
  );
}
export function Resume() {
  const { busy, msg, run } = useRun();
  return <><button type="button" className="btn" disabled={busy} onClick={() => run('mail_save_settings', { p: { marketing_paused: false } }, 'Marketing is on again.')}>We fixed it. Turn marketing back on</button><p role="status">{msg}</p></>;
}
export function Pause() {
  const { busy, msg, run } = useRun();
  return <><button type="button" className="btn ghost" disabled={busy} onClick={() => run('mail_save_settings', { p: { marketing_paused: true } }, 'Marketing is paused.')}>Pause marketing</button> {msg}</>;
}
export function AddContact() {
  const { busy, msg, run } = useRun();
  const blank = { email: '', name: '', source: '' }; const [f, setF] = useState(blank);
  return (
    <form onSubmit={async (e) => { e.preventDefault(); if (await run('mail_add_contact', { p_email: f.email, p_name: f.name, p_source: f.source }, 'Added.')) setF(blank); }}>
      <label>Email<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label>Name<input maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label>How did they say yes?<input required minLength={3} maxLength={200} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="Signed the sheet at our January event" /></label>
      <button className="btn" disabled={busy}>Add this person</button><p role="status">{msg}</p>
    </form>
  );
}
export function WriteCampaign() {
  const { supabase, router, busy, setBusy, msg, setMsg } = useRun();
  const [f, setF] = useState({ subject: '', body: '' });
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); const { error } = await supabase.from('mail_campaigns').insert({ subject: f.subject.trim(), body: f.body.trim(), status: 'ready' }); setBusy(false); setMsg(error ? 'That did not save. The message needs at least 10 letters.' : 'Saved for the Owner or Admin Executive to send.'); if (!error) { setF({ subject: '', body: '' }); router.refresh(); } }}>
      <label>Subject<input required minLength={3} maxLength={200} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></label>
      <label>Message<textarea required minLength={10} maxLength={20000} rows={8} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
      <p className="muted">The coin, the unsubscribe link and our mailing address are added for you.</p>
      <button className="btn" disabled={busy}>Save the campaign</button><p role="status">{msg}</p>
    </form>
  );
}
export function SendCampaign({ id, count }) {
  const { busy, msg, run } = useRun(); const [sure, setSure] = useState(false);
  return <p className="row-actions">{sure ? <><button type="button" className="btn" disabled={busy} onClick={() => run('mail_send_campaign', { p_campaign: id }, (n) => `${n} emails are lined up.`)}>Yes, send to {count} {count === 1 ? 'person' : 'people'}</button><button type="button" className="btn ghost" onClick={() => setSure(false)}>Not yet</button></> : <button type="button" className="btn" disabled={!count} onClick={() => setSure(true)}>Send</button>}<span role="status">{msg}</span></p>;
}
