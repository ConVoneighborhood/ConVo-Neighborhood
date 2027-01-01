'use client';
// The quick hand-over: what, who, the next move. Everything else is optional and folded away.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { STAGE, MAX } from '@/lib/handover';

const GROUPS = [['resident', 'Resident', (c) => c.account_type === 'resident'], ['kinfolk', 'Kinfolk', (c) => c.account_type === 'kinfolk'], ['neighbor', 'Neighbor', (c) => ['neighbor', 'job_seeker'].includes(c.account_type)],
  ['owner', 'Owner', (c) => c.account_type === 'owner'], ['admin', 'Admin Executive', (c) => c.account_type === 'admin_assistant'],
  ['team', 'CVN team', (c) => !['resident', 'kinfolk', 'neighbor', 'job_seeker', 'owner', 'admin_assistant'].includes(c.account_type)]];
// First the group, then the name. The name is what everyone sees.
export function ToWhom({ to, person, set, contacts }) {
  const at = contacts.find((c) => c.id === person);
  const [g, setG] = useState(at ? GROUPS.find(([, , f]) => f(at))?.[0] : '');
  const groups = GROUPS.filter(([, , f]) => contacts.some(f));
  const names = contacts.filter(GROUPS.find(([k]) => k === g)?.[2] || (() => false));
  const pick = (k, f) => { const l = contacts.filter(f); setG(k); set({ to: 'person', person: l.length === 1 ? l[0].id : '' }); };
  return (
    <fieldset className="join-as"><legend>Handed over to</legend>
      <div className="chips">{groups.map(([k, v, f]) => <button key={k} type="button" aria-pressed={to !== 'ai' && g === k} onClick={() => pick(k, f)}>{v}</button>)}
        <button type="button" aria-pressed={to === 'ai'} onClick={() => { setG(''); set({ to: 'ai', person: '' }); }}>AI</button></div>
      {to === 'ai' && <p className="muted">AI does the drafting. The Owner or the Admin Executive stays responsible, so there is always a name on it.</p>}
      {to !== 'ai' && g && <div className="name-picks" role="group" aria-label="Choose the name">{names.map((c) => <button key={c.id} type="button" className="who-plate" aria-pressed={person === c.id} onClick={() => set({ to: 'person', person: c.id })}><b>{c.name}</b><em>{c.role}</em></button>)}</div>}
    </fieldset>
  );
}

export default function HandoverForm({ start, contacts }) {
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
    const miss = [!f.title.trim() && 'what it is', (!f.to || (f.to === 'person' && !f.person)) && 'the name of who it goes to', !f.next_move.trim() && 'the next move'].filter(Boolean);
    if (miss.length) return setErr(`Still needed: ${miss.join(', ')}.`);
    setBusy(true);
    const { data, error } = await supabase.rpc('ho_create', { p: { ...f, progress: Number(f.progress) }, p_reviewers: rev, p_cc: cc.split(/[\s,;]+/).filter(Boolean) });
    if (error) { setBusy(false); return setErr(error.message); }
    router.push(`/handover/${data}`);
  }
  return (
    <form className="card hand-form" onSubmit={send}>
      <label htmlFor="ho-title">What is the project?</label>
      <input id="ho-title" maxLength={120} value={f.title} onChange={on('title')} placeholder="e.g. Doctor Herby label design" />
      <div className="chips" role="group" aria-label="How far along" style={{ marginTop: 10 }}>{Object.entries(STAGE).map(([k, v]) => <button key={k} type="button" aria-pressed={f.stage === k} onClick={() => set({ stage: k })}>{v}</button>)}</div>
      <div style={{ marginTop: 18 }}><ToWhom to={f.to} person={f.person} set={set} contacts={contacts} /></div>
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
        <select id="ho-rev" value="" onChange={(e) => e.target.value && setRev([...rev, e.target.value])}><option value="">Add a reviewer…</option>{contacts.filter((c) => c.id !== f.person && !rev.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.role}</option>)}</select>
        {rev.length > 0 && <div className="chips" style={{ marginTop: 8 }}>{rev.map((id) => <button key={id} type="button" aria-label={`Remove ${contacts.find((c) => c.id === id)?.name}`} onClick={() => setRev(rev.filter((x) => x !== id))}>{contacts.find((c) => c.id === id)?.name} ✕</button>)}</div>}
        <label htmlFor="ho-cc">Cc by email</label>
        <input id="ho-cc" value={cc} onChange={(e) => setCc(e.target.value)} placeholder="name@email.com, name@email.com" />
        <div className="fields hand-colors">
          <div><label htmlFor="ho-a">Brand color</label><input id="ho-a" type="color" value={f.color_a} onChange={on('color_a')} /></div>
          <div><label htmlFor="ho-b">Second color</label><input id="ho-b" type="color" value={f.color_b} onChange={on('color_b')} /></div>
        </div>
      </details>
      {err && <p role="alert" className="error">{err}</p>}
      <p><button className="btn hand-go" disabled={busy}>{busy ? 'Handing over…' : 'Handover'}</button></p>
    </form>
  );
}
