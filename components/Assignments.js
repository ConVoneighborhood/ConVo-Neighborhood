'use client';
// The Assignments feed: news-style cards that roll on their own, and a workstation to drag them into.
// Dragging uses pointer events, so it works with a mouse, a finger or a pen. Every drag also has a button.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { AREAS, MADE_BY } from '@/lib/workParts';
import { day } from '@/lib/projects';
import { label } from '@/lib/roles';
import Linkify from '@/components/Linkify';

const REPEAT = { once: 'One time', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };
const key = (x) => `${x.source}:${x.id}`;
const plural = (n) => `${n} assignment${n === 1 ? '' : 's'}`;

function useAct() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function act(fn, ok) {
    setBusy(true); setMsg('');
    const { data, error } = await fn(supabase);
    setBusy(false);
    if (error) { setMsg(error.message); return false; }
    setMsg(typeof ok === 'function' ? ok(data) : ok || ''); router.refresh(); return true;
  }
  return { act, busy, msg, router };
}

const Meta = ({ x }) => (
  <p className="as-meta">
    <span className="pill">{x.area}{x.part ? ` · ${x.part}` : ''}</span>
    {x.repeat !== 'once' && <span className="pill wait">{REPEAT[x.repeat]}</span>}
    {x.due_date && <span className="muted">Due {day(x.due_date)}</span>}
  </p>
);

