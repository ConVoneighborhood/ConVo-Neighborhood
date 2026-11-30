'use client';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import Linkify from './Linkify';

export default function ReviewForm({ test, people }) {
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [who, setWho] = useState('');
  const [answers, setAnswers] = useState({});
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!open || items.length) return;
    supabase.from('onboarding_items').select('id,kind,prompt,help,options').eq('test_id', test.id).order('position').then(({ data }) => setItems(data || []));
  }, [open, items.length, supabase, test.id]);
  async function submit(e) {
    e.preventDefault(); setMsg('');
    const payload = Object.fromEntries(items.filter((i) => answers[i.id] !== undefined).map((i) => [i.prompt, answers[i.id]]));
    const { error } = await supabase.rpc('onb_submit_review', { p_test: test.id, p_supervisee: who, p_answers: payload });
    if (error) setMsg(error.message); else { setMsg('Review saved'); setAnswers({}); setWho(''); }
  }
  return (
    <div className="card">
      <h3 style={{ cursor: 'pointer' }} onClick={() => setOpen(!open)}>{open ? '▾' : '▸'} {test.title}</h3>
      {open && (
        <form onSubmit={submit}>
          <p className="muted pre"><Linkify text={test.description} /></p>
          <label>Supervisee</label>
          <select required value={who} onChange={(e) => setWho(e.target.value)}>
            <option value="">Choose…</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.professional_name}</option>)}
          </select>
          {items.filter((i) => !['section', 'video'].includes(i.kind)).map((i) => (
            <div key={i.id}>
              <label>{i.prompt}</label>
              {i.kind === 'scale' && i.options ? (
                <select required value={answers[i.id] ?? ''} onChange={(e) => setAnswers({ ...answers, [i.id]: Number(e.target.value) })}>
                  <option value="">Choose…</option>
                  {Array.from({ length: i.options.max - i.options.min + 1 }, (_, k) => i.options.min + k).map((n) => <option key={n} value={n}>{n}{n === i.options.min ? ` – ${i.options.min_label}` : n === i.options.max ? ` – ${i.options.max_label}` : ''}</option>)}
                </select>
              ) : i.kind === 'date' ? <input type="date" required value={answers[i.id] || ''} onChange={(e) => setAnswers({ ...answers, [i.id]: e.target.value })} />
                : i.kind === 'paragraph' ? <textarea required value={answers[i.id] || ''} onChange={(e) => setAnswers({ ...answers, [i.id]: e.target.value })} />
                : <input required value={answers[i.id] || ''} onChange={(e) => setAnswers({ ...answers, [i.id]: e.target.value })} />}
            </div>
          ))}
          <p><button className="btn">Save review</button> {msg && <span className={msg === 'Review saved' ? 'success' : 'error'}>{msg}</span>}</p>
        </form>
      )}
    </div>
  );
}
