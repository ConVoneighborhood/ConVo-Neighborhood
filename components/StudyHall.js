'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { CATEGORIES, BOOK_STATUS } from '@/lib/books';
import PageBook from '@/components/PageBook';
import BookLoader from '@/components/BookLoader';

const docId = (u) => (String(u || '').match(/\/d\/([\w-]{20,})/) || [])[1];
const nice = (t) => (t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s:([/&-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Html|Css|Sql|Aws|Sms|Ai|Vs|Apis)\b/g, (m) => (m === 'Apis' ? 'APIs' : m.toUpperCase())).replace(/\biphone\b/i, 'iPhone').replace(/\bipad\b/i, 'iPad') : t);
const SPINES = ['#7b2d26', '#1f4d3f', '#23395d', '#8a5a1b', '#4a2c5a', '#5b3a21', '#0f5257', '#6b1f3a', '#3d4a1f', '#a8651e'];
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
// The glowing shelves on the photo: left, top, width, height in percent. Each one opens a shelf below.
const SPOTS = [[2, 4, 18, 23], [21, 4, 15, 23], [37, 4, 15, 23], [53, 4, 14, 23], [68, 4, 15, 23], [84, 4, 15, 23], [2, 30, 18, 19], [22, 31, 15, 17], [38, 30, 12, 15], [62, 30, 14, 15], [77, 30, 21, 20], [2, 52, 20, 12], [76, 54, 22, 11], [32, 64, 26, 11]];
const SHORT = { 'Self-Help & Personal Development': 'Self-Help', 'Relationships & Family': 'Family', 'Mental Health & Psychology': 'Mind', 'Personal Finance & Wealth': 'Money', 'Business & Entrepreneurship': 'Business', 'Marketing & Sales': 'Marketing', 'Leadership & Workplace': 'Leading', 'Real Estate': 'Homes', 'Technology & Software Engineering': 'Tech', 'Education & Training Textbooks': 'Training', 'Children & Teens': 'Kids', 'Philosophy & Spirituality': 'Spirit', 'Cookbooks & Travel': 'Cooking', 'Health & Wellness': 'Health', 'Faith & Inspiration': 'Faith', 'Biography & Memoir': 'Memoir', 'Needs a category': 'Unsorted' };

// Every word of the title fits: longer titles get a wider spine, never a cut one.
const LINE = 25;
const spineLines = (t) => t.split(/\s+/).reduce((l, w) => { const s = `${l.at(-1)} ${w}`.trim(); if (s.length <= LINE || !l.at(-1)) l[l.length - 1] = s; else l.push(w); return l; }, ['']);

function Reader({ book, onClose, supabase, manage, people, paged }) {
  const router = useRouter();
  const [text, setText] = useState(null);
  const [lost, setLost] = useState(false);
  useEffect(() => { if (paged && book.can_read) supabase.rpc('book_text', { p_book: book.id }).then(({ data, error }) => (error || !data ? setLost(true) : setText(data))); }, [paged, book, supabase]);
  const [req, setReq] = useState(book.my_request);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [who, setWho] = useState('');
  const id = docId(book.doc_url);
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; d.showModal(); return () => d.close(); }, []);
  async function ask() {
    const { error } = await supabase.rpc('book_request', { p_book: book.id, p_note: note });
    if (error) return setMsg(error.message);
    setReq('requested'); setMsg('Request sent. You will get a notification when it is opened for you.');
  }
  async function invite() {
    const p = people.find((x) => x.id === who); if (!p) return setMsg('Choose a person first.');
    const { error } = await supabase.rpc('book_access_set', { p_book: book.id, p_user: who, p_status: 'approved' });
    if (error) return setMsg(error.message);
    setMsg(`${p.professional_name || p.email} can open this book in the café. Google also needs you to share the document with ${p.email}.`); router.refresh();
  }
  const invited = people.find((x) => x.id === who);
  return (
    <dialog ref={ref} className="reader" onClose={onClose} aria-label={nice(book.title)}>
      <div className="reader-bar">
        <div><b>{nice(book.title)}</b><div className="muted">{book.category} · {BOOK_STATUS[book.status]} · {book.author || 'ConVo Neighborhood'}</div></div>
        <span className="row-actions">
          {id && <a className="btn sm" href={book.doc_url} target="_blank" rel="noopener noreferrer">Open in Google Docs</a>}
          <button type="button" className="btn ghost sm" onClick={onClose}>Close</button>
        </span>
      </div>
      {book.can_read && paged && !lost ? (
        text ? <PageBook id={book.id} title={nice(book.title)} author={book.author || 'ConVo Neighborhood'} color={SPINES[hash(book.title) % SPINES.length]} html={text} /> : <p className="reader-ask" role="status">Opening the book…</p>
      ) : book.can_read && id ? (
        <>
          <iframe title={nice(book.title)} src={`https://docs.google.com/document/d/${id}/preview`} allowFullScreen />
          <p className="muted reader-tip">If the page asks you to sign in or shows no access, open it in Google Docs with the email this portal knows you by.</p>
        </>
      ) : (
        <div className="reader-ask">
          {book.overview && <p>{book.overview}</p>}
          {req === 'requested' ? <p><b>Your request is waiting for approval.</b></p> : req === 'approved' ? <p>This book is open for you. Refresh the page.</p> : (
            <>
              <p>{req === 'declined' ? 'Your last request was declined. You can ask again.' : 'This book needs permission to open.'}</p>
              <label htmlFor="why">What do you need it for? (optional)</label>
              <input id="why" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
              <p><button type="button" className="btn" onClick={ask}>Request this book</button></p>
            </>
          )}
        </div>
      )}
      {manage && (
        <div className="reader-invite">
          <select value={who} onChange={(e) => setWho(e.target.value)} aria-label="Person to invite"><option value="">Invite someone to read this…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.professional_name || p.email}</option>)}</select>
          <button type="button" className="btn sm" onClick={invite}>Open it for them</button>
          {invited && id && <a className="btn ghost sm" target="_blank" rel="noopener noreferrer" href={`https://docs.google.com/document/d/${id}/edit?usp=sharing&userstoinvite=${encodeURIComponent(invited.email)}`}>Share in Google</a>}
        </div>
      )}
      {msg && <p role="status" className="reader-msg">{msg}</p>}
    </dialog>
  );
}

