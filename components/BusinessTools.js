'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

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
const Warn = ({ text }) => (text ? <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700, margin: '6px 0 0' }}>{text}</p> : null);

export function BusinessOptIn({ c, userId }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({ name: c?.business_name || '', kind: c?.kind || 'side_hustle', idea: c?.idea || '' });
  const [agree, setAgree] = useState(false);
  const [warn, setWarn] = useState('');
  return (
    <div>
      <div className="fields">
        <div><label>Business name (if you have one)</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label>This is a…</label><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="side_hustle">Side hustle</option><option value="business">Full business</option></select></div>
      </div>
      <label>What do you want to build?</label><textarea rows={3} value={f.idea} onChange={(e) => setF({ ...f, idea: e.target.value })} placeholder="e.g. A braiding business on weekends, then a salon" />
      <label className="choice" style={{ marginTop: 10 }}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>I am choosing this myself. I understand it means investing some of my own money in my business with CVN, and I can stop anytime.</span></label>
      <p><button className="btn" disabled={busy} onClick={async () => {
        if (!agree) return setWarn('Tick the box to confirm this is your choice.');
        if (!f.idea.trim() && !f.name.trim()) return setWarn('Tell us the name or the idea.');
        setWarn('');
        await act((s) => s.from('bp_members').upsert({ user_id: userId, opt_in: true, business_name: f.name.trim() || null, kind: f.kind, idea: f.idea.trim() || null }), 'Business Packaging started. The CVN team was notified.');
      }}>Start Business Packaging</button></p>
      <Warn text={warn} /><Note msg={msg} />
    </div>
  );
}

export function BusinessDetails({ c, isSelf }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState({ name: c.business_name || '', kind: c.kind || 'side_hustle', idea: c.idea || '' });
  const [open, setOpen] = useState(false);
  if (!open) return <button className="btn ghost sm" onClick={() => setOpen(true)}>Edit business details</button>;
  return (
    <div className="card" style={{ marginTop: 8 }}>
      <div className="fields">
        <div><label>Business name</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label>Type</label><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="side_hustle">Side hustle</option><option value="business">Full business</option></select></div>
      </div>
      <label>The idea</label><textarea rows={2} value={f.idea} onChange={(e) => setF({ ...f, idea: e.target.value })} />
      <p className="row-actions">
        <button className="btn sm" disabled={busy} onClick={async () => { if (await act((s) => s.from('bp_members').update({ business_name: f.name.trim() || null, kind: f.kind, idea: f.idea.trim() || null }).eq('user_id', c.user_id), 'Saved.')) setOpen(false); }}>Save</button>
        {isSelf && <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm('Stop Business Packaging for now? Your checked-off steps are kept.')) act((s) => s.from('bp_members').update({ opt_in: false }).eq('user_id', c.user_id), 'Paused.'); }}>Stop for now</button>}
        <button className="btn ghost sm" onClick={() => setOpen(false)}>Cancel</button>
      </p>
      <Note msg={msg} />
    </div>
  );
}

export function BPCheck({ userId, step, done, manage }) {
  const { act, busy, msg } = useAct();
  return (
    <>
      <label className="choice" style={{ margin: 0, flex: 1 }}>
        <input type="checkbox" checked={done} disabled={!manage || busy}
          onChange={(e) => act((s) => s.rpc('bp_check', { p_user: userId, p_step: step.id, p_done: e.target.checked, p_note: null }), e.target.checked ? 'Checked off. The member was notified.' : 'Unchecked.')} />
        <span><b style={{ textDecoration: done ? 'line-through' : 'none' }}>{step.title}</b>{step.detail ? <span className="muted"> · {step.detail}</span> : null}</span>
      </label>
      <Note msg={msg} />
    </>
  );
}

export function BPStepsEditor({ steps }) {
  const { act, busy, msg } = useAct();
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const sorted = [...steps].sort((a, b) => a.position - b.position);
  async function swap(i, dir) {
    const a = sorted[i], b = sorted[i + dir];
    if (!b) return;
    await act(async (s) => {
      const r = await s.from('bp_steps').update({ position: b.position }).eq('id', a.id);
      if (r.error) return r;
      return s.from('bp_steps').update({ position: a.position }).eq('id', b.id);
    });
  }
  return (
    <details>
      <summary className="btn ghost sm">Edit the Business Packaging checklist</summary>
      <div style={{ marginTop: 10 }}>
        {sorted.map((s, i) => (
          <div key={s.id} className="file-row" style={{ alignItems: 'center', opacity: s.active ? 1 : .5 }}>
            <span style={{ flex: 1 }}><b>{i + 1}. {s.title}</b>{s.detail ? <span className="muted"> · {s.detail}</span> : null}{!s.active ? ' (hidden)' : ''}</span>
            <span className="vision-tools" style={{ opacity: 1, margin: 0 }}>
              <button aria-label="Move up" disabled={busy || i === 0} onClick={() => swap(i, -1)}>▲</button>
              <button aria-label="Move down" disabled={busy || i === sorted.length - 1} onClick={() => swap(i, 1)}>▼</button>
              <button disabled={busy} onClick={() => act((x) => x.from('bp_steps').update({ active: !s.active }).eq('id', s.id))}>{s.active ? 'Hide' : 'Show'}</button>
            </span>
          </div>
        ))}
        <div className="fields" style={{ marginTop: 10 }}>
          <div><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New step, e.g. Business bank account opened" aria-label="New step" /></div>
          <div><input value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Short detail (optional)" aria-label="Step detail" /></div>
        </div>
        <p><button className="btn sm" disabled={busy || !title.trim()} onClick={async () => {
          if (await act((s) => s.from('bp_steps').insert({ title: title.trim(), detail: detail.trim() || null, position: (sorted.at(-1)?.position || 0) + 1 }), 'Step added.')) { setTitle(''); setDetail(''); }
        }}>Add step</button></p>
        <Note msg={msg} />
      </div>
    </details>
  );
}
