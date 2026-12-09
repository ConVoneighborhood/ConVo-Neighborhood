'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { label } from '@/lib/roles';
import { uploadFiles, ACCEPT } from '@/components/Presenter';

const time = (d) => {
  const x = new Date(d), now = new Date();
  return x.toDateString() === now.toDateString() ? x.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export default function Messenger({ me, initialInbox, contacts, initialConv }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [inbox, setInbox] = useState(initialInbox);
  const [conv, setConv] = useState(initialConv || null);
  const [msgs, setMsgs] = useState([]);
  const [people, setPeople] = useState([]);
  const [text, setText] = useState('');
  const [fileUrls, setFileUrls] = useState({});
  const [sendingFiles, setSendingFiles] = useState(false);
  const attachRef = useRef(null);
  const [mode, setMode] = useState(null); // 'new' | 'group' | 'add'
  const [pick, setPick] = useState([]);
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);
  const convRef = useRef(conv);
  convRef.current = conv;

  const names = Object.fromEntries(people.map((p) => [p.id, p.name]));
  const current = inbox.find((c) => c.id === conv);

  async function refreshInbox() {
    const { data } = await supabase.rpc('chat_inbox');
    if (data) setInbox(data);
  }
  async function markRead(id) {
    await supabase.from('conversation_members').update({ last_read_at: new Date().toISOString() }).eq('conversation_id', id).eq('user_id', me.id);
    setInbox((list) => list.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
  }
  async function openConv(id) {
    setConv(id); setErr(''); setMode(null);
    window.history.replaceState(null, '', `/messages?c=${id}`);
    const [{ data: m }, { data: p }] = await Promise.all([
      supabase.from('messages').select('*').eq('conversation_id', id).order('created_at', { ascending: false }).limit(200),
      supabase.rpc('chat_people', { p_conv: id }),
    ]);
    setMsgs((m || []).reverse());
    setPeople(p || []);
    markRead(id);
  }

  useEffect(() => { if (initialConv) openConv(initialConv); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [msgs]);

  // Live updates: new messages in any of my chats.
  useEffect(() => {
    let ch;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session) supabase.realtime.setAuth(session.access_token);
      ch = supabase.channel('my-messages')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
          const m = payload.new;
          if (m.conversation_id === convRef.current) {
            setMsgs((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
            if (document.visibilityState === 'visible') markRead(m.conversation_id);
          }
          refreshInbox();
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (payload) => {
          const m = payload.new;
          if (m.conversation_id === convRef.current) setMsgs((list) => list.map((x) => (x.id === m.id ? m : x)));
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'conversation_members' }, () => refreshInbox())
        .subscribe();
    })();
    return () => { if (ch) supabase.removeChannel(ch); };
  }, [supabase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Signed links for files in this chat (private bucket, 1 hour).
  useEffect(() => {
    const need = msgs.filter((m) => m.file_path && !m.deleted_at && !fileUrls[m.file_path]).map((m) => m.file_path);
    if (!need.length) return;
    supabase.storage.from('cvn-files').createSignedUrls(need, 3600).then(({ data }) => {
      if (data) setFileUrls((u) => ({ ...u, ...Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl])) }));
    });
  }, [msgs]); // eslint-disable-line react-hooks/exhaustive-deps

  async function sendFiles(list) {
    const files = [...(list || [])];
    if (!files.length || !conv) return;
    setSendingFiles(true); setErr('');
    try {
      const items = await uploadFiles(supabase, `chat/${conv}`, files);
      for (const it of items) {
        const icon = it.type.startsWith('image/') ? '🖼' : it.type.startsWith('video/') ? '🎬' : '📎';
        const { data, error } = await supabase.from('messages').insert({ conversation_id: conv, body: `${icon} ${it.name}`, file_path: it.path, file_name: it.name, file_type: it.type, file_size: it.size }).select().single();
        if (error) throw error;
        setMsgs((list) => (list.some((x) => x.id === data.id) ? list : [...list, data]));
      }
      refreshInbox();
    } catch (e) { setErr(e.message); }
    setSendingFiles(false);
    if (attachRef.current) attachRef.current.value = '';
  }

  async function send() {
    const body = text.trim();
    if (!body || !conv) return;
    setText('');
    const { data, error } = await supabase.from('messages').insert({ conversation_id: conv, body }).select().single();
    if (error) { setErr(error.message); setText(body); return; }
    setMsgs((list) => (list.some((x) => x.id === data.id) ? list : [...list, data]));
    refreshInbox();
  }
  async function startDirect(id) {
    setBusy(true); setErr('');
    const { data, error } = await supabase.rpc('chat_open_direct', { p_user: id });
    setBusy(false);
    if (error) return setErr(error.message);
    await refreshInbox(); openConv(data);
  }
  async function createGroup() {
    if (!title.trim()) return setErr('Give the group a name.');
    if (!pick.length) return setErr('Pick at least one person.');
    setBusy(true); setErr('');
    const { data, error } = await supabase.rpc('chat_create_group', { p_title: title.trim(), p_members: pick });
    setBusy(false);
    if (error) return setErr(error.message);
    setPick([]); setTitle(''); await refreshInbox(); openConv(data);
  }
  async function addPeople() {
    if (!pick.length) return;
    setBusy(true); setErr('');
    const { error } = await supabase.rpc('chat_add_members', { p_conv: conv, p_members: pick });
    setBusy(false);
    if (error) return setErr(error.message);
    setPick([]); openConv(conv);
  }
  async function call() {
    setBusy(true); setErr('');
    const { data, error } = await supabase.rpc('meet_start_call', { p_conv: conv });
    setBusy(false);
    if (error) return setErr(error.message);
    router.push(`/meet/${data}`);
  }
  async function del(m) {
    if (!window.confirm('Delete this message?')) return;
    await supabase.from('messages').update({ deleted_at: new Date().toISOString() }).eq('id', m.id);
  }

  const filtered = contacts.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()) || label(c.account_type).toLowerCase().includes(q.toLowerCase()));
  const inChat = new Set(people.map((p) => p.id));

  const picker = (multi) => (
    <div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people…" aria-label="Search people" />
      <div className="pick-list">
        {filtered.filter((c) => mode !== 'add' || !inChat.has(c.id)).map((c) => (
          multi
            ? <label key={c.id} className="choice" style={{ margin: '4px 0' }}><input type="checkbox" checked={pick.includes(c.id)} onChange={(e) => setPick(e.target.checked ? [...pick, c.id] : pick.filter((x) => x !== c.id))} /><span>{c.name} <span className="muted">· {label(c.account_type)}</span></span></label>
            : <button key={c.id} className="pick-row" disabled={busy} onClick={() => startDirect(c.id)}><b>{c.name}</b> <span className="muted">· {label(c.account_type)} · {c.member_id}</span></button>
        ))}
        {!filtered.length && <p className="muted">No one matches. You can message the CVN team and the people you work with.</p>}
      </div>
    </div>
  );

  return (
    <div className={`messenger ${conv ? 'has-conv' : ''}`}>
      <aside className="inbox">
        <div className="row-actions" style={{ marginBottom: 8 }}>
          <button className="btn sm" onClick={() => { setMode(mode === 'new' ? null : 'new'); setPick([]); setErr(''); }}>✉️ New chat</button>
          <button className="btn ghost sm" onClick={() => { setMode(mode === 'group' ? null : 'group'); setPick([]); setErr(''); }}>👥 New group</button>
          <a className="btn ghost sm" href="/meetings">🗓 Meetings</a>
        </div>
        {mode === 'new' && <div className="card" style={{ padding: 10 }}>{picker(false)}</div>}
        {mode === 'group' && (
          <div className="card" style={{ padding: 10 }}>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Group name, e.g. Branding team" aria-label="Group name" style={{ marginBottom: 6 }} />
            {picker(true)}
            <p><button className="btn sm" disabled={busy} onClick={createGroup}>Create group ({pick.length})</button></p>
          </div>
        )}
        {err && !conv && <p role="alert" style={{ color: 'var(--bad)' }}>{err}</p>}
        {!inbox.length && !mode && <p className="muted">No chats yet. Start one with ✉️ New chat.</p>}
        {inbox.map((c) => (
          <button key={c.id} className={`conv-row ${c.id === conv ? 'on' : ''}`} onClick={() => openConv(c.id)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
              <b>{c.kind === 'group' ? '👥 ' : ''}{c.title || 'Chat'}</b>
              <span className="muted" style={{ fontSize: '.75rem', whiteSpace: 'nowrap' }}>{time(c.last_message_at)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
              <span className="muted conv-preview">{c.last_body ? `${c.kind === 'group' && c.last_sender ? c.last_sender.split(' ')[0] + ': ' : ''}${c.last_body}` : c.kind === 'direct' ? label(c.other_type) : `${c.members} members`}</span>
              {Number(c.unread) > 0 && <span className="badge" style={{ position: 'static' }}>{c.unread}</span>}
            </div>
          </button>
        ))}
      </aside>

      <section className="thread-pane">
        {!conv ? (
          <div className="card" style={{ textAlign: 'center' }}><h2>💬 Messages</h2><p className="muted">Chat, video call and meet with the Neighborhood, all inside CVN.</p></div>
        ) : (
          <>
            <header className="thread-head">
              <button className="btn ghost sm back" onClick={() => { setConv(null); window.history.replaceState(null, '', '/messages'); }} aria-label="Back to chats">←</button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{current?.kind === 'group' ? '👥 ' : ''}{current?.title || 'Chat'}</b>
                <div className="muted" style={{ fontSize: '.8rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{people.map((p) => (p.id === me.id ? 'You' : p.name)).join(', ')}</div>
              </div>
              <button className="btn sm" disabled={busy} onClick={call} title="Start a video call">📹 Call</button>
              {current?.kind === 'group' && <button className="btn ghost sm" onClick={() => { setMode(mode === 'add' ? null : 'add'); setPick([]); }}>+ People</button>}
            </header>
            {mode === 'add' && <div className="card" style={{ padding: 10 }}>{picker(true)}<p><button className="btn sm" disabled={busy || !pick.length} onClick={addPeople}>Add ({pick.length})</button></p></div>}
            <div className="chat-scroll">
              {msgs.map((m, i) => {
                const mine = m.sender_id === me.id;
                const showName = !mine && (i === 0 || msgs[i - 1].sender_id !== m.sender_id) && current?.kind === 'group';
                if (m.kind !== 'text') {
                  return (
                    <div key={m.id} className="sys-msg">
                      {m.body}{m.link && m.kind === 'call' && <> · <a className="btn sm" href={m.link}>Join call</a></>} <span className="muted">· {time(m.created_at)}</span>
                    </div>
                  );
                }
                return (
                  <div key={m.id} className={`bubble ${mine ? 'mine' : ''}`}>
                    {showName && <div className="muted" style={{ fontSize: '.75rem' }}>{names[m.sender_id] || 'Member'}</div>}
                    {m.file_path && !m.deleted_at ? (
                      (m.file_type || '').startsWith('image/') && fileUrls[m.file_path]
                        ? <a href={fileUrls[m.file_path]} target="_blank" rel="noopener noreferrer"><img src={fileUrls[m.file_path]} alt={m.file_name} className="chat-img" /></a>
                        : <a className="file-chip" href={fileUrls[m.file_path] || '#'} target="_blank" rel="noopener noreferrer">{m.body}{m.file_size ? <span className="muted"> · {Math.max(1, Math.round(m.file_size / 1024))} KB</span> : null}</a>
                    ) : <div style={{ whiteSpace: 'pre-wrap', fontStyle: m.deleted_at ? 'italic' : 'normal', opacity: m.deleted_at ? .6 : 1 }}>{m.body}</div>}
                    <div className="muted" style={{ fontSize: '.7rem', textAlign: 'right' }}>
                      {time(m.created_at)}{m.edited_at && !m.deleted_at ? ' · edited' : ''}
                      {mine && !m.deleted_at && <button className="linkish" onClick={() => del(m)} aria-label="Delete message"> · delete</button>}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>
            {err && <p role="alert" style={{ color: 'var(--bad)', margin: '4px 0' }}>{err}</p>}
            <div className="composer">
              <button className="btn ghost" onClick={() => attachRef.current?.click()} disabled={sendingFiles} aria-label="Send a photo or file" title="Send a photo or file">{sendingFiles ? '⏳' : '📎'}</button>
              <input ref={attachRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => sendFiles(e.target.files)} />
              <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message… (Enter to send, Shift+Enter for a new line)"
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} aria-label="Message" />
              <button className="btn" onClick={send} disabled={!text.trim()}>Send</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
