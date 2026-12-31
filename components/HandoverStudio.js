'use client';
// One handover: the wall of TVs that shows the project's branding beside the conversation, live for everyone on it.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { uploadFiles, ACCEPT } from '@/components/Presenter';
import { ToWhom } from '@/components/HandoverForm';
import VoiceNote from '@/components/VoiceNote';
import Linkify from '@/components/Linkify';
import { STAGE, HO_STATUS, HO_PILL, DECISION, MAX, HIRE, FIVERR, brief } from '@/lib/handover';
import { day, when } from '@/lib/projects';

// Only sites that are made to be framed play inside a TV. Everything else shows as a link.
function frame(u) {
  try {
    const x = new URL(u), h = x.hostname.replace(/^www\./, '');
    const yt = h === 'youtu.be' ? x.pathname.slice(1) : h === 'youtube.com' ? x.searchParams.get('v') || x.pathname.match(/^\/shorts\/([\w-]+)/)?.[1] : null;
    if (yt) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt)}`;
    if (h === 'docs.google.com' || h === 'drive.google.com') { const m = x.pathname.match(/^(.*\/d\/[\w-]+)/); return m ? `${x.origin}${m[1]}/preview` : null; }
    if (h === 'figma.com') return `https://www.figma.com/embed?embed_host=cvn&url=${encodeURIComponent(u)}`;
  } catch {}
  return null;
}
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'link'; } };

function Picture({ s, h, big }) {
  if (s.type === 'title') return <div className="tv-card tv-title"><b>{h.title}</b><i><span style={{ width: `${h.progress}%` }} /></i><small>{h.progress}% done</small><strong>{h.holder}</strong></div>;
  if (s.type === 'next') return <div className="tv-card tv-next"><small>Next move</small><b>{h.next_move}</b></div>;
  if (s.type === 'word') return <div className="tv-card tv-word"><b>{s.body}</b><small>{s.by}</small></div>;
  const t = s.file_type || '';
  if (s.file_path) {
    if (!s.src) return <div className="tv-card tv-word"><small>Loading…</small></div>;
    if (t.startsWith('image/')) return <img src={s.src} alt={s.body || `Shared by ${s.by}`} />;
    if (t.startsWith('video/')) return <video src={s.src} controls={big} muted={!big} playsInline preload="metadata" />;
    if (t === 'application/pdf' && big) return <iframe src={s.src} title={s.body || 'PDF'} />;
    return <div className="tv-card tv-word"><b>{s.body || 'Document'}</b>{big ? <a className="btn" href={s.src} target="_blank" rel="noopener noreferrer">Open file</a> : <small>File</small>}</div>;
  }
  const f = big && frame(s.url);
  if (f) return <iframe src={f} title={s.body || host(s.url)} allow="fullscreen; encrypted-media" allowFullScreen sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" />;
  return <div className="tv-card tv-word"><b>{s.body || host(s.url)}</b>{big ? <a className="btn" href={s.url} target="_blank" rel="noopener noreferrer">Open {host(s.url)}</a> : <small>{host(s.url)}</small>}</div>;
}

