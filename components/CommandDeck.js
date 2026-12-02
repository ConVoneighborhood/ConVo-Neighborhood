'use client';
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ACCOUNT_TYPES, STAFF, STATUS_TEXT, label, theme } from '@/lib/roles';

const STAFFISH = ['owner', 'part_owner', 'admin', 'admin_assistant', 'c_suite', 'board', 'mentor', 'supervisor'];
const fmt = (d) => (d ? new Date(d).toLocaleDateString() : '');

export default function CommandDeck({ people, me, alerts }) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState(people);
  const [tab, setTab] = useState(people.some((p) => p.status === 'pending') ? 'approvals' : 'registry');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const isOwner = me.account_type === 'owner';
  const canRoles = ['owner', 'admin'].includes(me.account_type);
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
        <div className="card" style={{ overflowX: 'auto' }}>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
            <input placeholder="Search name, email or member ID" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 2, minWidth: 200 }} />
            <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ flex: 1, minWidth: 160 }}>
              <option value="all">Everyone</option>
              {Object.entries(ACCOUNT_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              {Object.entries(STATUS_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <table>
            <thead><tr><th>Member</th><th>Login type</th><th>Status</th><th>Paying</th><th>Department / category</th><th>Mentor</th><th>Actions</th></tr></thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.professional_name}</b>{p.id === me.id ? ' (you)' : ''}<br /><span className="muted">{p.member_id} · {p.email}<br />{[p.region, p.country].filter(Boolean).join(', ')} · {fmt(p.created_at)}</span></td>
                  <td>
                    {canRoles && p.id !== me.id ? (
                      <select value={p.account_type} onChange={(e) => update(p.id, { account_type: e.target.value })}>
                        {Object.entries(ACCOUNT_TYPES).filter(([k]) => k !== 'owner' || isOwner).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                      </select>
                    ) : label(p.account_type)}
                  </td>
                  <td>{STATUS_TEXT[p.status]}{p.approved_by && <><br /><span className="muted">by {names[p.approved_by] || 'staff'} {fmt(p.approved_at)}</span></>}</td>
                  <td><input type="checkbox" checked={!!p.paying} disabled={p.id === me.id} title={p.account_type === 'job_seeker' ? 'Marking paying moves them to a Neighbor account' : ''}
                    onChange={(e) => rpc('cvn_set_paying', { p_user: p.id, p_paying: e.target.checked }, e.target.checked && p.account_type === 'job_seeker' ? `${p.professional_name} is paying and moved to a Neighbor account.` : 'Saved')} /></td>
                  <td><RegistryFields p={p} onSave={(d, r, n) => rpc('cvn_update_member', { p_user: p.id, p_department: d, p_role_category: r, p_notes: n }, 'Saved')} /></td>
                  <td>
                    {canRoles ? (
                      <select value={p.supervisor_id || ''} onChange={(e) => update(p.id, { supervisor_id: e.target.value || null })}>
                        <option value="">None</option>
                        {mentors.filter((m) => m.id !== p.id).map((m) => <option key={m.id} value={m.id}>{m.professional_name}</option>)}
                      </select>
                    ) : names[p.supervisor_id] || '—'}
                  </td>
                  <td className="row-actions">
                    {canDecide(p) && p.status !== 'approved' && <button className="btn sm" onClick={() => rpc('cvn_set_status', { p_user: p.id, p_status: 'approved', p_note: null }, `${p.professional_name} approved.`)}>Approve</button>}
                    {['owner', 'part_owner'].includes(me.account_type) && canDecide(p) && p.status === 'approved' && <button className="btn red sm" onClick={() => rpc('cvn_set_status', { p_user: p.id, p_status: 'suspended', p_note: null }, `${p.professional_name} suspended.`)}>Suspend</button>}
                    {['owner', 'part_owner'].includes(me.account_type) && canDecide(p) && p.status === 'suspended' && <button className="btn sm" onClick={() => rpc('cvn_set_status', { p_user: p.id, p_status: 'approved', p_note: 'Restored' }, `${p.professional_name} restored.`)}>Restore</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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

function RegistryFields({ p, onSave }) {
  const [d, setD] = useState(p.department || '');
  const [r, setR] = useState(p.role_category || '');
  const [n, setN] = useState(p.notes || '');
  const dirty = d !== (p.department || '') || r !== (p.role_category || '') || n !== (p.notes || '');
  return (
    <div style={{ minWidth: 200 }}>
      <input placeholder="Department" value={d} onChange={(e) => setD(e.target.value)} style={{ marginBottom: 4 }} />
      <input placeholder="Role or category" value={r} onChange={(e) => setR(e.target.value)} style={{ marginBottom: 4 }} />
      <input placeholder="Notes" value={n} onChange={(e) => setN(e.target.value)} />
      {dirty && <button className="btn sm" style={{ marginTop: 4 }} onClick={() => onSave(d, r, n)}>Save</button>}
    </div>
  );
}
