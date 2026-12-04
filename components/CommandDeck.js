'use client';
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ACCOUNT_TYPES, STAFF, STATUS_TEXT, label, theme } from '@/lib/roles';

const STAFFISH = ['owner', 'part_owner', 'admin', 'admin_assistant', 'c_suite', 'board', 'mentor', 'supervisor'];
const fmt = (d) => (d ? new Date(d).toLocaleDateString() : '');

export default function CommandDeck({ people, me, alerts, departments = [] }) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState(people);
  const [tab, setTab] = useState(people.some((p) => p.status === 'pending') ? 'approvals' : 'registry');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const isOwner = me.account_type === 'owner' || !!me.is_master;
  const canRoles = ['owner', 'admin'].includes(me.account_type) || !!me.is_master;
  const t = theme(me.account_type);
  const names = Object.fromEntries(rows.map((p) => [p.id, p.professional_name]));
  const mentors = rows.filter((p) => STAFF.includes(p.account_type) && p.status === 'approved');

  const canDecide = (p) => p.id !== me.id && p.account_type !== 'owner' && (isOwner || !STAFFISH.includes(p.account_type));

  async function rpc(fn, args, done) {
    setMsg('');
    const { data, error } = await supabase.rpc(fn, args);
    if (error) return setMsg(error.message);
    setRows(rows.map((r) => (r.id === data.id ? { ...r, ...data } : r)));
    setMsg(done);
  }
  async function update(id, patch) {
    setMsg('');
    const { error } = await supabase.from('profiles').update(patch).eq('id', id);
    if (error) return setMsg(error.message);
    setRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setMsg('Saved');
  }

  const pending = rows.filter((p) => p.status === 'pending' || p.status === 'held');
  const shown = rows.filter((p) => (filter === 'all' || p.account_type === filter || p.status === filter)
    && (!q || `${p.professional_name} ${p.email} ${p.member_id}`.toLowerCase().includes(q.toLowerCase())));
  const count = (fn) => rows.filter(fn).length;

  return (
    <>
      <section className="hero" style={{ background: `linear-gradient(135deg, ${t.color}, #2a1a0c)` }}>
        <p className="pill">{t.look}</p>
        <h1>{me.account_type === 'admin_assistant' ? 'Control Desk' : 'Command Deck'}</h1>
        <p style={{ margin: 0 }}>{rows.length} members · {count((p) => p.status === 'pending')} waiting for approval · {count((p) => p.paying)} paying</p>
      </section>

      {alerts.length > 0 && (
        <div className="card unread">
          <h3>New since you last checked</h3>
          {alerts.map((a) => <p key={a.id} style={{ margin: '4px 0' }}><b>{a.title}</b> <span className="muted">{a.body}</span></p>)}
          <a href="/notifications">All notifications</a>
        </div>
      )}

      <nav className="tabs">
        <a href="#" className={tab === 'approvals' ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab('approvals'); }}>Approvals queue ({pending.length})</a>
        <a href="#" className={tab === 'registry' ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab('registry'); }}>Member registry ({rows.length})</a>
        <a href="#" className={tab === 'ecosystem' ? 'on' : ''} onClick={(e) => { e.preventDefault(); setTab('ecosystem'); }}>Ecosystem snapshot</a>
      </nav>
      {msg && <p className={msg === 'Saved' || msg.endsWith('.') ? 'success' : 'error'}>{msg}</p>}

      {tab === 'approvals' && (
        <>
          {!pending.length && <div className="card"><p>No one is waiting. 🎉</p></div>}
          {pending.map((p) => (
            <div key={p.id} className="card">
              <p style={{ marginTop: 0 }}><b>{p.professional_name}</b> · {label(p.account_type)} · {p.member_id} <span className="pill wait">{STATUS_TEXT[p.status]}</span></p>
              <p className="muted">{p.email} · {[p.region, p.country].filter(Boolean).join(', ') || 'Location not given'} · registered {fmt(p.created_at)}</p>
              {canDecide(p) ? (
                <div className="row-actions">
                  <button className="btn sm" onClick={() => rpc('cvn_set_status', { p_user: p.id, p_status: 'approved', p_note: null }, `${p.professional_name} approved.`)}>Approve</button>
                  {p.status !== 'held' && <button className="btn gold sm" onClick={() => rpc('cvn_set_status', { p_user: p.id, p_status: 'held', p_note: null }, `${p.professional_name} put on hold.`)}>Hold</button>}
                  <button className="btn red sm" onClick={() => rpc('cvn_set_status', { p_user: p.id, p_status: 'rejected', p_note: null }, `${p.professional_name} not approved.`)}>Reject</button>
                </div>
              ) : <p className="muted">Only the Owner approves {label(p.account_type)} accounts.</p>}
            </div>
          ))}
        </>
      )}

      {tab === 'registry' && (
        <>
          <div className="card" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input placeholder="Search name, email or member ID" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 2, minWidth: 200 }} />
            <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ flex: 1, minWidth: 160 }}>
              <option value="all">Everyone</option>
              {Object.entries(ACCOUNT_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              {Object.entries(STATUS_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {!shown.length && <div className="card"><p>No members match.</p></div>}
          <div className="members">
            {shown.map((p) => (
              <div key={p.id} className="card member" style={{ borderTop: `6px solid ${theme(p.account_type).color}` }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <div>
                    <b style={{ fontSize: '1.1rem' }}>{p.professional_name}</b>{p.id === me.id ? ' (you)' : ''}
                    <div className="muted">{p.member_id} · {p.email}</div>
                    <div className="muted">{[p.region, p.country].filter(Boolean).join(', ') || 'Location not given'} · joined {fmt(p.created_at)}</div>
                  </div>
                  <span className={`pill ${p.status === 'approved' ? 'ok' : p.status === 'pending' || p.status === 'held' ? 'wait' : 'bad'}`} style={{ alignSelf: 'flex-start' }}>
                    {STATUS_TEXT[p.status]}
                  </span>
                </div>
                {p.approved_by && <p className="muted" style={{ margin: '6px 0 0' }}>Approved by {names[p.approved_by] || 'staff'} on {fmt(p.approved_at)}</p>}

                <div className="fields">
                  <div>
                    <label>Login type</label>
                    {canRoles && p.id !== me.id ? (
                      <select value={p.account_type} onChange={(e) => update(p.id, { account_type: e.target.value })}>
                        {Object.entries(ACCOUNT_TYPES).filter(([k]) => k !== 'owner' || me.account_type === 'owner').map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                      </select>
                    ) : <div className="pill">{label(p.account_type)}</div>}
                  </div>
                  <div>
                    <label>Mentor / supervisor</label>
                    {canRoles ? (
                      <select value={p.supervisor_id || ''} onChange={(e) => update(p.id, { supervisor_id: e.target.value || null })}>
                        <option value="">None</option>
                        {mentors.filter((m) => m.id !== p.id).map((m) => <option key={m.id} value={m.id}>{m.professional_name}</option>)}
                      </select>
                    ) : <div>{names[p.supervisor_id] || 'None'}</div>}
                  </div>
                </div>
                <label className="choice" style={{ marginTop: 10 }}>
                  <input type="checkbox" checked={!!p.paying} disabled={p.id === me.id}
                    onChange={(e) => rpc('cvn_set_paying', { p_user: p.id, p_paying: e.target.checked }, e.target.checked && p.account_type === 'job_seeker' ? `${p.professional_name} is paying and moved to a Neighbor account.` : 'Saved')} />
                  <span><b>Paying</b>{p.account_type === 'job_seeker' && <span className="muted"> · moves them to a Neighbor account</span>}</span>
                </label>
                <RegistryFields p={p} departments={departments} onSave={(d, r, n) => rpc('cvn_update_member', { p_user: p.id, p_department: d, p_role_category: r, p_notes: n }, 'Saved')} />
                <div className="row-actions" style={{ marginTop: 10 }}>
                  {canDecide(p) && p.status !== 'approved' && <button className="btn sm" onClick={() => rpc('cvn_set_status', { p_user: p.id, p_status: 'approved', p_note: null }, `${p.professional_name} approved.`)}>Approve</button>}
                  {(['owner', 'part_owner'].includes(me.account_type) || me.is_master) && canDecide(p) && p.status === 'approved' && <button className="btn red sm" onClick={() => { if (window.confirm(`Suspend ${p.professional_name}? They will lose access until restored.`)) rpc('cvn_set_status', { p_user: p.id, p_status: 'suspended', p_note: null }, `${p.professional_name} suspended.`); }}>Suspend</button>}
                  {(['owner', 'part_owner'].includes(me.account_type) || me.is_master) && canDecide(p) && p.status === 'suspended' && <button className="btn sm" onClick={() => rpc('cvn_set_status', { p_user: p.id, p_status: 'approved', p_note: 'Restored' }, `${p.professional_name} restored.`)}>Restore</button>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'ecosystem' && (
        <div className="grid">
          {Object.entries(ACCOUNT_TYPES).map(([k, v]) => (
            <div key={k} className="card" style={{ borderTop: `6px solid ${v.color}` }}>
              <p className="stat" style={{ margin: 0 }}>{count((p) => p.account_type === k)}</p>
              <p style={{ margin: 0 }}><b>{v.label}</b></p>
              <p className="muted" style={{ margin: 0 }}>{v.look}</p>
            </div>
          ))}
          <div className="card"><p className="stat" style={{ margin: 0 }}>{count((p) => p.status === 'pending')}</p><p><b>Pending approvals</b></p></div>
          <div className="card"><p className="stat" style={{ margin: 0 }}>{count((p) => p.paying)}</p><p><b>Paying members</b></p></div>
        </div>
      )}
    </>
  );
}

function RegistryFields({ p, onSave, departments = [] }) {
  const [d, setD] = useState(p.department || '');
  const [r, setR] = useState(p.role_category || '');
  const [n, setN] = useState(p.notes || '');
  const dirty = d !== (p.department || '') || r !== (p.role_category || '') || n !== (p.notes || '');
  return (
    <div>
      <div className="fields">
        <div><label>Department</label><input list={`deps-${p.id}`} value={d} onChange={(e) => setD(e.target.value)} placeholder="e.g. Job Consulting" /><datalist id={`deps-${p.id}`}>{departments.map((x) => <option key={x} value={x} />)}</datalist></div>
        <div><label>Role or category</label><input value={r} onChange={(e) => setR(e.target.value)} placeholder="e.g. SE contractor (Full-Stack)" /></div>
      </div>
      <label>Notes</label>
      <input value={n} onChange={(e) => setN(e.target.value)} />
      {dirty && <button className="btn sm" style={{ marginTop: 6 }} onClick={() => onSave(d, r, n)}>Save details</button>}
    </div>
  );
}