export default function StudyHall({ books, rooms, requests, people, manage, team, openId, failed, paged }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [open, setOpen] = useState(() => books.find((b) => b.id === openId) || null);
  const [q, setQ] = useState('');
  const [lit, setLit] = useState('');
  const [newRoom, setNewRoom] = useState(false);
  const [f, setF] = useState({ name: '', topic: '', open_mic: true });
  const [msg, setMsg] = useState('');
  const [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => { setNow(Date.now()); if (!document.hidden) router.refresh(); }, 45000); return () => clearInterval(t); }, [router]);
  const shown = books.filter((b) => !q || `${b.title} ${b.brand || ''} ${b.category}`.toLowerCase().includes(q.toLowerCase()));
  const order = [...CATEGORIES, ...new Set(books.map((b) => b.category).filter((c) => !CATEGORIES.includes(c)))];
  const shelves = order.map((c) => [c, shown.filter((b) => b.category === c)]).filter(([, l]) => l.length);
  const all = order.filter((c) => books.some((b) => b.category === c));
  const live = (r) => now && r.live_count > 0 && r.last_live_at && now - new Date(r.last_live_at).getTime() < 100000;
  const go = (c) => { setQ(''); setLit(c); setTimeout(() => document.getElementById(`shelf-${order.indexOf(c)}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); };
  const name = (id) => { const p = people.find((x) => x.id === id); return p?.professional_name || p?.email || 'A member'; };
  async function decide(r, s) {
    const { error } = await supabase.rpc('book_access_set', { p_book: r.book_id, p_user: r.user_id, p_status: s });
    setMsg(error ? error.message : s === 'approved' ? 'Opened. Remember to share the Google Doc with them too.' : 'Declined.'); router.refresh();
  }
  async function make(e) {
    e.preventDefault();
    if (!f.name.trim()) return setMsg('Give the room a name.');
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase.from('cafe_rooms').insert({ name: f.name.trim(), topic: f.topic.trim() || null, open_mic: f.open_mic, kind: 'room', created_by: user.id }).select('id').single();
    if (error) return setMsg(error.message);
    router.push(`/cafe/${data.id}`);
  }
  const Rooms = ({ list }) => (
    <ul className="cafe-rooms">
      {list.map((r) => (
        <li key={r.id}><a href={`/cafe/${r.id}`} className={live(r) ? 'live' : ''}>
          <b>{r.name}</b>{live(r) ? <span className="pill bad">● {r.live_count} talking now</span> : null}
          {r.topic && <span className="muted">{r.topic}</span>}
          <span className="go">{live(r) ? 'Join the conversation' : 'Open room and board'}</span>
        </a></li>
      ))}
    </ul>
  );
  const dep = rooms.filter((r) => r.kind === 'department'), talk = rooms.filter((r) => r.kind !== 'department');
  return (
    <div className="cafe">
      <section className="cafe-scene">
        <div className="cafe-words">
          <h1>Study Hall Café</h1>
          <p>{books.length} books on the shelves. Tap a glowing shelf, pick a book, then pull up a chair and talk.</p>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a book" aria-label="Find a book" />
          <p className="row-actions"><a className="btn" href="#shelves">See the shelves</a>{team && <a className="btn ghost" href="#rooms">Go to the rooms</a>}</p>
        </div>
        <div className="cafe-photo">
          <img src="/portal-scenes/cafe-library.webp" alt="A library with tall wooden shelves, green lamps and reading tables" width="1002" height="1224" />
          {all.slice(0, SPOTS.length).map((c, i) => (
            <button key={c} type="button" className="spot" aria-label={`${c}, ${books.filter((b) => b.category === c).length} books`} style={{ left: `${SPOTS[i][0]}%`, top: `${SPOTS[i][1]}%`, width: `${SPOTS[i][2]}%`, height: `${SPOTS[i][3]}%` }} onClick={() => go(c)}>
              <span>{SHORT[c] || c}<small>{books.filter((b) => b.category === c).length}</small></span>
            </button>
          ))}
        </div>
      </section>
      {failed && <div className="card"><p>The shelves could not load. Refresh the page to try again.</p></div>}
      {msg && <p role="status" className="card">{msg}</p>}

      {requests.length > 0 && (
        <section className="card" id="requests"><h2>Book requests</h2>
          {requests.map((r) => { const b = books.find((x) => x.id === r.book_id); const p = people.find((x) => x.id === r.user_id); const id = docId(b?.doc_url); return (
            <div key={r.book_id + r.user_id} className="file-row"><div><b>{name(r.user_id)}</b> would like to read <b>{b ? nice(b.title) : 'a book'}</b>{r.note && <div className="muted">“{r.note}”</div>}</div>
              <span className="row-actions"><button type="button" className="btn sm" onClick={() => decide(r, 'approved')}>Approve</button>{id && p && <a className="btn ghost sm" target="_blank" rel="noopener noreferrer" href={`https://docs.google.com/document/d/${id}/edit?usp=sharing&userstoinvite=${encodeURIComponent(p.email)}`}>Share in Google</a>}<button type="button" className="btn ghost sm" onClick={() => decide(r, 'declined')}>Decline</button></span></div>); })}
        </section>
      )}

      {manage && <BookLoader books={books} paged={paged.length} />}

      <section className="shelves-wall" id="shelves" aria-label="Library shelves">
        {!shelves.length && <p>No book matches “{q}”.</p>}
        {shelves.map(([c, list]) => (
          <div key={c} id={`shelf-${order.indexOf(c)}`} className={`wood ${lit === c ? 'lit' : ''}`}>
            <h2>{c}</h2>
            <div className="books">
              {list.map((b) => { const h = hash(b.title), lines = spineLines(nice(b.title)); return (
                <button key={b.id} type="button" className={`spine ${b.can_read ? 'open' : ''}`} style={{ '--c': SPINES[h % SPINES.length], '--h': `${204 + (h % 4) * 7}px`, '--w': `${16 + lines.length * 14}px` }} onClick={() => setOpen(b)} title={nice(b.title)}>
                  <span>{lines.map((l, n) => <em key={n}>{l}</em>)}</span>{!b.can_read && <i aria-label="Needs permission">🔒</i>}
                </button>); })}
            </div>
          </div>
        ))}
      </section>

      {team && (
        <section id="rooms" className="cafe-talk">
          <h2>Live conversations</h2>
          <p>Voice only, no camera. Open a room, tap Join, and talk.</p>
          <Rooms list={talk} />
          {newRoom ? (
            <form className="card" onSubmit={make}>
              <label htmlFor="rn">Room name</label><input id="rn" value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Chapter 3 study group" />
              <label htmlFor="rt">What is it about? (optional)</label><input id="rt" value={f.topic} maxLength={200} onChange={(e) => setF({ ...f, topic: e.target.value })} />
              <label className="choice"><input type="checkbox" checked={!f.open_mic} onChange={(e) => setF({ ...f, open_mic: !e.target.checked })} /><span>Stage room: only the people I invite can speak. Everyone else listens and raises a hand.</span></label>
              <p className="row-actions"><button className="btn">Open the room</button><button type="button" className="btn ghost" onClick={() => setNewRoom(false)}>Cancel</button></p>
            </form>
          ) : <button type="button" className="btn" onClick={() => setNewRoom(true)}>Start a room</button>}
          <h2>Department rooms</h2>
          <p>Each department has a group room with its own live dry erase board.</p>
          <Rooms list={dep} />
        </section>
      )}
      {open && <Reader key={open.id} book={open} onClose={() => setOpen(null)} supabase={supabase} manage={manage} people={people} paged={paged.includes(open.id)} />}
    </div>
  );
}
