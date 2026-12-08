'use client';
// Tabs of boards, each opened in a frame, with full screen and open-in-new-tab.
import { useRef, useState } from 'react';

export default function BoardStation({ boards }) {
  const [i, setI] = useState(0);
  const frame = useRef(null);
  const b = boards[i];
  return (
    <div>
      <div className="station-tabs" role="tablist" aria-label="Boards">
        {boards.map((x, n) => (
          <button key={n} type="button" role="tab" aria-selected={n === i} onClick={() => setI(n)}>{x.name}</button>
        ))}
      </div>
      <div className="station-bar">
        <strong>{b.name}</strong>
        <span className="row-actions">
          <button type="button" className="btn ghost" onClick={() => frame.current?.requestFullscreen?.()}>Full screen</button>
          <a className="btn ghost" href={b.url} target="_blank" rel="noopener noreferrer">Open in new tab</a>
        </span>
      </div>
      <div className="station-frame" ref={frame}>
        <iframe key={b.url} src={b.url} title={b.name} loading="lazy" allow="fullscreen; clipboard-read; clipboard-write; camera; microphone; display-capture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </div>
      <p className="muted" style={{ fontSize: '.85rem' }}>A board that stays blank does not allow framing. Use “Open in new tab”, or ask the Owner to use the board’s embed link.</p>
    </div>
  );
}
