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

// ---- Settings form (firm profile, rules) ---------------------------------------------------
export function SettingsForm({ settingKey, value, fields, after }) {
  const { act, busy, msg } = useAct();
  const [v, setV] = useState(value || {});
  return (
    <div>
      {fields.map(([group, list]) => (
        <div key={group} style={{ marginBottom: 12 }}>
          {group && <h3 style={{ marginBottom: 4 }}>{group}</h3>}
          <div className="fields">
            {list.map(({ key, label, type = 'text', help, suffix }) => (
              <div key={key} style={type === 'textarea' ? { gridColumn: '1 / -1' } : undefined}>
                <label htmlFor={`s-${key}`}>{label}{suffix ? <span className="muted"> ({suffix})</span> : null}</label>
                {type === 'textarea'
                  ? <textarea id={`s-${key}`} rows={2} value={v[key] ?? ''} onChange={(e) => setV({ ...v, [key]: e.target.value })} />
                  : type === 'color'
                    ? <div className="row-actions" style={{ alignItems: 'center' }}><input id={`s-${key}`} type="color" value={v[key] || '#000000'} onChange={(e) => setV({ ...v, [key]: e.target.value })} style={{ width: 56, height: 40, padding: 2 }} /><code>{v[key]}</code></div>
                    : <input id={`s-${key}`} type={type} value={v[key] ?? ''} onChange={(e) => setV({ ...v, [key]: type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value })} />}
                {help && <div className="muted" style={{ fontSize: '.8rem' }}>{help}</div>}
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="row-actions">
        <button className="btn" disabled={busy} onClick={() => act((s) => s.from('cvn_settings').upsert({ key: settingKey, value: v, updated_at: new Date().toISOString() }), 'Saved. Changes are live.')}>Save</button>
        {after}
      </p>
      <Note msg={msg} />
    </div>
  );
}

export function ApplyOnboardingRules() {
  const { act, busy, msg } = useAct();
  return <span><button className="btn ghost" disabled={busy} onClick={() => { if (window.confirm('Apply the pass mark, retake wait and attempts-before-supervisor to every onboarding test?')) act((s) => s.rpc('cfg_apply_onboarding_rules'), (r) => `Applied to ${r.data} tests.`); }}>Apply onboarding rules to all tests</button><Note msg={msg} /></span>;
}

// ---- List editor (services, departments, integrations) ------------------------------------
function blankFrom(fields) { return Object.fromEntries(fields.map((f) => [f.key, f.type === 'checkbox' ? (f.default ?? false) : (f.default ?? '')])); }
function clean(row, fields) {
  const out = {};
  // _title/_summary are display-only.
  for (const f of fields) {
    let v = row[f.key];
    if (f.type === 'checkbox') v = !!v;
    else if (f.type === 'number') v = v === '' || v === null || v === undefined ? null : Number(v);
    else v = typeof v === 'string' ? (v.trim() || null) : v ?? null;
    if (f.https && v && !/^https:\/\//i.test(v)) throw new Error(`${f.label} must start with https://`);
    if (f.required && (v === null || v === '')) throw new Error(`${f.label} is required`);
    out[f.key] = v;
  }
  return out;
}
function EditFields({ fields, row, setRow }) {
  return (
    <div className="fields">
      {fields.map((f) => (
        <div key={f.key} style={f.type === 'textarea' ? { gridColumn: '1 / -1' } : undefined}>
          {f.type === 'checkbox'
            ? <label className="choice" style={{ marginTop: 22 }}><input type="checkbox" checked={!!row[f.key]} onChange={(e) => setRow({ ...row, [f.key]: e.target.checked })} /><span>{f.label}</span></label>
            : <>
              <label>{f.label}{f.required ? ' *' : ''}</label>
              {f.type === 'textarea' ? <textarea rows={2} value={row[f.key] ?? ''} onChange={(e) => setRow({ ...row, [f.key]: e.target.value })} />
                : f.type === 'select' ? <select value={row[f.key] ?? ''} onChange={(e) => setRow({ ...row, [f.key]: e.target.value })}>{f.options.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>
                  : <input type={f.type === 'number' ? 'number' : 'text'} step="any" value={row[f.key] ?? ''} placeholder={f.placeholder} onChange={(e) => setRow({ ...row, [f.key]: e.target.value })} />}
            </>}
        </div>
      ))}
    </div>
  );
}

export function ListEditor({ table, rows, fields, addLabel = '+ Add' }) {
  const title = (r) => r._title;
  const summary = (r) => r._summary;
  const { act, busy, msg } = useAct();
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(null);
  const [err, setErr] = useState('');
  const sorted = [...rows].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const hasPos = rows.length ? 'position' in rows[0] : true;
  async function move(i, dir) {
    const a = sorted[i], b = sorted[i + dir];
    if (!b) return;
    await act(async (s) => {
      const pa = a.position ?? i, pb = b.position ?? i + dir;
      const r = await s.from(table).update({ position: pb === pa ? pa + dir : pb }).eq('id', a.id);
      if (r.error) return r;
      return s.from(table).update({ position: pa }).eq('id', b.id);
    });
  }
  return (
    <div>
      <p><button className="btn" onClick={() => { setAdding(blankFrom(fields)); setEdit(null); setErr(''); }}>{addLabel}</button></p>
      {err && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 700 }}>{err}</p>}
      <Note msg={msg} />
      {adding && (
        <div className="card" style={{ borderColor: '#f6c27a' }}>
          <EditFields fields={fields} row={adding} setRow={setAdding} />
          <p className="row-actions">
            <button className="btn" disabled={busy} onClick={async () => {
              setErr(''); let row; try { row = clean(adding, fields); } catch (e) { return setErr(e.message); }
              if (hasPos) row.position = (sorted.at(-1)?.position ?? 0) + 1;
              if (await act((s) => s.from(table).insert(row), 'Added.')) setAdding(null);
            }}>Save</button>
            <button className="btn ghost" onClick={() => setAdding(null)}>Cancel</button>
          </p>
        </div>
      )}
      {sorted.map((r, i) => {
        const open = edit?.id === r.id;
        return (
          <div key={r.id} className="card" style={{ marginBottom: 8, padding: 12, opacity: r.active === false ? .55 : 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: 220 }}><b>{title(r)}</b>{r.active === false ? <span className="pill lock" style={{ marginLeft: 6 }}>Hidden</span> : null}<div className="muted" style={{ fontSize: '.9rem' }}>{summary(r)}</div></div>
              <div className="row-actions" style={{ alignSelf: 'flex-start' }}>
                {hasPos && <span className="vision-tools" style={{ opacity: 1, margin: 0 }}><button aria-label="Move up" disabled={busy || i === 0} onClick={() => move(i, -1)}>▲</button><button aria-label="Move down" disabled={busy || i === sorted.length - 1} onClick={() => move(i, 1)}>▼</button></span>}
                <button className="btn sm" onClick={() => { setEdit(open ? null : { ...r }); setAdding(null); setErr(''); }}>{open ? 'Close' : 'Edit'}</button>
                <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm(`Delete "${title(r)}" permanently?`)) act((s) => s.from(table).delete().eq('id', r.id), 'Deleted.'); }}>Delete</button>
              </div>
            </div>
            {open && (
              <div style={{ marginTop: 10 }}>
                <EditFields fields={fields} row={edit} setRow={setEdit} />
                <p className="row-actions">
                  <button className="btn" disabled={busy} onClick={async () => {
                    setErr(''); let row; try { row = clean(edit, fields); } catch (e) { return setErr(e.message); }
                    if ('updated_at' in r) row.updated_at = new Date().toISOString();
                    if (await act((s) => s.from(table).update(row).eq('id', r.id), 'Saved.')) setEdit(null);
                  }}>Save changes</button>
                  <button className="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
                </p>
              </div>
            )}
          </div>
        );
      })}
      {!rows.length && <p className="muted">Nothing here yet.</p>}
    </div>
  );
}

// ---- Service requests inbox -------------------------------------------------------------------
export function RequestActions({ r, leads }) {
  const { act, busy, msg } = useAct();
  const [note, setNote] = useState(r.staff_note || '');
  const [lead, setLead] = useState('');
  const go = (status, open) => act((s) => s.rpc('svc_update_request', { p_id: r.id, p_status: status, p_note: note, p_open_project: !!open, p_lead: lead || null }),
    open ? 'Project opened. The member was notified.' : 'Saved.');
  if (['project_opened', 'withdrawn'].includes(r.status)) return r.project_id ? <a className="btn ghost sm" href={`/projects/${r.project_id}`}>Open project</a> : null;
  return (
    <div style={{ minWidth: 240 }}>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the member (optional)" aria-label="Note" />
      <select value={lead} onChange={(e) => setLead(e.target.value)} aria-label="Project lead" style={{ marginTop: 6 }}><option value="">Project lead: assign later</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.professional_name}</option>)}</select>
      <p className="row-actions" style={{ marginTop: 6 }}>
        <button className="btn sm" disabled={busy} onClick={() => go('project_opened', true)}>Open a project</button>
        {r.status === 'new' && <button className="btn ghost sm" disabled={busy} onClick={() => go('in_talks')}>Reach out</button>}
        <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm('Decline this request?')) go('declined'); }}>Decline</button>
      </p>
      <Note msg={msg} />
    </div>
  );
}