function Wall({ h, screens }) {
  const [a, setA] = useState('title');
  const [b, setB] = useState('next');
  const [two, setTwo] = useState(false);
  const [side, setSide] = useState('a');
  const [play, setPlay] = useState(false);
  const box = useRef(null);
  const get = (id) => screens.find((s) => s.id === id) || screens[0];
  const seen = useRef(screens.map((s) => s.id));
  // Something new on the screens comes straight up on the main TV.
  useEffect(() => { const fresh = screens.find((s) => s.id.length > 10 && !seen.current.includes(s.id)); seen.current = screens.map((s) => s.id); if (fresh) setA(fresh.id); }, [screens]);
  useEffect(() => {
    if (!play) return undefined;
    const t = setInterval(() => setA((x) => screens[(screens.findIndex((s) => s.id === x) + 1) % screens.length].id), 6000);
    return () => clearInterval(t);
  }, [play, screens]);
  const put = (id) => { setPlay(false); if (two && side === 'b') setB(id); else setA(id); };
  const Tv = ({ id, k }) => { const s = get(id); return (
    <figure className={`tv tv-big ${two && side === k ? 'picked' : ''}`}>
      <div className="tv-glass"><Picture key={s.id + (s.src || '')} s={s} h={h} big /></div>
      <figcaption><span>{s.name}</span>{two && <button type="button" aria-pressed={side === k} onClick={() => setSide(k)}>{side === k ? 'Changing this one' : 'Change this one'}</button>}</figcaption>
    </figure>); };
  return (
    <section className="tv-wall" ref={box} style={{ '--a': h.color_a, '--b': h.color_b }} aria-label="Project screens">
      <div className="tv-bar">
        <button type="button" aria-pressed={two} onClick={() => { setTwo(!two); setSide(two ? 'a' : 'b'); }}>Two screens</button>
        <button type="button" aria-pressed={play} onClick={() => setPlay(!play)}>{play ? 'Pause' : 'Play all'}</button>
        <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.())}>Full screen</button>
      </div>
      <div className={`tv-main ${two ? 'two' : ''}`}>{Tv({ id: a, k: 'a' })}{two && Tv({ id: b, k: 'b' })}</div>
      <div className="tv-shelf">
        {screens.map((s) => <button key={s.id} type="button" className="tv tv-small" aria-pressed={a === s.id || (two && b === s.id)} aria-label={`Show ${s.name}`} onClick={() => put(s.id)}><span className="tv-glass"><Picture s={s} h={h} /></span></button>)}
      </div>
    </section>
  );
}

