'use client';
// The quick hand-over: what, who, the next move. Everything else is optional and folded away.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { STAGE, MAX } from '@/lib/handover';
import { label } from '@/lib/roles';

export function ToWhom({ to, person, set, contacts, me }) {
  const lead = (t) => contacts.some((c) => c.account_type === t && c.id !== me);
  const opts = [lead('owner') && ['owner', 'The Owner'], lead('admin_assistant') && ['admin', 'Admin Executive'], ['ai', 'AI'], ['person', 'Someone else']].filter(Boolean);
  const others = contacts.filter((c) => c.id !== me);
  return (
    <fieldset className="join-as"><legend>Who has it now?</legend>
      <div className="chips">{opts.map(([k, v]) => <button key={k} type="button" aria-pressed={to === k} onClick={() => set({ to: k })}>{v}</button>)}</div>
      {to === 'ai' && <p className="muted">AI does the drafting. The Owner or the Admin Executive stays responsible, so a person always has it.</p>}
      {to === 'person' && <><label htmlFor="ho-person">Choose a person</label>
        <select id="ho-person" value={person} onChange={(e) => set({ person: e.target.value })}><option value="">Choose…</option>{others.map((c) => <option key={c.id} value={c.id}>{c.name} · {label(c.account_type)}</option>)}</select></>}
    </fieldset>
  );
}

export default function HandoverForm({ start, contacts, me }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [f, setF] = useState({ title: '', stage: 'semi', to: '', person: '', stands: '', next_move: '', progress: 0, due_date: '', back_on: '', color_a: '#ec6d36', color_b: '#f3c548', ...start });
  const [rev, setRev] = useState([]);
  const [cc, setCc] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (o) => { setErr(""); setF((x) => ({ ...x, ...o })); };
  const on = (k) => (e) => set({ [k]: e.target.value });
  async function send(e) {
    e.preventDefault(); setErr('');
    const miss = [!f.title.trim() && 'what it is', !f.to && 'who has it now', f.to === 'person' && !f.person && 'the person', !f.next_move.trim() && 'the next move'].filter(Boolean);
    if (miss.length) return setErr(`Still needed: ${miss.join(', ')}.`);
    setBusy(true);
    const { data, error } = await supabase.rpc('ho_create', { p: { ...f, progress: Number(f.progress) }, p_reviewers: rev, p_cc: cc.split(/[\s,;]+/).filter(Boolean) });
    if (error) { setBusy(false); return setErr(error.message); }
    router.push(`/handover/${data}`);
  }
  return (
    <form className="card hand-form" onSubmit={send}>
      <label htmlFor="ho-title">What are you handing over?</label>
      <input id="ho-title" maxLength={120} value={f.title} onChange={on('title')} placeholder="e.g. Doctor Herby label design" />
      <div className="chips" role="group" aria-label="How far along" style={{ marginTop: 10 }}>{Object.entries(STAGE).map(([k, v]) => <button key={k} type="button" aria-pressed={f.stage === k} onClick={() => set({ stage: k })}>{v}</button>)}</div>
      <div style={{ marginTop: 18 }}><ToWhom to={f.to} person={f.person} set={set} contacts={contacts} me={me} /></div>
      <label htmlFor="ho-next">The next move</label>
      <input id="ho-next" maxLength={MAX} value={f.next_move} onChange={on('next_move')} placeholder="One action, e.g. Finish the back label and send it for review" />
      <details className="hand-more"><summary>Add dates, reviewers, email or colors</summary>
        <label htmlFor="ho-stands">Where it stands</label>
        <input id="ho-stands" maxLength={MAX} value={f.stands} onChange={on('stands')} placeholder="What is already done" />
        <label htmlFor="ho-pct">Done so far: {f.progress}%</label>
        <input id="ho-pct" type="range" min="0" max="100" step="5" value={f.progress} onChange={on('progress')} />
        <div className="fields">
          <div><label htmlFor="ho-due">Finish by</label><input id="ho-due" type="date" value={f.due_date} onChange={on('due_date')} /></div>
          <div><label htmlFor="ho-back">I am back on</label><input id="ho-back" type="date" value={f.back_on} onChange={on('back_on')} /></div>
        </div>
        <label htmlFor="ho-rev">Who should review it?</label>
        <select id="ho-rev" value="" onChange={(e) => e.target.value && setRev([...rev, e.target.value])}><option value="">Add a reviewer…</option>{contacts.filter((c) => c.id !== me && c.id !== f.person && !rev.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name} · {label(c.account_type)}</option>)}</select>
        {rev.length > 0 && <div className="chips" style={{ marginTop: 8 }}>{rev.map((id) => <button key={id} type="button" aria-label={`Remove ${contacts.find((c) => c.id === id)?.name}`} onClick={() => setRev(rev.filter((x) => x !== id))}>{contacts.find((c) => c.id === id)?.name} ✕</button>)}</div>}
        <label htmlFor="ho-cc">Cc by email</label>
        <input id="ho-cc" value={cc} onChange={(e) => setCc(e.target.value)} placeholder="name@email.com, name@email.com" />
        <div className="fields hand-colors">
          <div><label htmlFor="ho-a">Brand color</label><input id="ho-a" type="color" value={f.color_a} onChange={on('color_a')} /></div>
          <div><label htmlFor="ho-b">Second color</label><input id="ho-b" type="color" value={f.color_b} onChange={on('color_b')} /></div>
        </div>
      </details>
      {err && <p role="alert" className="error">{err}</p>}
      <p><button className="btn hand-go" disabled={busy}>{busy ? 'Handing over…' : 'Hand it over'}</button></p>
    </form>
  );
}
