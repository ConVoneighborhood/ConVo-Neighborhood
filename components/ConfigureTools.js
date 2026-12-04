'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { ROLE_OPTIONS } from '@/lib/configure';

function useAct() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function act(fn, ok) {
    setBusy(true); setMsg('');
    const res = await fn(supabase);
    setBusy(false);
    if (res?.error) { setMsg(res.error.message); return false; }
    setMsg(typeof ok === 'function' ? ok(res) : ok || ''); router.refresh(); return true;
  }
  return { act, busy, msg, supabase };
}
const Note = ({ msg }) => (msg ? <p className="muted" role="status" style={{ margin: '6px 0 0' }}>{msg}</p> : null);

export function Broadcast() {
  const { act, busy, msg } = useAct();
  const [roles, setRoles] = useState([]);
  const [f, setF] = useState({ title: '', body: '', link: '' });
  const toggle = (r) => setRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r]);
  return (
    <div>
      <label>Send to</label>
      <div className="row-actions">
        {ROLE_OPTIONS.map(([k, v]) => k === ''
          ? <button key="all" className={`btn sm ${roles.length ? 'ghost' : ''}`} aria-pressed={!roles.length} onClick={() => setRoles([])}>{v}</button>
          : <button key={k} className={`btn sm ${roles.includes(k) ? '' : 'ghost'}`} aria-pressed={roles.includes(k)} onClick={() => toggle(k)}>{v}</button>)}
      </div>
      <label>Title *</label><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Office hours this Friday" />
      <label>Message</label><textarea rows={3} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
      <label>Link (optional, e.g. /hq or https://…)</label><input value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} />
      <p><button className="btn" disabled={busy || !f.title.trim()} onClick={async () => {
        if (!window.confirm(`Send "${f.title}" to ${roles.length ? roles.join(', ') : 'everyone'}?`)) return;
        if (await act((s) => s.rpc('cfg_broadcast', { p_roles: roles.length ? roles : null, p_title: f.title, p_body: f.body, p_link: f.link }), (r) => `Sent to ${r.data} members.`)) setF({ title: '', body: '', link: '' });
      }}>Send announcement</button></p>
      <Note msg={msg} />
    </div>
  );
}

export function MasterToggle({ person, on }) {
  const { act, busy, msg } = useAct();
  return (
    <span>
      <button className={`btn sm ${on ? 'red' : ''}`} disabled={busy} onClick={() => {
        if (!window.confirm(on ? `Remove master access from ${person.professional_name}?` : `Give ${person.professional_name} full master access to everything?`)) return;
        act((s) => s.from('profiles').update({ is_master: !on }).eq('id', person.id), on ? 'Master access removed.' : 'Master access granted.');
      }}>{on ? 'Remove master' : 'Make master'}</button>
      <Note msg={msg} />
    </span>
  );
}

