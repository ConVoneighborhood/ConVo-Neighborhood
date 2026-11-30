'use client';
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { ACCOUNT_TYPES, STAFF } from '@/lib/roles';

export default function PeopleTable({ people, me }) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState(people);
  const [msg, setMsg] = useState('');
  const mentors = rows.filter((p) => STAFF.includes(p.account_type));
  async function update(id, patch) {
    setMsg('');
    const { error } = await supabase.from('profiles').update(patch).eq('id', id);
    if (error) return setMsg(error.message);
    setRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setMsg('Saved');
  }
  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      {msg && <p className={msg === 'Saved' ? 'success' : 'error'}>{msg}</p>}
      <table>
        <thead><tr><th>Name</th><th>Email</th><th>Account type</th><th>Supervisor / mentor</th></tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>{p.professional_name}{p.id === me.id ? ' (you)' : ''}</td>
              <td className="muted">{p.email}</td>
              <td>
                <select value={p.account_type} disabled={p.id === me.id} onChange={(e) => update(p.id, { account_type: e.target.value })}>
                  {Object.entries(ACCOUNT_TYPES).filter(([k]) => k !== 'owner' || me.account_type === 'owner').map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
              </td>
              <td>
                <select value={p.supervisor_id || ''} onChange={(e) => update(p.id, { supervisor_id: e.target.value || null })}>
                  <option value="">None</option>
                  {mentors.filter((m) => m.id !== p.id).map((m) => <option key={m.id} value={m.id}>{m.professional_name}</option>)}
                </select>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
