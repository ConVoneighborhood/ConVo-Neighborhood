'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PROJECT_STATUS } from '@/lib/projects';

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

export function NewProject({ clients, leads }) {
  const { act, busy, msg } = useAct();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ client: '', title: '', service: '', description: '', lead: '', start: '', due: '' });
  const [warn, setWarn] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>+ New project</button>;
  return (
    <div className="card">
      <h3>New project</h3>
      <div className="fields">
        <div><label>Client *</label>
          <select value={f.client} onChange={set('client')}>
            <option value="">Choose a member…</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.professional_name} · {c.member_id}</option>)}
          </select></div>
        <div><label>Project lead</label>
          <select value={f.lead} onChange={set('lead')}>
            <option value="">Not assigned yet</option>
            {leads.map((c) => <option key={c.id} value={c.id}>{c.professional_name}</option>)}
          </select></div>
      </div>
      <label>Title *</label><input value={f.title} onChange={set('title')} placeholder="e.g. Brand website" />
      <label>Service</label><input value={f.service} onChange={set('service')} placeholder="e.g. Branding, Web build, Consulting" />
      <label>What we are delivering</label><textarea rows={3} value={f.description} onChange={set('description')} />
      <div className="fields">
        <div><label>Start</label><input type="date" value={f.start} onChange={set('start')} /></div>
        <div><label>Due</label><input type="date" value={f.due} onChange={set('due')} /></div>
      </div>
      <p className="row-actions">
        <button className="btn" disabled={busy} onClick={async () => {
          const missing = [!f.client && 'a client', !f.title.trim() && 'a title'].filter(Boolean);
          if (missing.length) { setWarn(`Please choose ${missing.join(' and ')}.`); return; }
          setWarn('');
          if (await act((s) => s.rpc('prj_create', { p_client: f.client, p_title: f.title, p_service: f.service, p_description: f.description, p_lead: f.lead || null, p_start: f.start || null, p_due: f.due || null }), 'Project opened. The client has been notified.')) {
            setF({ client: '', title: '', service: '', description: '', lead: '', start: '', due: '' }); setOpen(false);
          }
        }}>Open project</button>
        <button className="btn ghost" onClick={() => setOpen(false)}>Cancel</button>
      </p>
      {warn && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700, margin: '6px 0 0' }}>{warn}</p>}
      <Note msg={msg} />
    </div>
  );
}

export function PostUpdate({ project }) {
  const { act, busy, msg } = useAct();
  const [body, setBody] = useState('');
  const [status, setStatus] = useState(project.status);
  const [progress, setProgress] = useState(project.progress);
  return (
    <div className="card">
      <h3>Post an update</h3>
      <div className="fields">
        <div><label>Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {Object.entries(PROJECT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div><label>Progress: {progress}%</label>
          <input type="range" min="0" max="100" step="5" value={progress} onChange={(e) => setProgress(Number(e.target.value))} /></div>
      </div>
      <label>What changed?</label>
      <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="The client will see this and get a notification." />
      <p><button className="btn" disabled={busy} onClick={async () => {
        if (await act((s) => s.rpc('prj_post_update', { p_project: project.id, p_body: body, p_status: status, p_progress: progress }), 'Update posted.')) setBody('');
      }}>Post update</button></p>
      <Note msg={msg} />
    </div>
  );
}

export function AddFile({ projectId }) {
  const { act, busy, msg } = useAct();
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  return (
    <details style={{ marginTop: 10 }}>
      <summary className="btn ghost sm">+ Add a file link</summary>
      <div style={{ marginTop: 10 }}>
        <label>File name</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Logo final" />
        <label>Link (Google Drive, Dropbox, Figma…)</label><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" />
        <label>Note (optional)</label><input value={note} onChange={(e) => setNote(e.target.value)} />
        <p><button className="btn sm" disabled={busy || !name || !url.startsWith('https://')} onClick={async () => {
          if (await act((s) => s.from('project_files').insert({ project_id: projectId, name, url, note: note || null }), 'File added.')) { setName(''); setUrl(''); setNote(''); }
        }}>Add file</button></p>
        {url && !url.startsWith('https://') && <p className="muted">Links must start with https://</p>}
        <Note msg={msg} />
      </div>
    </details>
  );
}

export function RemoveFile({ id }) {
  const { act, busy } = useAct();
  return <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm('Remove this file link?')) act((s) => s.from('project_files').delete().eq('id', id)); }}>Remove</button>;
}