// ---- Generic data editor -------------------------------------------------------------
const NUM = ['integer', 'bigint', 'smallint', 'numeric', 'real', 'double precision'];
const isJson = (t) => t === 'json' || t === 'jsonb' || t === 'ARRAY';
function show(v, t) {
  if (v === null || v === undefined) return '';
  if (isJson(t) || typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
function parse(raw, col) {
  if (col.data_type === 'boolean') return !!raw;
  if (raw === '' || raw === null || raw === undefined) return null;
  if (NUM.includes(col.data_type)) { const n = Number(raw); if (Number.isNaN(n)) throw new Error(`${col.column_name} must be a number`); return n; }
  if (isJson(col.data_type)) { try { return JSON.parse(raw); } catch { throw new Error(`${col.column_name} must be valid JSON, e.g. ["a","b"] or {"k":1}`); } }
  return raw;
}
const short = (v) => { const s = show(v); return s.length > 60 ? s.slice(0, 57) + '…' : s; };

function Field({ col, value, onChange }) {
  const id = `f-${col.column_name}`;
  const lbl = <label htmlFor={id}>{col.column_name}{col.is_pk ? ' 🔑' : ''} <span className="muted" style={{ fontWeight: 400 }}>{col.data_type}{!col.is_nullable && !col.has_default ? ' · required' : ''}</span></label>;
  if (col.data_type === 'boolean') return <label className="choice" style={{ marginTop: 8 }}><input id={id} type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /><span>{col.column_name}</span></label>;
  const long = isJson(col.data_type) || /body|detail|note|description|summary|idea|offer|outcome|prompt|text|explanation|answer/.test(col.column_name) && col.data_type === 'text';
  return <>{lbl}{long ? <textarea id={id} rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} /> : <input id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />}</>;
}

export function DataEditor({ table, columns, rows, pk }) {
  const { act, busy, msg } = useAct();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState(null); // { key, values }
  const [adding, setAdding] = useState(null);
  const [err, setErr] = useState('');
  const keyOf = (r) => pk.map((k) => r[k]).join('|');
  const shownCols = columns.slice(0, 5);
  const list = rows.filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q.toLowerCase()));
  const match = (r) => Object.fromEntries(pk.map((k) => [k, r[k]]));

  function build(values, onlyChanged, original) {
    const out = {};
    for (const c of columns) {
      if (!(c.column_name in values)) continue;
      const v = parse(values[c.column_name], c);
      if (onlyChanged && JSON.stringify(v) === JSON.stringify(original[c.column_name] ?? null)) continue;
      if (!onlyChanged && v === null && c.has_default) continue;
      out[c.column_name] = v;
    }
    return out;
  }

  return (
    <div>
      <div className="row-actions" style={{ marginBottom: 10 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${rows.length} rows…`} style={{ flex: 1, minWidth: 200 }} aria-label="Search rows" />
        <button className="btn" onClick={() => { setAdding(Object.fromEntries(columns.filter((c) => !c.has_default).map((c) => [c.column_name, c.data_type === 'boolean' ? false : '']))); setEdit(null); }}>+ Add row</button>
      </div>
      {err && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700 }}>{err}</p>}
      <Note msg={msg} />

      {adding && (
        <div className="card" style={{ borderColor: '#f6c27a' }}>
          <h3>New row</h3>
          <p className="muted" style={{ marginTop: 0 }}>Leave a field empty to use its default.</p>
          {columns.map((c) => <Field key={c.column_name} col={c} value={adding[c.column_name] ?? (c.data_type === 'boolean' ? false : '')} onChange={(v) => setAdding({ ...adding, [c.column_name]: v })} />)}
          <p className="row-actions">
            <button className="btn" disabled={busy} onClick={async () => {
              setErr('');
              let row; try { row = build(adding, false); } catch (e) { return setErr(e.message); }
              if (await act((s) => s.from(table).insert(row), 'Row added.')) setAdding(null);
            }}>Save new row</button>
            <button className="btn ghost" onClick={() => setAdding(null)}>Cancel</button>
          </p>
        </div>
      )}

      <div className="data-list">
        {list.map((r) => {
          const k = keyOf(r);
          const open = edit?.key === k;
          return (
            <div key={k} className="card" style={{ marginBottom: 8, padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 220, fontSize: '.9rem' }}>
                  {shownCols.map((c) => <div key={c.column_name}><span className="muted">{c.column_name}:</span> {short(r[c.column_name])}</div>)}
                </div>
                <div className="row-actions" style={{ alignSelf: 'flex-start' }}>
                  <button className="btn sm" onClick={() => { setEdit(open ? null : { key: k, values: Object.fromEntries(columns.map((c) => [c.column_name, c.data_type === 'boolean' ? !!r[c.column_name] : show(r[c.column_name], c.data_type)])) }); setAdding(null); setErr(''); }}>{open ? 'Close' : 'Edit'}</button>
                  <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm('Delete this row permanently? This cannot be undone.')) act((s) => s.from(table).delete().match(match(r)), 'Deleted.'); }}>Delete</button>
                </div>
              </div>
              {open && (
                <div style={{ marginTop: 10 }}>
                  {columns.map((c) => <Field key={c.column_name} col={c} value={edit.values[c.column_name]} onChange={(v) => setEdit({ ...edit, values: { ...edit.values, [c.column_name]: v } })} />)}
                  <p className="row-actions">
                    <button className="btn" disabled={busy} onClick={async () => {
                      setErr('');
                      let patch; try { patch = build(edit.values, true, r); } catch (e) { return setErr(e.message); }
                      if (!Object.keys(patch).length) return setErr('Nothing changed.');
                      if (await act((s) => s.from(table).update(patch).match(match(r)), 'Saved.')) setEdit(null);
                    }}>Save changes</button>
                    <button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
                  </p>
                </div>
              )}
            </div>
          );
        })}
        {!list.length && <p className="muted">No rows{q ? ' match your search' : ' yet'}.</p>}
      </div>
    </div>
  );
}
