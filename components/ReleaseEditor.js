'use client';
// The desk changes dates, wording and who can see each release here.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export default function ReleaseEditor({ row }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const blank = { name: '', kind: 'Brand', blurb: '', status: 'planned', release_date: '', url: '', image_url: '', visible: false };
  const [f, setF] = useState(row ? { ...row, release_date: row.release_date || '', url: row.url || '', image_url: row.image_url || '' } : blank);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  async function save(e) {
    e.preventDefault();
    if (f.status === 'dated' && !f.release_date) return setMsg('Pick the opening date first.');
    setBusy(true); setMsg('');
    const data = { name: f.name.trim(), kind: f.kind.trim() || 'Brand', blurb: f.blurb.trim(), status: f.status, release_date: f.release_date || null,
      url: f.url.trim() || null, image_url: f.image_url.trim() || null, visible: f.visible, updated_at: new Date().toISOString() };
    const id = row?.id || f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    const { data: saved, error } = row
      ? await supabase.from('cvn_releases').update(data).eq('id', id).select('id')
      : await supabase.from('cvn_releases').insert({ ...data, id }).select('id');
    setBusy(false);
    if (error || !saved?.length) return setMsg(error?.code === '23505' ? 'That name is already on the list.' : 'That did not save. Check the links start with https:// and try again.');
    setMsg('Saved.');
    if (!row) setF(blank);
    router.refresh();
  }
  return (
    <details className="rel-edit">
      <summary><span className="btn ghost sm">{row ? 'Edit' : '+ Add a release'}</span></summary>
      <form onSubmit={save}>
        <label>Name<input required maxLength={120} value={f.name} onChange={set('name')} /></label>
        <label>Status<select value={f.status} onChange={set('status')}><option value="planned">Date coming soon</option><option value="dated">Opening on a date</option><option value="open">Open now</option></select></label>
        <label>Opening date<input type="date" value={f.release_date} onChange={set('release_date')} /></label>
        <label>Type<input maxLength={60} value={f.kind} onChange={set('kind')} /></label>
        <label>One line about it<textarea rows={3} maxLength={400} value={f.blurb} onChange={set('blurb')} /></label>
        <label>Website link<input value={f.url} onChange={set('url')} placeholder="https://" /></label>
        <label>Picture link<input value={f.image_url} onChange={set('image_url')} placeholder="https://" /></label>
        <label className="rel-check"><input type="checkbox" checked={f.visible} onChange={set('visible')} /> Members can see it</label>
        <button className="btn sm" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        {msg && <p className="muted" role="status">{msg}</p>}
      </form>
    </details>
  );
}
