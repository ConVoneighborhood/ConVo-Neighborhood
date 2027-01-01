'use client';
// A real book: a cover you open, two pages side by side (one on a phone), and one leaf turning at a time.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { clean } from '@/lib/epub';

const Flow = memo(function Flow({ html, n, w, h, size }) {
  return <div className="pb-flow" style={{ width: w, height: h, columnWidth: w, columnGap: 40, fontSize: size, transform: `translateX(${-n * (w + 40)}px)` }} dangerouslySetInnerHTML={{ __html: html }} />;
});
export default function PageBook({ id, title, author, color = '#7b2d26', html }) {
  const safe = useMemo(() => clean(html), [html]);
  const box = useRef(null), measure = useRef(null), touch = useRef(null), timer = useRef(0);
  const [dim, setDim] = useState(null);
  const [size, setSize] = useState(16);
  const [total, setTotal] = useState(1);
  const [chapters, setChapters] = useState([]);
  const [at, setAt] = useState(0);
  const [opened, setOpened] = useState(false);
  const [turn, setTurn] = useState(null); // { dir, go }
  const key = `cvn-book-${id}`;
  useEffect(() => {
    const fit = () => {
      const r = box.current.getBoundingClientRect(), two = r.width >= 720;
      const ph = Math.max(300, r.height), pw = Math.min(two ? r.width / 2 : r.width, ph * 0.74);
      setDim({ two, pw: Math.floor(pw), ph: Math.floor(ph), w: Math.floor(pw - (two ? 76 : 48)), h: Math.floor(ph - 84) });
    };
    fit(); const o = new ResizeObserver(fit); o.observe(box.current); return () => o.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!dim || !measure.current) return;
    const el = measure.current, step = dim.w + 40, count = Math.max(1, Math.round((el.scrollWidth + 40) / step)), left = el.getBoundingClientRect().left;
    const list = [...el.querySelectorAll('h1,h2')].map((x) => ({ name: x.textContent.trim(), p: Math.round((x.getBoundingClientRect().left - left) / step) })).filter((x) => x.name && x.name.length < 90);
    setTotal(count); setChapters(list);
    let saved = 0; try { saved = Number(localStorage.getItem(key)) || 0; } catch {}
    const p = Math.min(count - 1, Math.round(saved * count)); setAt(dim.two ? p - (p % 2) : p);
  }, [dim, size, safe, key]);
  const jump = dim?.two ? 2 : 1;
  const settle = useCallback((p) => { setAt(p); setTurn(null); try { localStorage.setItem(key, String(p / total)); } catch {} }, [key, total]);
  const go = useCallback((dir) => {
    if (!dim || turn) return;
    const p = at + dir * jump;
    if (dir < 0 && p < 0) { setOpened(false); return; }
    if (p >= total) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return settle(p);
    setTurn({ dir, on: false }); requestAnimationFrame(() => requestAnimationFrame(() => setTurn({ dir, on: true })));
    clearTimeout(timer.current); timer.current = setTimeout(() => settle(p), 720);
  }, [at, dim, jump, settle, total, turn]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    const k = (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return; if (e.key === 'ArrowRight') { if (opened) go(1); else setOpened(true); } if (e.key === 'ArrowLeft' && opened) go(-1); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [go, opened]);
  const Page = ({ n, side, hide }) => (
    <div className={`pb-page ${side}`} style={{ width: dim.pw, height: dim.ph }} aria-hidden={hide || undefined}>
      {n >= 0 && n < total && <><div className="pb-text" style={{ width: dim.w, height: dim.h }}><Flow html={safe} n={n} w={dim.w} h={dim.h} size={size} /></div><span className="pb-num">{n + 1}</span></>}
    </div>
  );
  const two = dim?.two, d = turn?.dir;
  // What lies flat underneath while the leaf is in the air.
  const leftN = two ? (d === -1 ? at - 2 : at) : null, rightN = two ? (d === 1 ? at + 3 : at + 1) : d === 1 ? at + 1 : at;
  const leaf = turn && (two ? (d === 1 ? [at + 1, at + 2] : [at - 1, at]) : d === 1 ? [at, -1] : [at - 1, -1]);
  const turned = turn && (d === 1 ? turn.on : !turn.on);
  return (
    <div className="pb">
      <div className="pb-stage" ref={box} onTouchStart={(e) => { touch.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const x = e.changedTouches[0].clientX - (touch.current ?? 0); if (Math.abs(x) > 45) { if (!opened) setOpened(true); else go(x < 0 ? 1 : -1); } }}>
        {dim && <div className="pb-measure" aria-hidden="true"><div ref={measure} className="pb-flow" style={{ width: dim.w, height: dim.h, columnWidth: dim.w, columnGap: 40, fontSize: size }} dangerouslySetInnerHTML={{ __html: safe }} /></div>}
        {dim && !opened && (
          <button type="button" className="pb-cover" style={{ '--c': color, width: dim.pw, height: dim.ph }} onClick={() => setOpened(true)}>
            <b>{title}</b><i>{author}</i><span>{at > 0 ? `Keep reading from page ${at + 1}` : 'Open the book'}</span>
          </button>
        )}
        {dim && opened && (
          <div className={`pb-book ${two ? 'two' : 'one'}`} style={{ '--c': color, width: dim.pw * (two ? 2 : 1), height: dim.ph }}>
            {two && <Page n={leftN} side="left" />}
            <Page n={rightN} side="right" />
            {turn && <div className={`pb-leaf ${turned ? 'over' : ''}`} style={{ width: dim.pw, height: dim.ph }}><div className="pb-face"><Page n={leaf[0]} side="right" hide /></div><div className="pb-face back"><Page n={leaf[1]} side="left" hide /></div></div>}
            <button type="button" className="pb-edge prev" aria-label="Turn back a page" onClick={() => go(-1)} /><button type="button" className="pb-edge next" aria-label="Turn the page" onClick={() => go(1)} />
          </div>
        )}
      </div>
      <div className="pb-bar">
        <button type="button" className="btn ghost sm" disabled={!opened} onClick={() => go(-1)}>Back</button>
        <span role="status">{opened ? (two && at + 1 < total ? `Pages ${at + 1} and ${at + 2} of ${total}` : `Page ${at + 1} of ${total}`) : `${total} pages`}</span>
        <button type="button" className="btn sm" disabled={opened && at + jump >= total} onClick={() => (opened ? go(1) : setOpened(true))}>{opened ? 'Turn the page' : 'Open'}</button>
        {chapters.length > 1 && <select aria-label="Go to a chapter" value="" onChange={(e) => { const p = Number(e.target.value); setOpened(true); settle(two ? p - (p % 2) : p); }}><option value="">Chapters</option>{chapters.map((c, i) => <option key={i} value={c.p}>{c.name}</option>)}</select>}
        <span className="pb-size"><button type="button" aria-label="Smaller words" disabled={size <= 13} onClick={() => setSize(size - 1)}>A−</button><button type="button" aria-label="Bigger words" disabled={size >= 24} onClick={() => setSize(size + 1)}>A+</button></span>
      </div>
    </div>
  );
}