// ---- Member side: request a service ----------------------------------------------------------
export function RequestService({ service }) {
  const { act, busy, msg } = useAct();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  if (!open) return <><button className="btn sm" onClick={() => setOpen(true)}>Request this</button><Note msg={msg} /></>;
  return (
    <div style={{ marginTop: 8 }}>
      <label>Tell us what you need (optional)</label>
      <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      <p className="row-actions">
        <button className="btn sm" disabled={busy} onClick={async () => { if (await act((s) => s.from('service_requests').insert({ service_id: service.id, service_name: service.name, note: note.trim() || null }), 'Request sent. The CVN team will reach out.')) { setOpen(false); setNote(''); } }}>Send request</button>
        <button className="btn ghost sm" onClick={() => setOpen(false)}>Cancel</button>
      </p>
    </div>
  );
}

export function WithdrawRequest({ id }) {
  const { act, busy } = useAct();
  return <button className="btn ghost sm" disabled={busy} onClick={() => { if (window.confirm('Withdraw this request?')) act((s) => s.from('service_requests').update({ status: 'withdrawn' }).eq('id', id)); }}>Withdraw</button>;
}

// Admin Executive: invite, see who holds it, take it back (Owner only). No limit on how many.
export function ChairPanel({ people, owner, meId }) {
  const { act, busy, msg } = useAct();
  const [pick, setPick] = useState('');
  const holders = people.filter((p) => p.chair), asked = people.filter((p) => !p.chair && p.chair_invited_at);
  const open = people.filter((p) => !p.chair && !p.chair_invited_at && !['owner', 'neighbor', 'job_seeker'].includes(p.account_type) && p.id !== meId);
  const day = (d) => new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  const invite = async () => {
    const p = people.find((x) => x.id === pick);
    if (p && window.confirm(`Invite ${p.professional_name} to be an Admin Executive? Once they accept, they can see and change everything you can.`)
      && await act((s) => s.rpc('cvn_chair_invite', { p_user: pick }), `Invitation sent to ${p.professional_name}.`)) setPick('');
  };
  const remove = (p, ask, ok) => window.confirm(ask) && act((s) => s.rpc('cvn_chair_remove', { p_user: p.id }), ok);
  return (
    <div>
      {!holders.length && !asked.length && <p>No Admin Executives yet.</p>}
      {holders.map((p) => <div key={p.id} className="file-row"><span>⭐ <b>{p.professional_name}</b> <span className="muted">· Admin Executive since {day(p.chair_since)}</span></span>
        {owner && <button className="btn ghost sm" disabled={busy} onClick={() => remove(p, `Take Admin Executive back from ${p.professional_name}? They keep their own portal and lose full access.`, 'Done. Their own portal is unchanged.')}>Take it back</button>}</div>)}
      {asked.map((p) => <div key={p.id} className="file-row"><span>✉️ <b>{p.professional_name}</b> <span className="muted">· invited {day(p.chair_invited_at)}, waiting for an answer</span></span>
        {owner && <button className="btn ghost sm" disabled={busy} onClick={() => remove(p, `Cancel the invitation to ${p.professional_name}?`, 'Invitation cancelled.')}>Cancel</button>}</div>)}
      <div className="row-actions" style={{ marginTop: 12 }}>
        <select aria-label="Who to invite" value={pick} onChange={(e) => setPick(e.target.value)} style={{ flex: '1 1 220px' }}><option value="">Choose a Resident, partner or team member…</option>{open.map((p) => <option key={p.id} value={p.id}>{p.professional_name}</option>)}</select>
        <button className="btn" disabled={busy || !pick} onClick={invite}>Invite as Admin Executive</button>
      </div>
      {!open.length && <p className="muted">Everyone who can be invited already has been. New people show here once they are approved.</p>}
      <Note msg={msg} />
    </div>
  );
}
export function ChairInvite() {
  const { act, busy, msg } = useAct();
  return (
    <div className="card" style={{ borderTop: '6px solid #7a4fc2' }}>
      <h2>You are invited to be an Admin Executive</h2>
      <p>You would help run the firm beside the Owner, with full access. Your own portal stays the same.</p>
      <div className="row-actions"><button className="btn" disabled={busy} onClick={() => act((s) => s.rpc('cvn_chair_answer', { p_yes: true }), 'Welcome, Admin Executive.')}>Accept</button>
        <button className="btn ghost" disabled={busy} onClick={() => window.confirm('Say no to this invitation?') && act((s) => s.rpc('cvn_chair_answer', { p_yes: false }), 'Thank you for answering.')}>No, thank you</button></div>
      <Note msg={msg} />
    </div>
  );
}
