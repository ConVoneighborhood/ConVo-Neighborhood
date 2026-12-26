'use client';
// A shared dry erase board. Strokes and sticky notes appear on everyone's screen as they are made, and stay until erased.
import { useCallback, useEffect, useRef, useState } from 'react';

const W = 1600, H = 1000;
const PENS = [['#1d1812', 'Black'], ['#c62828', 'Red'], ['#1565c0', 'Blue'], ['#2e7d32', 'Green'], ['#e8701a', 'Orange']];
const NOTES = ['#ffe58a', '#ffc9a3', '#c9ecc5', '#c5e1ff'];
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
const path = (p) => { let d = `M${p[0]} ${p[1]}`; if (p.length === 2) return `${d}l.1 0`; for (let i = 2; i < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`; return d; };

export default function LiveBoard({ supabase, roomId, meId, isHost, bus }) {
  const [items, setItems] = useState([]);
  const [ghost, setGhost] = useState({}); // other people's strokes while they are still drawing
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState(PENS[0][0]);
  const [size, setSize] = useState(6);
  const [cur, setCur] = useState(null);
  const [err, setErr] = useState('');
  const box = useRef(null), curRef = useRef(null), last = useRef(0), drag = useRef(null), saveT = useRef({});

  const load = useCallback(async () => {
    let all = [];
    for (let from = 0; from < 10000; from += 1000) {
      const { data, error } = await supabase.from('cafe_board').select('id,kind,data,created_by').eq('room_id', roomId).order('created_at').range(from, from + 999);
      if (error) { setErr('The board could not load. Refresh the page.'); return; }
      all = all.concat(data); if (data.length < 1000) break;
    }
    setItems(all);
  }, [supabase, roomId]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    bus.current.board = (m) => {
      if (m.op === 'live') return setGhost((g) => ({ ...g, [m.item.id]: m.item.data }));
      if (m.op === 'add') { setGhost((g) => { const n = { ...g }; delete n[m.item.id]; return n; }); return setItems((l) => (l.some((x) => x.id === m.item.id) ? l : [...l, m.item])); }
      if (m.op === 'set') return setItems((l) => l.map((x) => (x.id === m.item.id ? { ...x, data: m.item.data } : x)));
      if (m.op === 'del') return setItems((l) => l.filter((x) => x.id !== m.id));
      if (m.op === 'clear') { setItems([]); setGhost({}); }
    };
    bus.current.reload = load; // catch up after a dropped connection
  }, [bus, load]);
  const tell = (m) => bus.current.sendBoard?.(m);
  const at = (e) => { const r = box.current.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * W), Math.round(((e.clientY - r.top) / r.height) * H)]; };

  async function add(item) {
    setItems((l) => [...l, item]); tell({ op: 'add', item });
    const { error } = await supabase.from('cafe_board').insert({ id: item.id, room_id: roomId, kind: item.kind, data: item.data, created_by: meId });
    if (error) { setErr('That did not save. Check your connection.'); setItems((l) => l.filter((x) => x.id !== item.id)); tell({ op: 'del', id: item.id }); } else setErr('');
  }
  async function remove(id) {
    const old = items.find((x) => x.id === id);
    setItems((l) => l.filter((x) => x.id !== id)); tell({ op: 'del', id });
    const { error } = await supabase.from('cafe_board').delete().eq('id', id);
    if (error && old) { setItems((l) => [...l, old]); tell({ op: 'add', item: old }); setErr('That did not erase. Try again.'); }
  }
  function change(id, data) {
    setItems((l) => l.map((x) => (x.id === id ? { ...x, data } : x))); tell({ op: 'set', item: { id, data } });
    clearTimeout(saveT.current[id]);
    saveT.current[id] = setTimeout(async () => { const { error } = await supabase.from('cafe_board').update({ data }).eq('id', id); setErr(error ? 'That did not save. Check your connection.' : ''); }, 500);
  }
  async function clear() {
    if (!window.confirm('Wipe the whole board for everyone? This cannot be undone.')) return;
    const { error } = await supabase.from('cafe_board').delete().eq('room_id', roomId);
    if (error) return setErr('The board was not wiped. Try again.');
    setItems([]); tell({ op: 'clear' });
  }
  function down(e) {
    if (e.button > 0) return;
    const [x, y] = at(e);
    if (tool === 'note') { add({ id: uid(), kind: 'note', created_by: meId, data: { x: Math.min(x, W - 260), y: Math.min(y, H - 200), t: '', c: NOTES[items.length % NOTES.length] } }); setTool('pen'); return; }
    if (tool !== 'pen') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    curRef.current = { id: uid(), data: { c: color, w: size, p: [x, y] } }; setCur(curRef.current.data);
  }
  function move(e) {
    const c = curRef.current; if (!c) return;
    const p = c.data.p;
    for (const ev of e.nativeEvent.getCoalescedEvents?.() || [e]) { const [x, y] = at(ev); if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) > 3) p.push(x, y); }
    setCur({ ...c.data });
    if (p.length > 4000) return up();
    if (Date.now() - last.current > 120 && p.length < 1200) { last.current = Date.now(); tell({ op: 'live', item: { id: c.id, data: c.data } }); }
  }
  function up() { const c = curRef.current; if (!c) return; curRef.current = null; setCur(null); add({ id: c.id, kind: 'stroke', created_by: meId, data: c.data }); }
  const mine = [...items].reverse().find((x) => x.created_by === meId);
  const line = (k, d, extra) => <path key={k} d={path(d.p)} stroke={d.c} strokeWidth={d.w} fill="none" strokeLinecap="round" strokeLinejoin="round" {...extra} />;
  return (
    <section className="board" aria-label="Live board">
      <div className="board-tools" role="toolbar" aria-label="Board tools">
        {PENS.map(([c, n]) => <button key={c} type="button" className="pen" style={{ background: c }} aria-label={`${n} marker`} aria-pressed={tool === 'pen' && color === c} onClick={() => { setTool('pen'); setColor(c); }} />)}
        <button type="button" onClick={() => setSize(size === 6 ? 14 : 6)}>{size === 6 ? 'Thin' : 'Thick'}</button>
        <button type="button" aria-pressed={tool === 'erase'} onClick={() => setTool(tool === 'erase' ? 'pen' : 'erase')}>Eraser</button>
        <button type="button" aria-pressed={tool === 'note'} onClick={() => setTool('note')}>Sticky note</button>
        <button type="button" disabled={!mine} onClick={() => mine && remove(mine.id)}>Undo</button>
        {isHost && <button type="button" onClick={clear}>Wipe board</button>}
      </div>
      {tool === 'erase' && <p className="muted">Tap a line or note to erase it.</p>}
      {tool === 'note' && <p className="muted">Tap the board where you want the note.</p>}
      {err && <p role="alert" className="error">{err}</p>}
      <div className={`board-face tool-${tool}`} ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {items.filter((x) => x.kind === 'stroke').map((x) => (
            <g key={x.id}>{line('l', x.data)}{tool === 'erase' && line('hit', { ...x.data, c: 'transparent', w: 44 }, { pointerEvents: 'stroke', onPointerDown: (e) => { e.stopPropagation(); remove(x.id); }, onPointerEnter: (e) => { if (e.buttons) remove(x.id); } })}</g>
          ))}
          {Object.entries(ghost).map(([k, d]) => line(k, d, { opacity: 0.75 }))}
          {cur && line('cur', cur)}
        </svg>
        {items.filter((x) => x.kind === 'note').map((x) => (
          <div key={x.id} className="note" style={{ left: `${(x.data.x / W) * 100}%`, top: `${(x.data.y / H) * 100}%`, background: x.data.c }}
            onPointerDown={(e) => { e.stopPropagation(); if (tool === 'erase') remove(x.id); }}>
            <div className="note-grip" onPointerDown={(e) => { if (tool === 'erase') return; e.currentTarget.setPointerCapture(e.pointerId); const [px, py] = at(e); drag.current = { id: x.id, dx: px - x.data.x, dy: py - x.data.y }; }}
              onPointerMove={(e) => { const d = drag.current; if (!d || d.id !== x.id) return; e.stopPropagation(); const [px, py] = at(e); change(x.id, { ...x.data, x: Math.max(0, Math.min(W - 120, px - d.dx)), y: Math.max(0, Math.min(H - 80, py - d.dy)) }); }}
              onPointerUp={() => { drag.current = null; }} aria-hidden="true">⠿</div>
            <textarea value={x.data.t} maxLength={600} aria-label="Sticky note" placeholder="Write here" onChange={(e) => change(x.id, { ...x.data, t: e.target.value })} />
          </div>
        ))}
        {!items.length && !cur && <p className="board-empty">Pick a marker and start writing. Everyone in the room sees it.</p>}
      </div>
    </section>
  );
}