export function InvoiceEditor({ clientId, projectId }) {
  const { act, busy, msg } = useAct();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ description: '', amount: '', currency: 'USD', due: '', link: '' });
  const [warn, setWarn] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (!open) return <button className="btn ghost sm" onClick={() => setOpen(true)}>+ New invoice</button>;
  return (
    <div style={{ marginTop: 10 }}>
      <label>What it is for</label><input value={f.description} onChange={set('description')} placeholder="e.g. 50% deposit — brand website" />
      <div className="fields">
        <div><label>Amount</label><input type="number" min="0" step="0.01" value={f.amount} onChange={set('amount')} /></div>
        <div><label>Currency</label><select value={f.currency} onChange={set('currency')}>{['USD', 'GHS', 'GBP', 'EUR', 'CAD', 'NGN'].map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label>Due</label><input type="date" value={f.due} onChange={set('due')} /></div>
      </div>
      <label>Payment link (Stripe, PayPal, Square…)</label><input value={f.link} onChange={set('link')} placeholder="https:// (optional)" />
      <p className="row-actions">
        <button className="btn sm" disabled={busy} onClick={async () => {
          if (!f.description.trim() || f.amount === '') { setWarn('Add what the invoice is for and an amount.'); return; }
          setWarn('');
          if (await act((s) => s.rpc('prj_save_invoice', { p_id: null, p_client: clientId, p_project: projectId, p_description: f.description, p_amount: Number(f.amount), p_currency: f.currency, p_due: f.due || null, p_pay_link: f.link || null }), 'Draft saved. Press Send when it is ready.')) {
            setF({ description: '', amount: '', currency: 'USD', due: '', link: '' }); setOpen(false);
          }
        }}>Save draft</button>
        <button className="btn ghost sm" onClick={() => setOpen(false)}>Cancel</button>
      </p>
      {warn && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700, margin: '6px 0 0' }}>{warn}</p>}
      <Note msg={msg} />
    </div>
  );
}

export function InvoiceActions({ invoice }) {
  const { act, busy, msg } = useAct();
  const go = (status, ok) => act((s) => s.rpc('prj_invoice_status', { p_id: invoice.id, p_status: status }), ok);
  return (
    <span className="row-actions">
      {invoice.status === 'draft' && <button className="btn sm" disabled={busy} onClick={() => go('sent', 'Sent to the client.')}>Send</button>}
      {invoice.status === 'sent' && <button className="btn sm" disabled={busy} onClick={() => go('paid', 'Marked paid.')}>Mark paid</button>}
      {['draft', 'sent'].includes(invoice.status) && <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm(`Void ${invoice.number}?`)) go('void', 'Voided.'); }}>Void</button>}
      <Note msg={msg} />
    </span>
  );
}

export function MessageBox({ projectId }) {
  const { act, busy, msg } = useAct();
  const [body, setBody] = useState('');
  async function send() {
    if (!body.trim()) return;
    if (await act((s) => s.from('project_messages').insert({ project_id: projectId, body: body.trim() }))) setBody('');
  }
  return (
    <div style={{ marginTop: 10 }}>
      <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message…"
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }} />
      <p style={{ margin: '6px 0 0' }}><button className="btn" disabled={busy || !body.trim()} onClick={send}>Send</button></p>
      <Note msg={msg} />
    </div>
  );
}