export default function HandoverStudio({ h, posts, people, contacts, me, holds, desk, site, master, team, hires, startPass }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [urls, setUrls] = useState({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [panel, setPanel] = useState(startPass ? 'pass' : '');
  const [last, setLast] = useState('');
  const [hire, setHire] = useState({ name: '', job: '', url: '' });
  const [more, setMore] = useState({ by: '', note: '' });
  const [meet, setMeet] = useState({ when: '', minutes: 30, note: '' });
  const [pass, setPass] = useState({ to: '', person: '', next: '' });
  const [mv, setMv] = useState({ progress: h.progress, next: '', status: ['review', 'final'].includes(h.status) ? h.status : 'active', a: h.color_a, b: h.color_b });
  const file = useRef(null), thread = useRef(null);
  const name = (id) => (id === me ? 'You' : people.find((p) => p.id === id)?.name || 'A member');
  const at = people.find((p) => p.id === h.holder_id) || { name: 'A member', title: '' };
  const canMove = holds || desk, develops = (holds && team) || desk, waiting = h.status === 'waiting';
  const trail = posts.filter((p) => p.to_id).map((p) => people.find((x) => x.id === p.to_id)).filter(Boolean);
  const first = people.find((p) => p.id === h.created_by);
  if (first) trail.unshift(first);
  const path = trail.filter((p, i) => p.id !== trail[i - 1]?.id);

  useEffect(() => {
    let c, off = false, t;
    const soon = () => { clearTimeout(t); t = setTimeout(() => router.refresh(), 400); };
    (async () => {
      await supabase.realtime.setAuth(); if (off) return;
      c = supabase.channel(`handover-${h.id}`);
      c.on('postgres_changes', { event: '*', schema: 'public', table: 'handovers', filter: `id=eq.${h.id}` }, soon);
      ['handover_posts', 'handover_people', ...(team ? ['handover_freelancers'] : [])].forEach((table) => c.on('postgres_changes', { event: '*', schema: 'public', table, filter: `handover_id=eq.${h.id}` }, soon));
      c.subscribe();
    })();
    return () => { off = true; clearTimeout(t); if (c) supabase.removeChannel(c); };
  }, [supabase, router, h.id]);
  useEffect(() => {
    const need = posts.map((p) => p.file_path).filter((p) => p && !urls[p]);
    if (need.length) supabase.storage.from('cvn-files').createSignedUrls(need, 14400).then(({ data }) => data && setUrls((u) => ({ ...u, ...Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl])) })));
  }, [posts]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (thread.current) thread.current.scrollTop = thread.current.scrollHeight; }, [posts.length]);

  const screens = useMemo(() => {
    const word = [...posts].reverse().find((p) => ['note', 'decision'].includes(p.kind) && p.body);
    return [{ id: 'title', type: 'title', name: 'The project' }, { id: 'next', type: 'next', name: 'Next move' },
      word && { id: 'word', type: 'word', name: 'Latest word', body: word.body, by: name(word.author_id) },
      ...[...posts].reverse().filter((p) => p.on_screen).slice(0, 12).map((p) => ({ ...p, type: 'post', src: urls[p.file_path], by: name(p.author_id), name: p.body || `Shared by ${name(p.author_id)}` }))].filter(Boolean);
  }, [posts, urls]); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn, ok) {
    setBusy(true); setMsg(null);
    try {
      const { error, data } = await fn();
      if (error) throw error;
      setMsg(ok ? { ok: true, t: ok } : null); router.refresh(); return data ?? true;
    } catch (e) { setMsg({ t: e.message || 'That did not work. Please try again.' }); return false; } finally { setBusy(false); }
  }
  const rpc = (fn, args, ok) => run(() => supabase.rpc(fn, { p_id: h.id, ...args }), ok);
  const post = (o) => supabase.rpc('ho_post', { p_id: h.id, p_kind: 'note', p_body: null, p_url: null, p_file: null, p_type: null, p_screen: false, ...o });
  const say = async () => { if (text.trim() && await run(() => post({ p_body: text }))) setText(''); };
  const shareLink = async () => { if (await run(() => post({ p_kind: 'mockup', p_url: link.trim(), p_body: text.trim() || null, p_screen: true }), 'On the screens.')) { setLink(''); setText(''); setPanel(''); } };
  const shareFiles = (list) => run(async () => {
    const up = await uploadFiles(supabase, `hand/${h.id}`, [...list]);
    for (const u of up) { const r = await post({ p_kind: 'mockup', p_file: u.path, p_type: u.type, p_body: text.trim() || u.name, p_screen: true }); if (r.error) return r; }
    setText(''); return {};
  }, 'On the screens.');
  const voice = (f) => run(async () => { const [u] = await uploadFiles(supabase, `hand/${h.id}`, [f]); return post({ p_kind: 'voice', p_file: u.path, p_type: u.type }); }, 'Voice note sent.');
  const open = (k) => { setMsg(null); setPanel(panel === k ? '' : k); };
  const Tab = ({ k, children }) => <button type="button" aria-expanded={panel === k} aria-pressed={panel === k} onClick={() => open(k)}>{children}</button>;
  const about = brief(h, posts, at);
  const done = h.status === 'done';

  return (
    <div className="hand">
      <div className="hand-head">
        <div><p><span className={`pill ${HO_PILL[h.status]}`}>{HO_STATUS[h.status]}</span> <span className="pill">{STAGE[h.stage]}</span>{h.to_ai && <> <span className="pill">With AI</span></>}</p>
          <h1>{h.title}</h1>
          {h.due_date && <p className="muted">Finish by {day(h.due_date)}{h.back_on ? ` · ${name(h.created_by)} back ${day(h.back_on)}` : ''}</p>}
          {h.stands && <p><b>Where it stands:</b> {h.stands}</p>}</div>
        <div className="hand-holder" style={{ '--a': h.color_a, '--b': h.color_b }}>
          <span className="who-plate big"><small>{done ? 'Finished by' : 'Handed over to'}</small><b>{at.name}</b><em>{at.title}{h.to_ai ? ', with AI' : ''}</em></span>
          <div className="row-actions">
            {waiting && holds && <button className="btn hand-go" disabled={busy} onClick={() => rpc('ho_accept', {}, 'It is yours.')}>Got it</button>}
            {!done && (canMove || (h.from_id === me && waiting)) && <button className={`btn ${waiting && holds ? 'ghost' : 'hand-go'}`} aria-expanded={panel === 'pass'} onClick={() => open('pass')}>Handover</button>}
            {!done && desk && !holds && <button className="btn ghost" disabled={busy} onClick={() => rpc('ho_accept', {}, 'It is yours.')}>I will take it</button>}
          </div>
        </div>
      </div>
      {path.length > 1 && <ol className="hand-trail" aria-label="Everyone who has had it">{path.map((p, i) => <li key={i} aria-current={i === path.length - 1 ? 'step' : undefined}><b>{p.name}</b><em>{p.title}</em></li>)}</ol>}
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'success' : 'error'}>{msg.t}</p>}
      {panel === 'pass' && <section className="card"><ToWhom to={pass.to} person={pass.person} set={(o) => setPass({ ...pass, ...o })} contacts={contacts.filter((c) => c.id !== h.holder_id)} />
          <label htmlFor="ho-pn">The next move</label><input id="ho-pn" maxLength={MAX} value={pass.next} onChange={(e) => setPass({ ...pass, next: e.target.value })} placeholder={h.next_move} />
          <p><button type="button" className="btn" disabled={busy || !pass.to || (pass.to === 'person' && !pass.person)} onClick={async () => { if (await rpc('ho_pass', { p_to: pass.to, p_person: pass.person || null, p_next: pass.next.trim() || h.next_move }, 'Handed over.')) setPanel(''); }}>Handover</button></p></section>}
      {team && !done && !waiting && (h.status === 'final' || (master && h.progress >= 80)) && <section className="card hand-final">
        <h2>Final approval</h2>
        {!master && <p>With the Owner and the Admin Executive now. You will be told as soon as they answer.</p>}
        {master && <><p>Only the Owner and the Admin Executive see these buttons.</p>
          <p><button type="button" className="btn hand-go" disabled={busy} onClick={() => rpc('ho_final', { p_ok: true, p_note: null }, 'Finished. Everyone has been told.')}>Approve and finish</button></p>
          <label htmlFor="ho-last">Or say the one thing to change</label><input id="ho-last" maxLength={MAX} value={last} onChange={(e) => setLast(e.target.value)} />
          <p><button type="button" className="btn ghost" disabled={busy || !last.trim()} onClick={async () => { if (await rpc('ho_final', { p_ok: false, p_note: last }, 'Sent back.')) setLast(''); }}>Send it back</button></p></>}
      </section>}

      <div className="hand-dual">
        <Wall h={{ ...h, holder: at.name }} screens={screens} />
        <section className="card hand-talk" aria-label="Conversation">
          <div className="thread" ref={thread} tabIndex={0}>
            {posts.map((p) => (
              <div key={p.id} className={`bubble ${p.author_id === me ? 'mine' : ''}`}>
                <div className="hand-by"><b>{people.find((x) => x.id === p.author_id)?.name || 'A member'}</b> <em>{people.find((x) => x.id === p.author_id)?.title}</em> <span className="muted">{when(p.created_at)}</span></div>
                {p.body && <div style={{ whiteSpace: 'pre-wrap' }}><Linkify text={p.body} /></div>}
                {p.kind === 'voice' && urls[p.file_path] && <audio controls preload="none" src={urls[p.file_path]} />}
                {p.kind === 'consult' && <a className="btn sm" href="/meetings">Open Meetings</a>}
                {p.kind === 'mockup' && <span className="row-actions">
                  {(p.url || urls[p.file_path]) && <a className="btn ghost sm" href={p.url || urls[p.file_path]} target="_blank" rel="noopener noreferrer">Open</a>}
                  {(p.author_id === me || canMove) && <button type="button" className="btn ghost sm" disabled={busy} onClick={() => run(() => supabase.rpc('ho_screen', { p_post: p.id, p_on: !p.on_screen }))}>{p.on_screen ? 'Take off the screens' : 'Put on the screens'}</button>}</span>}
              </div>
            ))}
          </div>
          <textarea rows={2} maxLength={600} aria-label="Write to everyone on this" value={text} onChange={(e) => setText(e.target.value)} placeholder="Keep it short" />
          <div className="row-actions"><button type="button" className="btn" disabled={busy || !text.trim()} onClick={say}>Send</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => file.current.click()}>Add a mockup</button><button type="button" className="btn ghost" onClick={() => open('link')}>Add a link</button></div>
          <input ref={file} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { const l = [...e.target.files]; e.target.value = ''; if (l.length) shareFiles(l); }} />
          {panel === 'link' && <div><label htmlFor="ho-link">Link to an example, video or design</label><input id="ho-link" type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" /><p><button type="button" className="btn sm" disabled={busy || !/^https:\/\/\S+\.\S+/.test(link.trim())} onClick={shareLink}>Put it on the screens</button></p></div>}
          <VoiceNote onSend={voice} busy={busy} />
          {msg && <p role={msg.ok ? 'status' : 'alert'} className={msg.ok ? 'success' : 'error'}>{msg.t}</p>}
        </section>
      </div>

      <section className="card">
        <h2>Your part</h2>
        <div className="chips">
          {!done && <button type="button" disabled={busy} onClick={() => rpc('ho_review', { p_decision: 'approved', p_by: null, p_note: null }, 'Approved.')}>Approve</button>}
          {!done && <Tab k="changes">Ask for a change</Tab>}{!done && <Tab k="time">I need more time</Tab>}
          {!done && !canMove && <button type="button" disabled={busy} onClick={() => rpc('ho_help', {}, 'They know you want to help.')}>Work on it with us</button>}
          <Tab k="consult">Book a consulting session</Tab>
          {develops && !waiting && !done && <Tab k="move">Update progress</Tab>}
          {!done && develops && <Tab k="ai">Give it to AI</Tab>}
        </div>
        {panel === 'changes' && <div><label htmlFor="ho-ch">What should change?</label><input id="ho-ch" maxLength={400} value={more.note} onChange={(e) => setMore({ ...more, note: e.target.value })} />
          <p><button type="button" className="btn" disabled={busy || !more.note.trim()} onClick={async () => { if (await rpc('ho_review', { p_decision: 'changes', p_by: null, p_note: more.note }, 'Sent.')) { setPanel(''); setMore({ by: '', note: '' }); } }}>Send</button></p></div>}
        {panel === 'time' && <div><label htmlFor="ho-by">I will answer by</label><input id="ho-by" type="date" value={more.by} onChange={(e) => setMore({ ...more, by: e.target.value })} />
          <p><button type="button" className="btn" disabled={busy || !more.by} onClick={async () => { if (await rpc('ho_review', { p_decision: 'more_time', p_by: more.by, p_note: null }, 'Take your time. We will remind you that day.')) setPanel(''); }}>Give me until then</button></p></div>}
        {panel === 'consult' && <div><div className="fields"><div><label htmlFor="ho-when">Day and time</label><input id="ho-when" type="datetime-local" value={meet.when} onChange={(e) => setMeet({ ...meet, when: e.target.value })} /></div>
          <div><label htmlFor="ho-min">How long</label><select id="ho-min" value={meet.minutes} onChange={(e) => setMeet({ ...meet, minutes: Number(e.target.value) })}>{[15, 30, 45, 60].map((n) => <option key={n} value={n}>{n} minutes</option>)}</select></div></div>
          <label htmlFor="ho-mn">What it is about</label><input id="ho-mn" maxLength={300} value={meet.note} onChange={(e) => setMeet({ ...meet, note: e.target.value })} />
          <p><button type="button" className="btn" disabled={busy || !meet.when} onClick={async () => { if (await rpc('ho_consult', { p_when: new Date(meet.when).toISOString(), p_minutes: meet.minutes, p_note: meet.note }, 'Requested. It is in Meetings.')) setPanel(''); }}>Request the session</button></p></div>}
        {panel === 'move' && <div><label htmlFor="ho-p">{mv.progress}% done</label><input id="ho-p" type="range" min="0" max="100" step="5" value={mv.progress} onChange={(e) => setMv({ ...mv, progress: Number(e.target.value) })} />
          <label htmlFor="ho-n">Next move</label><input id="ho-n" maxLength={MAX} value={mv.next} onChange={(e) => setMv({ ...mv, next: e.target.value })} placeholder={h.next_move} />
          <div className="fields hand-colors"><div><label htmlFor="ho-s">Status</label><select id="ho-s" value={mv.status} onChange={(e) => setMv({ ...mv, status: e.target.value })}><option value="active">In motion</option><option value="review">Ready for review</option><option value="final">Send for final approval</option></select></div>
            <div><label htmlFor="ho-ca">Brand color</label><input id="ho-ca" type="color" value={mv.a} onChange={(e) => setMv({ ...mv, a: e.target.value })} /></div><div><label htmlFor="ho-cb">Second color</label><input id="ho-cb" type="color" value={mv.b} onChange={(e) => setMv({ ...mv, b: e.target.value })} /></div></div>
          <p><button type="button" className="btn" disabled={busy} onClick={async () => { if (await rpc('ho_progress', { p_progress: mv.progress, p_next: mv.next, p_status: mv.status, p_a: mv.a, p_b: mv.b }, 'Everyone can see it.')) { setMv({ ...mv, next: '' }); setPanel(''); } }}>Save progress</button></p></div>}
        {panel === 'ai' && <div><p>Open Claude with this brief, then bring the result back here as a mockup or link.</p><pre className="hand-brief">{about}</pre>
          <p className="row-actions"><a className="btn" href={`https://claude.ai/new?q=${encodeURIComponent(`${about}\n\nDo the next move. Focus on process and progress. Keep it short.`)}`} target="_blank" rel="noopener noreferrer">Open Claude</a>
            <button type="button" className="btn ghost" onClick={() => navigator.clipboard.writeText(about).then(() => setMsg({ ok: true, t: 'Copied.' }), () => setMsg({ t: 'Select the text above and copy it.' }))}>Copy the brief</button></p></div>}
      </section>

      {team && <section className="card">
        <h2>Fiverr</h2>
        <p>Hiring a designer for this? Work through CVN’s Fiverr, then note the freelancer here so the next person can pick it up.</p>
        {hires.map((x) => <div key={x.id} className="file-row"><div><b>{x.freelancer}</b>{x.job ? ` · ${x.job}` : ''}<div className="muted">With {people.find((p) => p.id === x.added_by)?.name || 'the CVN team'}</div></div>
          <div className="row-actions">{x.url && <a className="btn ghost sm" href={x.url} target="_blank" rel="noopener noreferrer">Open</a>}<select aria-label={`Status for ${x.freelancer}`} value={x.status} disabled={busy} onChange={(e) => rpc('ho_freelancer', { p_row: x.id, p_name: null, p_job: null, p_url: null, p_status: e.target.value })}>{Object.entries(HIRE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div></div>)}
        <p className="row-actions"><a className="btn" href={FIVERR} target="_blank" rel="noopener noreferrer">Open Fiverr</a>{!done && <button type="button" className="btn ghost" aria-expanded={panel === 'hire'} onClick={() => open('hire')}>Add a freelancer</button>}</p>
        {panel === 'hire' && <div><div className="fields"><div><label htmlFor="ho-fn">Freelancer</label><input id="ho-fn" maxLength={80} value={hire.name} onChange={(e) => setHire({ ...hire, name: e.target.value })} placeholder="Their Fiverr name" /></div>
          <div><label htmlFor="ho-fj">Job</label><input id="ho-fj" maxLength={200} value={hire.job} onChange={(e) => setHire({ ...hire, job: e.target.value })} placeholder="e.g. Logo" /></div></div>
          <label htmlFor="ho-fu">Fiverr link (optional)</label><input id="ho-fu" type="url" value={hire.url} onChange={(e) => setHire({ ...hire, url: e.target.value })} placeholder="https://www.fiverr.com/" />
          <p><button type="button" className="btn" disabled={busy || !hire.name.trim()} onClick={async () => {
            if (hire.url.trim() && !/^https:\/\/([a-z0-9-]+\.)*fiverr\.com(\/|$)/.test(hire.url.trim())) return setMsg({ t: 'Use a link that starts with https://www.fiverr.com/' });
            if (await rpc('ho_freelancer', { p_row: null, p_name: hire.name, p_job: hire.job, p_url: hire.url, p_status: null }, 'Added.')) { setHire({ name: '', job: '', url: '' }); setPanel(''); }
          }}>Save</button></p></div>}
      </section>}

      <section className="card">
        <h2>Who is on it</h2>
        <ul className="hand-people">{people.map((p) => <li key={p.id}><span className="who-plate"><b>{p.name}</b><em>{p.title}</em></span><span className="muted">{p.id === h.holder_id ? 'Has it now' : p.id === h.created_by ? 'Started it' : p.role === 'helper' ? 'Working with us' : p.role === 'cc' ? 'Copied in' : p.role ? 'Reviewer' : 'On it'}</span>
          {p.decision && (p.decision !== 'none' || p.role === 'reviewer') && <span className={`pill ${{ approved: 'ok', changes: 'bad', more_time: 'wait' }[p.decision] || 'lock'}`}>{DECISION[p.decision]}{p.review_by ? ` until ${day(p.review_by)}` : ''}</span>}</li>)}</ul>
        {h.cc_emails?.length > 0 && (canMove || h.created_by === me) && <p className="hand-cc">Not in the portal yet: {h.cc_emails.join(', ')} <a className="btn sm" href={`mailto:${h.cc_emails.map(encodeURIComponent).join(',')}?subject=${encodeURIComponent(`${h.title}: handed over to ${at.name}`)}&body=${encodeURIComponent(`${about}\n\nReply with your thoughts, or join us: ${site}/register`)}`}>Email them</a></p>}
      </section>
    </div>
  );
}