export default function AssignmentBoard({ feed, mine, team }) {
  const { act, busy, msg, router } = useAct();
  const [area, setArea] = useState('all');
  const [picked, setPicked] = useState(new Set());
  const [drag, setDrag] = useState(null); // { keys, x, y, over, title }
  const [rolling, setRolling] = useState(true);
  const [landed, setLanded] = useState(false);
  const win = useRef(null), drop = useRef(null), dock = useRef(null), start = useRef(null), hold = useRef(false), dragRef = useRef(null);
  const areas = [...new Set(feed.map((x) => x.area))].sort();
  const shown = feed.filter((x) => area === 'all' || x.area === area);
  const open = mine.filter((x) => !x.done_at), done = mine.filter((x) => x.done_at);

  // New assignments appear without reloading.
  useEffect(() => {
    if (!team) return undefined;
    const t = setInterval(() => { if (!document.hidden && !dragRef.current) router.refresh(); }, 30000);
    return () => clearInterval(t);
  }, [team]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setRolling(false); }, []);
  // The feed rolls slowly by itself and waits while someone is pointing at it, reading with the keyboard or dragging.
  useEffect(() => {
    if (!rolling) return undefined;
    let id, last = 0, pos = null;
    const step = (t) => {
      const el = win.current;
      if (el && !hold.current && !dragRef.current && el.scrollHeight > el.clientHeight + 4) {
        if (pos === null || Math.abs(pos - el.scrollTop) > 2) pos = el.scrollTop;
        pos += Math.min(50, t - last) * 0.022;
        if (pos >= el.scrollHeight - el.clientHeight - 1) pos = 0;
        el.scrollTop = pos;
      } else pos = null;
      last = t; id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [rolling]);

  const byKey = Object.fromEntries(feed.map((x) => [key(x), x]));
  async function take(keys) {
    const items = keys.map((k) => byKey[k]).filter(Boolean).map((x) => ({ source: x.source, id: x.id }));
    if (!items.length) return;
    const ok = await act((s) => s.rpc('assign_take', { p_items: items }), (n) => (n === items.length ? `${plural(n)} in your workstation.` : `${n} of ${items.length} added. Someone else got the rest first.`));
    if (ok) { setPicked(new Set()); setLanded(true); setTimeout(() => setLanded(false), 700); }
  }
  const pick = (k) => setPicked((p) => { const n = new Set(p); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  // On a phone the drop zone is a dock at the bottom of the screen, shown while dragging.
  const overDrop = (x, y) => [drop.current, dock.current].some((el) => { const r = el?.getBoundingClientRect(); return !!r && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; });
  function down(e, x) {
    if (busy || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('button:not(.as-grip), a, input, label, summary')) return;
    if (e.pointerType !== 'mouse' && !e.target.closest('.as-grip')) return; // a finger on the card scrolls; the grip drags
    start.current = { x: e.clientX, y: e.clientY, item: x, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    if (!dragRef.current && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
    const k = key(s.item);
    const keys = picked.has(k) ? [...picked] : [k];
    dragRef.current = { keys, x: e.clientX, y: e.clientY, over: overDrop(e.clientX, e.clientY), title: s.item.title };
    setDrag(dragRef.current);
  }
  function up(e) {
    const d = dragRef.current;
    start.current = null; dragRef.current = null; setDrag(null);
    if (d && e.type === 'pointerup' && overDrop(e.clientX, e.clientY)) take(d.keys);
  }

  const allPicked = shown.length > 0 && shown.every((x) => picked.has(key(x)));
  return (
    <div className={`as-board${drag ? ' dragging' : ''}${team ? '' : ' solo'}`}>
      {team && (
        <section className="card as-feed" aria-labelledby="as-feed-t">
          <div className="as-head"><h2 id="as-feed-t">📰 The feed <span className="muted">{shown.length} open</span></h2>
            <button type="button" className="btn ghost sm" aria-pressed={!rolling} onClick={() => setRolling(!rolling)}>{rolling ? '⏸ Pause' : '▶ Roll'}</button></div>
          <div className="as-tools">
            <select aria-label="Kind of work" value={area} onChange={(e) => { setArea(e.target.value); setPicked(new Set()); }}><option value="all">Every kind of work</option>{areas.map((a) => <option key={a}>{a}</option>)}</select>
            {shown.length > 0 && <button type="button" className="btn ghost sm" onClick={() => setPicked(allPicked ? new Set() : new Set(shown.map(key)))}>{allPicked ? 'Clear' : 'Select all'}</button>}
            {picked.size > 0 && <button type="button" className="btn sm" disabled={busy} onClick={() => take([...picked])}>Take {picked.size}</button>}
          </div>
          <div className="as-window" ref={win} onPointerEnter={() => { hold.current = true; }} onPointerLeave={() => { hold.current = false; }} onFocus={() => { hold.current = true; }} onBlur={() => { hold.current = false; }}>
            {!shown.length && <p className="muted">Nothing open right now. New assignments show up here by themselves.</p>}
            {shown.map((x) => {
              const k = key(x);
              return (
                <article key={k} className={`as-card${picked.has(k) ? ' picked' : ''}${drag?.keys.includes(k) ? ' lifted' : ''}`} onPointerDown={(e) => down(e, x)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                  <span className="as-grip" aria-hidden="true">⠿</span>
                  <div className="as-body">
                    <Meta x={x} />
                    <h3>{x.title}</h3>
                    {x.context && <p className="muted as-ctx">{x.context}</p>}
                    {(x.detail || x.link) && <details><summary>Read more</summary>{x.detail && <p style={{ whiteSpace: 'pre-wrap' }}><Linkify text={x.detail} /></p>}{x.link && <p><a href={x.link} target={x.link.startsWith('/') ? undefined : '_blank'} rel="noopener noreferrer">Open the link</a></p>}</details>}
                    <p className="row-actions as-row">
                      <button type="button" className="btn sm" disabled={busy} aria-label={`Take: ${x.title}`} onClick={() => take([k])}>Take it</button>
                      <label className="as-pick"><input type="checkbox" checked={picked.has(k)} onChange={() => pick(k)} aria-label={`Select: ${x.title}`} /> Select</label>
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section ref={drop} className={`card as-drop${drag?.over ? ' over' : ''}${landed ? ' landed' : ''}`} aria-labelledby="as-mine-t">
        <h2 id="as-mine-t">🎒 Your workstation <span className="muted">{open.length} to do{done.length ? ` · ${done.length} done` : ''}</span></h2>
        {msg && <p role="status" className="as-msg">{msg}</p>}
        {drag && <p className="as-here">{drag.over ? `Let go to take ${plural(drag.keys.length)}` : 'Drop here'}</p>}
        {!mine.length && !drag && <div className="as-empty">{team ? 'Drag assignments here from the feed.' : 'Nothing for you right now.'}</div>}
        {[...open, ...done].map((x) => (
          <div key={key(x)} className={`as-mine${x.done_at ? ' is-done' : ''}`}>
            <input type="checkbox" checked={!!x.done_at} disabled={busy || (x.waiting && !x.done_at)} aria-label={`Done: ${x.title}`} onChange={(e) => act((s) => s.rpc('assign_done', { p_source: x.source, p_id: x.id, p_done: e.target.checked }), e.target.checked ? 'Nice work. Marked done.' : '')} />
            <div className="as-body">
              <Meta x={x} />
              <b>{x.title}</b>
              {x.context && <p className="muted as-ctx">{x.context}{x.made_by ? ` · ${MADE_BY[x.made_by]}` : ''}</p>}
              {x.waiting && !x.done_at && <p className="muted as-ctx">Waiting for the lead to confirm what the client wants.</p>}
              {!x.waiting && x.brief && <p className="as-ctx"><b>What the client wants:</b> {x.brief}</p>}
              {x.detail && <p className="as-ctx" style={{ whiteSpace: 'pre-wrap' }}><Linkify text={x.detail} /></p>}
              {!x.done_at && <p className="row-actions as-row">
                {x.link && <a className="btn sm" href={x.link} target={x.link.startsWith('/') ? undefined : '_blank'} rel="noopener noreferrer">Open</a>}
                {team && <button type="button" className="btn ghost sm" disabled={busy} aria-label={`Put back: ${x.title}`} onClick={() => act((s) => s.rpc('assign_release', { p_source: x.source, p_id: x.id }), 'Back in the feed.')}>Put back</button>}
              </p>}
            </div>
          </div>
        ))}
      </section>
      {drag && createPortal(<>
        <div ref={dock} className={`as-dock${drag.over ? ' over' : ''}`}>🎒 {drag.over ? `Let go to take ${plural(drag.keys.length)}` : 'Drop here: your workstation'}</div>
        <div className="as-ghost" style={{ transform: `translate(${drag.x + 12}px, ${drag.y + 8}px) rotate(-2deg)` }}>{drag.keys.length > 1 ? plural(drag.keys.length) : drag.title}</div>
      </>, document.body)}
    </div>
  );
}

const BLANK = { title: '', detail: '', area: '', repeat: 'once', due: '', link: '' };
export function AssignmentDesk({ people, taken }) {
  const { act, busy, msg } = useAct();
  const [f, setF] = useState(BLANK);
  const [to, setTo] = useState([]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const link = f.link.trim();
  const kinds = [...new Set([...Object.keys(AREAS), ...Object.values(AREAS).flatMap((a) => Object.keys(a)), 'Business plans', 'Marketing', 'Books', 'Events'])];
  return (
    <>
      <form className="card" onSubmit={async (e) => {
        e.preventDefault();
        if (await act((s) => s.rpc('assign_post', { p_title: f.title, p_detail: f.detail, p_area: f.area, p_repeat: to.length ? 'once' : f.repeat, p_due: f.due || null, p_link: link || null, p_people: to }), to.length ? 'Sent to them, with a notification.' : 'Posted to the feed.')) { setF({ ...BLANK, area: f.area }); setTo([]); }
      }}>
        <h2>Post an assignment</h2>
        <label htmlFor="as-t">What needs doing</label><input id="as-t" value={f.title} onChange={set('title')} maxLength={160} required placeholder="e.g. Write three captions for the holiday table" />
        <details className="as-more"><summary>Details, repeat, due date and who it is for</summary>
          <label htmlFor="as-d">Details</label><textarea id="as-d" rows={3} value={f.detail} onChange={set('detail')} />
          <div className="fields">
            <div><label htmlFor="as-a">Kind of work</label><input id="as-a" list="as-kinds" value={f.area} onChange={set('area')} placeholder="General" /><datalist id="as-kinds">{kinds.map((k) => <option key={k} value={k} />)}</datalist></div>
            <div><label htmlFor="as-r">How often</label><select id="as-r" value={to.length ? 'once' : f.repeat} disabled={to.length > 0} onChange={set('repeat')}>{Object.entries(REPEAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div><label htmlFor="as-u">Due</label><input id="as-u" type="date" value={f.due} onChange={set('due')} /></div>
          </div>
          <label htmlFor="as-l">Link</label><input id="as-l" value={f.link} onChange={set('link')} placeholder="https://…" pattern="(https://|/).*" title="Start with https://" />
          <label htmlFor="as-p">Who it is for</label>
          <select id="as-p" value="" onChange={(e) => e.target.value && setTo([...new Set([...to, e.target.value])])}><option value="">{to.length ? 'Add another person…' : 'Anyone: post to the feed'}</option>{people.filter((p) => !to.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.professional_name} · {label(p.account_type)}</option>)}</select>
          {to.length > 0 && <p className="row-actions">{to.map((id) => <button key={id} type="button" className="btn ghost sm" onClick={() => setTo(to.filter((x) => x !== id))}>{people.find((p) => p.id === id)?.professional_name} ✕</button>)}</p>}
        </details>
        <p><button className="btn" disabled={busy || !f.title.trim()}>{to.length ? `Send to ${to.length === 1 ? 'them' : `${to.length} people`}` : 'Post to the feed'}</button></p>
        {msg && <p role="status" className="muted">{msg}</p>}
      </form>
      {taken.length > 0 && (
        <details className="card"><summary><b>Who has what</b> · {taken.filter((x) => !x.done_at).length} in progress</summary>
          {taken.map((x) => <div key={key(x)} className="file-row"><div><b>{x.title}</b><div className="muted">{x.who} · {x.area}{x.context ? ` · ${x.context}` : ''}{x.due_date ? ` · due ${day(x.due_date)}` : ''}</div></div><span className={`pill ${x.done_at ? 'ok' : 'wait'}`}>{x.done_at ? 'Done' : 'Working on it'}</span></div>)}
        </details>
      )}
    </>
  );
}
