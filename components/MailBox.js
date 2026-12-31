'use client';
// Mailbox for conversation@ (Owner and Admin Executive) and for each person's own CVN address.
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { STATE, say, stamp } from '@/lib/mail';
import { PeoplePicker } from '@/components/MailPeople';

export default function MailBox({ accounts, messages, book, connected, team = true, startTo = '', startSubject = '' }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [box, setBox] = useState(accounts[0].id);
  const [open, setOpen] = useState(null);
  const [write, setWrite] = useState(!!startTo);
  const [f, setF] = useState({ to: startTo, subject: startSubject, body: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const account = accounts.find((a) => a.id === box);
  const threads = useMemo(() => {
    const map = new Map();
    for (const m of messages.filter((x) => x.account_id === box)) {
      const t = map.get(m.counterpart) || { who: m.counterpart, name: '', list: [], unread: 0 };
      t.list.push(m); t.name ||= m.counterpart_name; if (m.direction === 'in' && !m.read_at) t.unread++; map.set(m.counterpart, t);
    }
    return [...map.values()]; // messages come newest first, so threads do too
  }, [messages, box]);
  const thread = threads.find((t) => t.who === open);
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) router.refresh(); }, 60000); return () => clearInterval(t); }, [router]);

  async function openThread(t) {
    setOpen(t.who); setWrite(false); setMsg('');
    setF({ to: t.who, subject: t.list[0].subject ? `Re: ${t.list[0].subject.replace(/^(re:\s*)+/i, '')}` : '', body: '' });
    if (t.unread) { await supabase.rpc('mail_mark_read', { p_account: box, p_counterpart: t.who }); router.refresh(); }
  }
  async function send(e) {
    e.preventDefault();
    if (!f.to) return setMsg('Pick a name from the list first.');
    setBusy(true); setMsg('');
    const { data, error } = await supabase.rpc('mail_send', { p_account: box, p_to: f.to, p_subject: f.subject, p_body: f.body });
    setBusy(false);
    if (error) return setMsg(say(error));
    setMsg(data === 'internal' ? 'Delivered in the portal.' : 'On its way. It leaves within a minute, or as soon as today’s allowance has room.');
    setF({ ...f, body: '' }); setOpen(f.to.trim().toLowerCase()); setWrite(false); router.refresh();
  }
  const form = (
    <form onSubmit={send} className="mail-form">
      {write && <PeoplePicker people={book.filter((b) => b.address !== account.address)} value={f.to} outside={team} onChange={(to) => setF((x) => ({ ...x, to }))} />}
      <label>Subject<input maxLength={300} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></label>
      <label>Message<textarea rows={6} required maxLength={50000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
      <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
    </form>
  );
  return (
    <>
      {accounts.length > 1 && <div className="chips" role="group" aria-label="Mailboxes" style={{ marginBottom: 14 }}>{accounts.map((a) => <button key={a.id} type="button" aria-pressed={a.id === box} onClick={() => { setBox(a.id); setOpen(null); setWrite(false); }}>{a.kind === 'office' ? 'Master office' : 'My mail'}</button>)}</div>}
      <section className="card">
        <div className="feed-top"><div><h2 style={{ margin: 0 }}>{account.address}</h2><p className="muted" style={{ margin: 0 }}>{account.kind === 'office' ? 'Only the Owner and Admin Executive can read this mailbox.' : 'Only you can read this mailbox.'}</p></div>
          <button type="button" className="btn" onClick={() => { setWrite(true); setOpen(null); setMsg(''); setF({ to: '', subject: '', body: '' }); }}>Write an email</button></div>
        {team && !connected && <p className="pill wait" style={{ borderRadius: 12 }}>Outside email is not switched on yet. CVN addresses and portal members work now.</p>}
        <p role="status" style={{ margin: '6px 0 0' }}>{msg}</p>
        {write && form}
      </section>
      <div className="mail-cols">
        <ul className="mail-list card" aria-label="Conversations">
          {!threads.length && <li className="muted">No messages yet.</li>}
          {threads.map((t) => <li key={t.who}><button type="button" aria-pressed={open === t.who} onClick={() => openThread(t)}><b>{t.name || t.who}</b>{t.unread > 0 && <span className="badge">{t.unread}</span>}<small>{t.list[0].subject || t.list[0].body.slice(0, 60)}</small><small>{stamp(t.list[0].created_at)}</small></button></li>)}
        </ul>
        <section className="card" aria-label="Conversation">
          {!thread && <p className="muted">Pick a conversation to read it.</p>}
          {thread && <>
            <h2>{thread.name || thread.who}</h2><p className="muted">{thread.who}</p>
            {[...thread.list].reverse().map((m) => <article key={m.id} className={`mail-msg ${m.direction}`}>
              <p className="muted">{m.direction === 'in' ? thread.name || thread.who : 'You'} · {stamp(m.created_at)}{m.direction === 'out' ? ` · ${m.complained_at ? 'Marked as spam' : m.bounced_at ? 'Bounced: that address did not accept it' : m.delivered_at ? 'Delivered' : STATE[m.status]}` : ''}</p>
              {m.subject && <b>{m.subject}</b>}<p className="mail-body">{m.body}</p>
              {m.has_attachments && <p className="muted">This email came with a file. Files are kept in the delivery service for 30 days on the free plan.</p>}
            </article>)}
            {form}
          </>}
        </section>
      </div>
    </>
  );
}

// For Neighbors, Kinfolk, Job Seekers and anyone without a CVN address: one conversation with the master office.
export function OfficeLine({ messages }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [f, setF] = useState({ subject: '', body: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function send(e) {
    e.preventDefault(); setBusy(true); setMsg('');
    const { error } = await supabase.rpc('mail_to_office', { p_subject: f.subject, p_body: f.body });
    setBusy(false);
    if (error) return setMsg(say(error));
    setF({ subject: '', body: '' }); setMsg('Sent to the master office. The answer will show here.'); router.refresh();
  }
  return (
    <section className="card">
      {[...messages].reverse().map((m) => <article key={m.id} className={`mail-msg ${m.direction === 'in' ? 'out' : 'in'}`}>
        <p className="muted">{m.direction === 'in' ? 'You' : 'Master office'} · {stamp(m.created_at)}</p>{m.subject && <b>{m.subject}</b>}<p className="mail-body">{m.body}</p></article>)}
      <form onSubmit={send} className="mail-form">
        <label>Subject<input maxLength={300} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></label>
        <label>Message<textarea rows={6} required maxLength={50000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
        <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send to the master office'}</button>
        <p role="status">{msg}</p>
      </form>
    </section>
  );
}
