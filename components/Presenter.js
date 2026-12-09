'use client';
import { useEffect, useRef, useState } from 'react';

// Shows a presented file (photo, screenshot, PDF, video or document) large for everyone in the call.
export function PresentView({ supabase, pres, mine, onIndex, onStop, onAdd }) {
  const [urls, setUrls] = useState({});
  const box = useRef(null);
  const items = pres?.items || [];
  const i = Math.min(pres?.index || 0, Math.max(items.length - 1, 0));
  const item = items[i];

  useEffect(() => {
    const need = items.map((x) => x.path).filter((p) => !urls[p]);
    if (!need.length) return;
    supabase.storage.from('cvn-files').createSignedUrls(need, 3600).then(({ data }) => {
      if (data) setUrls((u) => ({ ...u, ...Object.fromEntries(data.filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl])) }));
    });
  }, [items.map((x) => x.path).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) return null;
  const url = urls[item.path];
  const t = item.type || '';
  const full = () => { const el = box.current; if (!el) return; if (document.fullscreenElement) document.exitFullscreen?.(); else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); };

  return (
    <div className="present">
      <div ref={box} className="present-stage" onDoubleClick={full}>
        {!url ? <div className="present-wait">Loading {item.name}…</div>
          : t.startsWith('image/') ? <img src={url} alt={item.name} />
            : t === 'application/pdf' ? <iframe src={url} title={item.name} />
              : t.startsWith('video/') ? <video src={url} controls playsInline />
                : (
                  <div className="present-doc">
                    <div style={{ fontSize: '3rem' }}>📄</div>
                    <b>{item.name}</b>
                    <p>This file type opens in its own app.</p>
                    <a className="btn" href={url} target="_blank" rel="noopener noreferrer">Open {item.name}</a>
                  </div>
                )}
        <span className="tile-name">📎 {pres.byName}{mine ? ' (you)' : ''} is presenting · {item.name}{items.length > 1 ? ` · ${i + 1} of ${items.length}` : ''}</span>
        {url && <button className="tile-full" onClick={full} aria-label="Full screen" title="Full screen">⛶</button>}
      </div>
      <div className="present-bar">
        {url && <a className="btn ghost sm" href={url} target="_blank" rel="noopener noreferrer">Open in new tab</a>}
        {mine && items.length > 1 && <>
          <button className="btn sm" disabled={i === 0} onClick={() => onIndex(i - 1)}>◀ Back</button>
          <button className="btn sm" disabled={i === items.length - 1} onClick={() => onIndex(i + 1)}>Next ▶</button>
        </>}
        {mine && <button className="btn ghost sm" onClick={onAdd}>+ Add more</button>}
        {mine && <button className="btn red sm" onClick={onStop}>⏹ Stop presenting</button>}
      </div>
    </div>
  );
}

const MAX = 25 * 1024 * 1024;
export const ACCEPT = 'image/*,application/pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,video/mp4,video/quicktime';
const safe = (n) => n.normalize('NFKD').replace(/[^\w.\-]+/g, '_').slice(-80);

// Uploads files to the private CVN bucket under a folder (meet/<id> or chat/<id>).
export async function uploadFiles(supabase, folder, files) {
  const out = [];
  for (const f of files) {
    if (f.size > MAX) throw new Error(`${f.name} is larger than 25 MB.`);
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe(f.name)}`;
    const { error } = await supabase.storage.from('cvn-files').upload(path, f, { contentType: f.type || 'application/octet-stream', upsert: false });
    if (error) throw new Error(error.message.includes('mime') ? `${f.name}: this file type can’t be shared.` : error.message);
    out.push({ path, name: f.name, type: f.type || '', size: f.size });
  }
  return out;
}
