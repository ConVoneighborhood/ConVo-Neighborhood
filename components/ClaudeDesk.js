'use client';
// Work with Claude inside the portal, next to the Google desk. Conversations are saved and private to each person.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

const IDEAS = ['Write a welcome page for the Kinfolks handbook', 'Plan a week of social posts for one CVN brand', 'Turn my meeting notes into a task list', 'Explain a piece of code and find the mistake'];

function Copy({ text }) {
  const [t, setT] = useState('Copy');
  return <button type="button" className="btn ghost sm" onClick={async () => { try { await navigator.clipboard.writeText(text); setT('Copied'); } catch { setT('Select the text to copy'); } setTimeout(() => setT('Copy'), 2000); }}>{t}</button>;
}

export default function ClaudeDesk({ chats, ask, connected, owner }) {
  const supabase = useMemo(() => createClient(), []);
  const [list, setList] = useState(chats);
  const [id, setId] = useState(null);
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState(ask);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [left, setLeft] = useState(null);
  const scroll = useRef(null), stop = useRef(null);
  useEffect(() => { const el = scroll.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs]);

  function open(c) { if (busy) return; setId(c?.id || null); setMsgs(c?.messages || []); setErr(''); if (!c) setText(''); }
  async function keep(chat, messages) {
    const title = messages[0].content.replace(/\s+/g, ' ').trim().slice(0, 70) || 'New conversation';
    const row = { title, messages, updated_at: new Date().toISOString() };
    const q = chat ? supabase.from('claude_chats').update(row).eq('id', chat) : supabase.from('claude_chats').insert(row);
    const { data, error } = await q.select('id,title,messages,updated_at').single();
    if (error) return setErr('The answer is here, but the conversation did not save. Copy anything you need.');
    setId(data.id); setList((l) => [data, ...l.filter((x) => x.id !== data.id)]);
  }
  async function send(e) {
    e?.preventDefault();
    const q = text.trim(); if (!q || busy) return;
    const before = msgs, next = [...msgs, { role: 'user', content: q }];
    setBusy(true); setErr(''); setText(''); setMsgs([...next, { role: 'assistant', content: '' }]);
    const ctl = new AbortController(); stop.current = ctl;
    let answer = '';
    try {
      const res = await fetch('/api/claude', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: next }), signal: ctl.signal });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Claude did not answer. Try again.');
      const n = res.headers.get('x-left-today'); if (n) setLeft(Number(n));
      const r = res.body.getReader(), d = new TextDecoder();
      for (;;) { const { done, value } = await r.read(); if (done) break; answer += d.decode(value, { stream: true }); setMsgs([...next, { role: 'assistant', content: answer }]); }
    } catch (x) { if (x.name !== 'AbortError') setErr(x.message); }
    if (answer.trim()) { const all = [...next, { role: 'assistant', content: answer }]; setMsgs(all); await keep(id, all); } else { setMsgs(before); setText(q); }
    setBusy(false);
  }
  async function remove(c) {
    if (!window.confirm(`Delete “${c.title}”? This can’t be undone.`)) return;
    const { error } = await supabase.from('claude_chats').delete().eq('id', c.id);
    if (error) return setErr('That did not delete.');
    setList((l) => l.filter((x) => x.id !== c.id)); if (id === c.id) open(null);
  }

  return (
    <section className="card claude">
      <div className="gdesk-top"><h1 style={{ margin: 0 }}>Claude desk</h1><span className="row-actions"><button type="button" className="btn ghost sm" onClick={() => open(null)} disabled={busy}>New conversation</button><a className="btn ghost sm" href="https://docs.new" target="_blank" rel="noopener noreferrer">New Google Doc</a></span></div>
      {!connected && <p className="claude-off" role="note">{owner ? <>Claude is not connected yet. <a href="/configure/claude">See the three steps to turn it on</a>.</> : 'Claude is not connected yet. The Owner turns it on.'}</p>}
      <div className="gdesk-body">
        <div className="gdesk-list">
          <h2 style={{ fontSize: '1rem' }}>My conversations</h2>
          {!list.length && <p className="muted">Your saved conversations show up here. Only you can see them.</p>}
          <ul>{list.map((c) => <li key={c.id} className="claude-item"><button type="button" aria-pressed={id === c.id} onClick={() => open(c)}>{c.title}</button><button type="button" className="claude-x" aria-label={`Delete ${c.title}`} onClick={() => remove(c)} disabled={busy}>×</button></li>)}</ul>
        </div>
        <div className="claude-main">
          <div className="claude-scroll" ref={scroll} aria-live="polite" aria-busy={busy}>
            {!msgs.length && <div><p>What are you building today?</p><div className="row-actions">{IDEAS.map((x) => <button key={x} type="button" className="btn ghost sm" onClick={() => setText(x)}>{x}</button>)}</div></div>}
            {msgs.map((m, i) => (
              <div key={i} className={`claude-msg ${m.role}`}><b>{m.role === 'user' ? 'You' : 'Claude'}</b><div className="pre">{m.content || 'Thinking…'}</div>{m.role === 'assistant' && m.content && !(busy && i === msgs.length - 1) && <Copy text={m.content} />}</div>
            ))}
          </div>
          {err && <p className="error" role="alert">{err}</p>}
          <form onSubmit={send} className="claude-form">
            <label htmlFor="claude-box">Message Claude</label>
            <textarea id="claude-box" value={text} maxLength={60000} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e); }} />
            <div className="type-foot"><small className="muted">Claude can make mistakes. Do not paste passwords or client ID numbers.{left !== null ? ` ${left} messages left today.` : ''}</small>
              {busy ? <button type="button" className="btn ghost" onClick={() => stop.current?.abort()}>Stop</button> : <button className="btn" disabled={!text.trim() || !connected}>Send</button>}</div>
          </form>
        </div>
      </div>
    </section>
  );
}
