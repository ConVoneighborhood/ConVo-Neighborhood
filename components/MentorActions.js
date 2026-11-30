'use client';
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

function useRpc() {
  const supabase = useMemo(() => createClient(), []);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  async function call(fn, args, ok) {
    setBusy(true); setMsg('');
    const { error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (error) setMsg(error.message); else { setMsg(ok); setTimeout(() => window.location.reload(), 600); }
  }
  return { call, msg, busy };
}

export function GradeAnswer({ answer, item }) {
  const { call, msg, busy } = useRpc();
  const [points, setPoints] = useState(item?.points ?? 0);
  const [comment, setComment] = useState('');
  if (!item) return null;
  const value = typeof answer.value === 'string' ? answer.value : JSON.stringify(answer.value);
  return (
    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 10, marginTop: 10 }}>
      <p style={{ margin: '0 0 4px' }}><b>{item.prompt}</b></p>
      <p className="pre" style={{ background: '#fffaf0', padding: 10, borderRadius: 10 }}>{value}</p>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="number" min={0} max={item.points} value={points} onChange={(e) => setPoints(Number(e.target.value))} style={{ width: 90 }} />
        <span className="muted">/ {item.points}</span>
        <input placeholder="Comment for the Resident (optional)" value={comment} onChange={(e) => setComment(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
        <button className="btn" disabled={busy} onClick={() => call('onb_grade_answer', { p_answer: answer.id, p_points: points, p_comment: comment || null }, 'Saved')}>Save grade</button>
      </div>
      {msg && <p className={msg === 'Saved' ? 'success' : 'error'}>{msg}</p>}
    </div>
  );
}

export function SignOff({ userId, stageId }) {
  const { call, msg, busy } = useRpc();
  return (
    <span>
      <button className="btn gold" disabled={busy} onClick={() => call('onb_sign_off_stage', { p_user: userId, p_stage: stageId, p_notes: null }, 'Signed off')}>Sign off stage</button>
      {msg && <span className={msg === 'Signed off' ? 'success' : 'error'}> {msg}</span>}
    </span>
  );
}

export function MentorNote({ attemptId }) {
  const { call, msg, busy } = useRpc();
  const [note, setNote] = useState('');
  return (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      <input placeholder="What you covered together" value={note} onChange={(e) => setNote(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
      <button className="btn" disabled={busy || !note} onClick={() => call('onb_mentor_note', { p_attempt: attemptId, p_note: note }, 'Unlocked')}>Unlock next attempt</button>
      {msg && <p className={msg === 'Unlocked' ? 'success' : 'error'}>{msg}</p>}
    </div>
  );
}
