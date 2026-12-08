'use client';
// The Virtual Workstation: two screens side by side, with movable, resizable windows. Every window is either an
// <iframe> (portal pages, embeddable platforms, your own links), a launch card for platforms that block iframes,
// or a built-in tool. Each person designs their own layout; it is saved to their account.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { PLATFORMS, PORTAL_APPS, TOOLS, WALLPAPERS, DEFAULT_LAYOUT } from '@/lib/workstation';
import Lottie from '@/components/Lottie';
import VaultCover from '@/components/VaultCover';
import OwnerChecklist, { ChecklistGuide } from '@/components/OwnerChecklist';
import BoardTool from '@/components/BoardTool';

const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LS = 'cvn-workstation-layout';

function openBeside(app) {
  const w = Math.round(window.screen.availWidth / 2);
  const h = window.screen.availHeight;
  const win = window.open(app.url, `cvn-${app.key}`, `popup,width=${w},height=${h},left=${w},top=0`);
  if (!win) window.open(app.url, '_blank', 'noopener');
}

export default function Workstation({ me, master, allowed, initialLayout, saved: initialSaved, tasks, layoutTable }) {
  const supabase = useMemo(() => createClient(), []);
  const [layout, setLayout] = useState(() => ({ ...DEFAULT_LAYOUT(master), ...(initialLayout?.windows ? initialLayout : {}) }));
  const [saved, setSaved] = useState(initialSaved || []);
  const [dock, setDock] = useState(false);
  const [dockTo, setDockTo] = useState(0);
  const [status, setStatus] = useState('');
  const [dragging, setDragging] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const root = useRef(null);
  const screens = [useRef(null), useRef(null)];
  const first = useRef(true);

  // Every app this person can open.
  const apps = useMemo(() => {
    const list = {};
    PLATFORMS.forEach((p) => { list[p.key] = { ...p, kind: 'platform' }; });
    PORTAL_APPS.filter((a) => allowed[a.key]).forEach((a) => { list[a.key] = { ...a, kind: 'portal', embed: true }; });
    TOOLS.filter((t) => !t.master || master).forEach((t) => { list[t.key] = { ...t, kind: 'tool' }; });
    (layout.custom || []).forEach((c) => { list[c.key] = { ...c, kind: 'custom' }; });
    return list;
  }, [allowed, master, layout.custom]);

  // Save (debounced) to the account; fall back to this device if the table is not there yet.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    try { localStorage.setItem(LS, JSON.stringify(layout)); } catch {}
    if (!layoutTable) { setStatus('Saved on this device'); return; }
    setStatus('Saving…');
    const t = setTimeout(async () => {
      const { error } = await supabase.from('workstation_layouts').upsert({ user_id: me.id, layout, updated_at: new Date().toISOString() });
      setStatus(error ? 'Saved on this device only' : 'Saved');
    }, 800);
    return () => clearTimeout(t);
  }, [layout, layoutTable, me.id, supabase]);

  // No saved layout on the account yet: pick up one saved on this device.
  useEffect(() => {
    if (initialLayout?.windows) return;
    try { const b = JSON.parse(localStorage.getItem(LS) || 'null'); if (b?.windows) { setLayout((l) => ({ ...l, ...b })); } } catch {}
  }, []);

  useEffect(() => {
    const m = window.matchMedia('(max-width: 820px)');
    const f = () => setNarrow(m.matches);
    f(); m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);

  const set = (fn) => setLayout((l) => ({ ...l, ...fn(l) }));
  const topZ = () => Math.max(0, ...layout.windows.map((w) => w.z || 0)) + 1;
  const win = (id, p) => set((l) => ({ windows: l.windows.map((w) => (w.id === id ? { ...w, ...p } : w)) }));
  const focus = (id) => { const w = layout.windows.find((x) => x.id === id); if (w && w.z !== topZ() - 1) win(id, { z: topZ() }); };
  const close = (id) => set((l) => ({ windows: l.windows.filter((w) => w.id !== id) }));
  const screenCount = layout.mode === 'single' ? 1 : 2;

  function launch(key, screen = dockTo) {
    const n = layout.windows.filter((w) => w.screen === screen && !w.min).length;
    const a = apps[key];
    const small = a?.kind === 'platform' && !a.embed;
    set((l) => ({ windows: [...l.windows, { id: uid(), app: key, screen: Math.min(screen, screenCount - 1), x: 4 + (n % 5) * 4, y: 4 + (n % 5) * 5, w: small ? 46 : 70, h: small ? 74 : 80, z: topZ() }] }));
    setDock(false);
  }

  // Drag and resize with the pointer. Positions are % of the screen, so layouts survive window resizes.
  const startDrag = useCallback((e, w, mode) => {
    if (narrow || w.max) return;
    e.preventDefault();
    focus(w.id);
    const sc = screens[w.screen].current.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY, w: { ...w } };
    setDragging(true);
    const move = (ev) => {
      const dx = ((ev.clientX - start.x) / sc.width) * 100;
      const dy = ((ev.clientY - start.y) / sc.height) * 100;
      if (mode === 'move') win(w.id, { x: clamp(start.w.x + dx, -start.w.w + 10, 95), y: clamp(start.w.y + dy, 0, 92) });
      else win(w.id, { w: clamp(start.w.w + dx, 18, 100 - start.w.x), h: clamp(start.w.h + dy, 16, 100 - start.w.y) });
    };
    const up = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDragging(false);
      if (mode !== 'move' || screenCount < 2) return;
      // Dropped over the other screen: move the window there.
      const other = 1 - w.screen;
      const r = screens[other].current?.getBoundingClientRect();
      if (r && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
        win(w.id, { screen: other, x: clamp(((ev.clientX - r.left) / r.width) * 100 - 10, 0, 80), y: clamp(((ev.clientY - r.top) / r.height) * 100 - 3, 0, 85) });
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }, [narrow, layout.windows, screenCount]);

  function startSplit(e) {
    e.preventDefault();
    const r = root.current.querySelector('.ws-screens').getBoundingClientRect();
    setDragging(true);
    const move = (ev) => set(() => ({ split: clamp(((ev.clientX - r.left) / r.width) * 100, 25, 75) }));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); setDragging(false); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function addCustom(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    let url = String(f.get('url') || '').trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url) && !url.startsWith('/')) url = 'https://' + url;
    const key = 'c-' + uid();
    set((l) => ({ custom: [...(l.custom || []), { key, name: String(f.get('name') || '').trim() || url.replace(/^https?:\/\//, '').split('/')[0], url, icon: '🔗', color: '#715540', embed: true }] }));
    e.target.reset();
    setTimeout(() => launch(key), 0);
  }
  const removeCustom = (key) => set((l) => ({ custom: (l.custom || []).filter((c) => c.key !== key), windows: l.windows.filter((w) => w.app !== key) }));

  const fullScreen = () => { const el = root.current; if (document.fullscreenElement) document.exitFullscreen(); else el?.requestFullscreen?.().catch(() => {}); };
  const onSaved = (platform, on) => setSaved((s) => (on ? [...new Set([...s, platform])] : s.filter((x) => x !== platform)));

  function body(w) {
    const a = apps[w.app];
    if (!a) return <div className="ws-launch"><p className="muted">This app is no longer available.</p></div>;
    if (a.kind === 'tool') {
      if (a.key === 't-checklist') return <div className="ws-scroll"><OwnerChecklist initial={tasks} /></div>;
      if (a.key === 't-checklist-guide') return <div className="ws-scroll"><ChecklistGuide /></div>;
      if (a.key === 't-board') return <BoardTool board={layout.board} onChange={(b) => set(() => ({ board: b }))} />;
      if (a.key === 't-notes') return <textarea className="ws-notes" value={layout.notes || ''} placeholder="Jot it down. Your notes save with your workstation." onChange={(e) => set(() => ({ notes: e.target.value }))} />;
    }
    const embed = a.kind === 'platform' ? (w.tryEmbed ?? a.embed) : true;
    if (embed) {
      return (
        <div className="ws-framewrap">
          <iframe key={w.reload || 0} src={a.url} title={a.name} loading="lazy" referrerPolicy="strict-origin-when-cross-origin"
            allow="clipboard-read; clipboard-write; camera; microphone; fullscreen; display-capture" />
          {a.kind === 'platform' && w.vault && <div className="ws-vault-drawer"><VaultCover platform={a.key} name={a.name} saved={saved.includes(a.key)} onSaved={onSaved} canEdit={master} /></div>}
          {a.kind === 'platform' && <p className="ws-embed-note">Blank or refused? {a.name} may block being shown inside other sites. <button className="ws-link" onClick={() => win(w.id, { tryEmbed: false })}>Use the launch card</button></p>}
        </div>
      );
    }
    return (
      <div className="ws-launch ws-scroll">
        <div className="ws-launch-top">
          <span className="ws-app-icon big" style={{ background: a.color }}>{a.icon}</span>
          <div><h3>{a.name}</h3><p className="muted">{a.name} doesn’t allow other sites to show it inside a window, so it opens beside your portal like a second screen.</p></div>
        </div>
        <div className="row-actions">
          <button className="btn sm" onClick={() => openBeside(a)}>📺 Open beside</button>
          <a className="btn ghost sm" href={a.url} target="_blank" rel="noopener noreferrer">Open in a new tab</a>
          <button className="btn ghost sm" onClick={() => win(w.id, { tryEmbed: true })}>Try inside this window</button>
        </div>
        <h4 className="ws-sub">{a.name} login{master ? ' · you manage it for everyone' : ''}</h4>
        <VaultCover platform={a.key} name={a.name} saved={saved.includes(a.key)} onSaved={onSaved} canEdit={master} />
      </div>
    );
  }

  // Called as a function (not <Screen />) so windows and their iframes are not remounted on every change.
  function screenView(i) {
    const list = layout.windows.filter((w) => w.screen === i);
    const visible = list.filter((w) => !w.min);
    const wp = WALLPAPERS[layout.wallpapers?.[i]] || WALLPAPERS.groove;
    return (
      <div className="ws-screen-wrap">
        <div className="ws-bezel">
          <div className="ws-screen" ref={screens[i]} style={{ background: wp.css }}>
            {!visible.length && (
              <div className="ws-empty">
                <Lottie name="cvn-empty-screen" className="ws-empty-anim" />
                <p>Screen {i + 1} is free.</p>
                <button className="btn sm" onClick={() => { setDockTo(i); setDock(true); }}>＋ Open something here</button>
              </div>
            )}
            {visible.map((w) => {
              const a = apps[w.app] || { name: 'Missing app', icon: '❔', color: '#999' };
              const style = w.max ? { left: 0, top: 0, width: '100%', height: '100%', zIndex: 900 } : { left: `${w.x}%`, top: `${w.y}%`, width: `${w.w}%`, height: `${w.h}%`, zIndex: w.z };
              return (
                <section key={w.id} className={`ws-win ${w.max ? 'max' : ''}`} style={style} onPointerDown={() => focus(w.id)} aria-label={a.name}>
                  <header className="ws-titlebar" onPointerDown={(e) => e.target.closest('button') ? null : startDrag(e, w, 'move')} onDoubleClick={() => win(w.id, { max: !w.max })} style={{ '--app': a.color }}>
                    <span className="ws-app-icon" style={{ background: a.color }}>{a.icon}</span>
                    <b className="ws-title">{a.name}</b>
                    <span className="ws-actions">
                      {a.kind === 'platform' && (w.tryEmbed ?? a.embed) && <button title="Show my login" onClick={() => win(w.id, { vault: !w.vault })}>🔑</button>}
                      {(a.kind === 'platform' || a.kind === 'custom') && <button title="Open beside" onClick={() => openBeside(a)}>↗</button>}
                      {a.kind !== 'tool' && <button title="Reload" onClick={() => win(w.id, { reload: (w.reload || 0) + 1 })}>⟳</button>}
                      {screenCount > 1 && <button title={`Move to screen ${2 - i}`} onClick={() => win(w.id, { screen: 1 - i, z: topZ() })}>⇄</button>}
                      <button title="Minimize" onClick={() => win(w.id, { min: true })}>–</button>
                      <button title={w.max ? 'Restore' : 'Fill screen'} onClick={() => win(w.id, { max: !w.max })}>{w.max ? '❐' : '□'}</button>
                      <button title="Close" className="x" onClick={() => close(w.id)}>✕</button>
                    </span>
                  </header>
                  <div className="ws-winbody">{body(w)}</div>
                  {!w.max && <span className="ws-resize" onPointerDown={(e) => startDrag(e, w, 'size')} aria-hidden="true" />}
                </section>
              );
            })}
          </div>
          <div className="ws-taskbar">
            <span className="ws-screen-name">Screen {i + 1}</span>
            {list.map((w) => {
              const a = apps[w.app] || { name: '?', icon: '❔', color: '#999' };
              return <button key={w.id} className={`ws-task ${w.min ? 'min' : ''}`} onClick={() => win(w.id, { min: !w.min, z: topZ() })} title={a.name}><span style={{ background: a.color }}>{a.icon}</span>{a.name}</button>;
            })}
            <button className="ws-task add" onClick={() => { setDockTo(i); setDock(true); }}>＋</button>
            <select className="ws-wall" value={layout.wallpapers?.[i] || 'groove'} onChange={(e) => set((l) => { const wps = [...(l.wallpapers || ['groove', 'espresso'])]; wps[i] = e.target.value; return { wallpapers: wps }; })} aria-label={`Screen ${i + 1} wallpaper`}>
              {Object.entries(WALLPAPERS).map(([k, v]) => <option key={k} value={k}>🎨 {v.name}</option>)}
            </select>
          </div>
        </div>
        <div className="ws-stand" aria-hidden="true" />
      </div>
    );
  }

  const tile = (a) => (
    <button key={a.key} className="ws-tile" onClick={() => launch(a.key)} style={{ '--app': a.color }}>
      <span className="ws-app-icon" style={{ background: a.color }}>{a.icon}</span>
      <span>{a.name}</span>
      {a.kind === 'platform' && saved.includes(a.key) && <span className="ws-key" title="Login saved">🔑</span>}
    </button>
  );

  return (
    <div ref={root} className={`ws ${dragging ? 'ws-dragging' : ''} mode-${narrow ? 'stacked' : layout.mode}`}>
      <div className="ws-top">
        <Lottie name="cvn-workstation" className="ws-top-anim" />
        <div className="ws-top-text">
          <p className="ws-kicker">Virtual Workstation · {me.professional_name}</p>
          <h1>Your dual-screen desk</h1>
        </div>
        <div className="ws-controls">
          <div className="ws-seg" role="group" aria-label="Screens">
            {[['single', '▭ One'], ['dual', '▭▭ Two'], ['stacked', '☰ Stacked']].map(([k, v]) => (
              <button key={k} className={layout.mode === k ? 'on' : ''} onClick={() => set((l) => ({ mode: k, windows: k === 'single' ? l.windows.map((w) => ({ ...w, screen: 0 })) : l.windows }))}>{v}</button>
            ))}
          </div>
          <button className="btn sm" onClick={() => { setDockTo(0); setDock(true); }}>＋ Open app</button>
          <button className="btn ghost sm" onClick={fullScreen}>⛶ Full screen</button>
          <button className="btn ghost sm" onClick={() => { if (window.confirm('Reset your workstation to the starting layout?')) setLayout({ ...DEFAULT_LAYOUT(master), custom: layout.custom, notes: layout.notes, board: layout.board }); }}>Reset</button>
          <span className="ws-status">{status}</span>
        </div>
      </div>

      <div className="ws-screens" style={{ '--split': `${layout.split || 50}%` }}>
        {screenView(0)}
        {screenCount > 1 && <div className="ws-splitter" onPointerDown={startSplit} title="Drag to resize screens" />}
        {screenCount > 1 && screenView(1)}
      </div>

      {dock && (
        <div className="ws-dock-backdrop" onClick={() => setDock(false)}>
          <div className="ws-dock" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Open an app">
            <div className="ws-dock-head">
              <h2>Open an app</h2>
              {screenCount > 1 && <div className="ws-seg">{[0, 1].map((s) => <button key={s} className={dockTo === s ? 'on' : ''} onClick={() => setDockTo(s)}>Screen {s + 1}</button>)}</div>}
              <button className="ws-mini" onClick={() => setDock(false)}>Close</button>
            </div>
            <h4 className="ws-sub">Back Office Portal</h4>
            <div className="ws-tiles">{Object.values(apps).filter((a) => a.kind === 'platform').map(tile)}</div>
            <h4 className="ws-sub">Neighborhood Portal</h4>
            <div className="ws-tiles">{Object.values(apps).filter((a) => a.kind === 'portal').map(tile)}</div>
            <h4 className="ws-sub">Tools</h4>
            <div className="ws-tiles">{Object.values(apps).filter((a) => a.kind === 'tool').map(tile)}</div>
            <h4 className="ws-sub">My links</h4>
            <div className="ws-tiles">
              {Object.values(apps).filter((a) => a.kind === 'custom').map((a) => (
                <span key={a.key} className="ws-tile-wrap">{tile(a)}<button className="ws-mini danger" onClick={() => removeCustom(a.key)} aria-label={`Remove ${a.name}`}>✕</button></span>
              ))}
            </div>
            <form className="ws-addlink" onSubmit={addCustom}>
              <input name="name" placeholder="Name (optional)" />
              <input name="url" placeholder="Web address, e.g. docs.google.com/…" required />
              <button className="btn sm">Add as window</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
