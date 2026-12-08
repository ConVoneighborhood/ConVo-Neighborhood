'use client';
// Idea Board: a Milanote-style canvas inside the workstation. Drop notes, links, images and to-do lists anywhere,
// drag them around, color them. Double-click empty space to add a note. Saved with the person's workstation.
import { useRef, useState } from 'react';

const COLORS = ['#fff8d8', '#fde0d1', '#e3f1df', '#dceaf8', '#efe3f7', '#ffffff'];
const uid = () => Math.random().toString(36).slice(2, 9);

export default function BoardTool({ board, onChange }) {
  const cards = board?.cards || [];
  const wrap = useRef(null);
  const [sel, setSel] = useState(null);
  const save = (next) => onChange({ ...(board || {}), cards: next });
  const patch = (id, p) => save(cards.map((c) => (c.id === id ? { ...c, ...p } : c)));
  const top = () => Math.max(0, ...cards.map((c) => c.z || 0)) + 1;

  function add(type, at) {
    const el = wrap.current;
    const x = at ? at.x : (el?.scrollLeft || 0) + 40 + (cards.length % 6) * 24;
    const y = at ? at.y : (el?.scrollTop || 0) + 40 + (cards.length % 6) * 24;
    const base = { id: uid(), type, x, y, w: type === 'image' ? 260 : 220, color: COLORS[cards.length % COLORS.length], z: top() };
    const extra = type === 'note' ? { text: '' } : type === 'link' ? { title: '', url: '' } : type === 'image' ? { url: '', caption: '' } : { title: 'To do', items: [] };
    save([...cards, { ...base, ...extra }]);
    setSel(base.id);
  }

  function drag(e, c) {
    if (e.target.closest('textarea, input, button, a')) return;
    e.preventDefault();
    setSel(c.id);
    const sx = e.clientX, sy = e.clientY, ox = c.x, oy = c.y;
    let moved = { x: ox, y: oy };
    const z = top();
    const card = e.currentTarget;
    card.style.zIndex = z;
    const move = (ev) => { moved = { x: Math.max(0, ox + ev.clientX - sx), y: Math.max(0, oy + ev.clientY - sy) }; card.style.left = moved.x + 'px'; card.style.top = moved.y + 'px'; };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); patch(c.id, { ...moved, z }); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  return (
    <div className="board">
      <div className="board-tools">
        <button onClick={() => add('note')}>🗒️ Note</button>
        <button onClick={() => add('link')}>🔗 Link</button>
        <button onClick={() => add('image')}>🖼️ Image</button>
        <button onClick={() => add('todo')}>☑️ To-do</button>
        <span className="muted">Double-click the board to add a note · drag cards anywhere</span>
      </div>
      <div className="board-canvas" ref={wrap}
        onDoubleClick={(e) => { if (e.target !== e.currentTarget.firstChild) return; const r = e.currentTarget.getBoundingClientRect(); add('note', { x: e.clientX - r.left + e.currentTarget.scrollLeft - 20, y: e.clientY - r.top + e.currentTarget.scrollTop - 20 }); }}>
        <div className="board-space">
          {cards.map((c) => (
            <div key={c.id} className={`board-card ${sel === c.id ? 'sel' : ''}`} style={{ left: c.x, top: c.y, width: c.w, zIndex: c.z, background: c.color }} onPointerDown={(e) => drag(e, c)}>
              <div className="board-grip" aria-hidden="true">⋮⋮</div>
              {c.type === 'note' && <textarea value={c.text} placeholder="Write an idea…" onChange={(e) => patch(c.id, { text: e.target.value })} rows={4} />}
              {c.type === 'link' && (
                <>
                  <input value={c.title} placeholder="Title" onChange={(e) => patch(c.id, { title: e.target.value })} />
                  <input value={c.url} placeholder="https://…" onChange={(e) => patch(c.id, { url: e.target.value })} />
                  {/^https?:\/\//.test(c.url) && <a href={c.url} target="_blank" rel="noopener noreferrer" className="board-open">Open ↗</a>}
                </>
              )}
              {c.type === 'image' && (
                <>
                  {/^https?:\/\//.test(c.url) ? <img src={c.url} alt={c.caption || ''} draggable={false} /> : <input value={c.url} placeholder="Paste an image address" onChange={(e) => patch(c.id, { url: e.target.value })} />}
                  <input value={c.caption} placeholder="Caption" onChange={(e) => patch(c.id, { caption: e.target.value })} />
                </>
              )}
              {c.type === 'todo' && (
                <>
                  <input className="board-title" value={c.title} onChange={(e) => patch(c.id, { title: e.target.value })} />
                  {c.items.map((it, i) => (
                    <label key={i} className="board-item">
                      <input type="checkbox" checked={it.done} onChange={() => patch(c.id, { items: c.items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })} />
                      <input value={it.text} onChange={(e) => patch(c.id, { items: c.items.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} style={{ textDecoration: it.done ? 'line-through' : 'none' }} />
                    </label>
                  ))}
                  <button className="ws-mini" onClick={() => patch(c.id, { items: [...c.items, { text: '', done: false }] })}>＋ Item</button>
                </>
              )}
              {sel === c.id && (
                <div className="board-card-tools">
                  {COLORS.map((k) => <button key={k} className="board-swatch" style={{ background: k }} onClick={() => patch(c.id, { color: k })} aria-label="Card color" />)}
                  <button className="ws-mini" onClick={() => patch(c.id, { w: c.w >= 380 ? 180 : c.w + 80 })}>↔</button>
                  <button className="ws-mini danger" onClick={() => { save(cards.filter((x) => x.id !== c.id)); setSel(null); }}>Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
