'use client';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Linkify from './Linkify';

const ANSWERABLE = ['multiple_choice', 'checkboxes', 'short_text', 'paragraph', 'scale', 'date'];
const keepOrder = (opts) => !Array.isArray(opts) || opts.length <= 2 || opts.every((o) => /^[A-D][.\s]/.test(o));

function shuffled(n) {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export default function TestPlayer({ test, items, latest, review }) {
  const supabase = useMemo(() => createClient(), []);
  const draftKey = `cvn-draft-${test.id}`;
  const [answers, setAnswers] = useState({});
  const [orders, setOrders] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retaking, setRetaking] = useState(false);

  useEffect(() => {
    const o = {};
    items.forEach((it) => {
      if (['multiple_choice', 'checkboxes'].includes(it.kind) && Array.isArray(it.options)) o[it.id] = !test.graded || keepOrder(it.options) ? [...it.options.keys()] : shuffled(it.options.length);
    });
    setOrders(o);
    try { const d = JSON.parse(localStorage.getItem(draftKey) || '{}'); setAnswers(d); } catch {}
  }, [items, draftKey, test.graded]);

  function setAnswer(id, v) {
    const next = { ...answers, [id]: v };
    setAnswers(next);
    try { localStorage.setItem(draftKey, JSON.stringify(next)); } catch {}
  }

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    for (const it of items) {
      const v = answers[it.id];
      if (it.required && ANSWERABLE.includes(it.kind) && (v === undefined || v === '' || (Array.isArray(v) && !v.length))) {
        setBusy(false); setError(`Please answer: ${it.prompt.slice(0, 90)}`);
        document.getElementById(`q-${it.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    const { data: attemptId, error: e1 } = await supabase.rpc('onb_start_attempt', { p_test: test.id });
    if (e1) { setBusy(false); return setError(e1.message); }
    const payload = {};
    items.forEach((it) => { if (ANSWERABLE.includes(it.kind) && answers[it.id] !== undefined) payload[it.id] = it.kind === 'scale' ? Number(answers[it.id]) : answers[it.id]; });
    const { error: e2 } = await supabase.rpc('onb_submit_attempt', { p_attempt: attemptId, p_answers: payload });
    setBusy(false);
    if (e2) return setError(e2.message);
    try { localStorage.removeItem(draftKey); } catch {}
    window.location.reload();
  }

  const header = (
    <div className="card">
      <p className="pill">{test.kind === 'test' ? `Pass mark ${test.pass_percent ?? 80}%` : test.kind === 'reflection' ? 'Self-reflection' : test.kind === 'profile' ? 'Profile' : 'Review'}{test.duration_minutes ? ` · ${test.duration_minutes} min` : ''}</p>
      <h1>{test.title}</h1>
      {test.description && <p className="pre"><Linkify text={test.description} /></p>}
      <p><a href="/onboarding">← Back to your path</a></p>
    </div>
  );

  // ----- Results view -----
  if (latest && latest.status !== 'in_progress' && !retaking) {
    const byItem = Object.fromEntries((review || []).map((r) => [r.item_id, r]));
    return (
      <>
        {header}
        <div className="card">
          {latest.status === 'submitted' && <h2>Submitted. Waiting for your supervisor to grade your written answers.</h2>}
          {latest.status === 'graded' && (latest.passed ? <h2 className="success">Passed{latest.percent != null ? ` with ${Math.round(latest.percent)}%` : ''}. Nice work!</h2> : <h2 className="error">Not passed yet ({Math.round(latest.percent || 0)}%).</h2>)}
          <p className="muted">Attempt {latest.attempt_no}. Auto-graded points: {latest.auto_points}. Supervisor points: {latest.manual_points}. Total possible: {latest.max_points}.</p>
          {latest.status === 'graded' && !latest.passed && <button className="btn" onClick={() => setRetaking(true)}>Try again</button>}
        </div>
        {items.filter((it) => byItem[it.id] && it.points > 0).map((it) => {
          const r = byItem[it.id];
          return (
            <div key={it.id} className="card">
              <p><b>{it.prompt}</b></p>
              {r.is_correct === true && <span className="pill ok">Correct</span>}
              {r.is_correct === false && <><span className="pill bad">Not correct</span>{it.feedback && <p className="muted">{it.feedback}</p>}</>}
              {r.is_correct === null && (r.points_awarded == null ? <span className="pill wait">Waiting for supervisor</span> : <span className="pill">{r.points_awarded}/{it.points} points</span>)}
              {r.grader_comment && <p><i>Supervisor:</i> {r.grader_comment}</p>}
            </div>
          );
        })}
      </>
    );
  }

  // ----- Answer form -----
  return (
    <form onSubmit={submit}>
      {header}
      {items.map((it) => {
        const v = answers[it.id];
        if (it.kind === 'section') return <div key={it.id} style={{ margin: '28px 0 12px' }}><h2>{it.prompt}</h2>{it.help && <p className="muted pre"><Linkify text={it.help} /></p>}</div>;
        if (it.kind === 'video') return <div key={it.id} className="card"><h3>{it.prompt}</h3><div className="video"><iframe src={`https://www.youtube-nocookie.com/embed/${it.media?.youtube_id}`} title={it.prompt} allowFullScreen /></div></div>;
        const order = orders[it.id] || (Array.isArray(it.options) ? [...it.options.keys()] : []);
        return (
          <div key={it.id} id={`q-${it.id}`} className="card">
            <p style={{ marginTop: 0 }}><b className="pre">{it.prompt}</b>{it.required && <span className="error"> *</span>}{it.points > 0 && <span className="muted"> ({it.points} pts)</span>}</p>
            {it.help && <p className="muted pre"><Linkify text={it.help} /></p>}
            {it.kind === 'multiple_choice' && order.map((i) => (
              <label key={i} className="choice"><input type="radio" name={it.id} checked={v === i} onChange={() => setAnswer(it.id, i)} /><span>{it.options[i]}</span></label>
            ))}
            {it.kind === 'checkboxes' && order.map((i) => {
              const arr = Array.isArray(v) ? v : [];
              return <label key={i} className="choice"><input type="checkbox" checked={arr.includes(i)} onChange={(e) => setAnswer(it.id, e.target.checked ? [...arr, i].sort((a, b) => a - b) : arr.filter((x) => x !== i))} /><span>{it.options[i]}</span></label>;
            })}
            {it.kind === 'short_text' && <input value={v || ''} onChange={(e) => setAnswer(it.id, e.target.value)} />}
            {it.kind === 'paragraph' && <textarea value={v || ''} onChange={(e) => setAnswer(it.id, e.target.value)} />}
            {it.kind === 'date' && <input type="date" value={v || ''} onChange={(e) => setAnswer(it.id, e.target.value)} />}
            {it.kind === 'scale' && it.options && (
              <div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {Array.from({ length: it.options.max - it.options.min + 1 }, (_, k) => it.options.min + k).map((n) => (
                    <label key={n} className="choice" style={{ margin: 0 }}><input type="radio" name={it.id} checked={Number(v) === n} onChange={() => setAnswer(it.id, n)} />{n}</label>
                  ))}
                </div>
                <p className="muted">{it.options.min} = {it.options.min_label} · {it.options.max} = {it.options.max_label}</p>
              </div>
            )}
          </div>
        );
      })}
      {error && <p className="error">{error}</p>}
      <p><button className="btn" disabled={busy}>{busy ? 'Submitting…' : 'Submit'}</button></p>
    </form>
  );
}
