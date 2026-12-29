'use client';
// The release feed: cards drift from top to bottom, over and over. It stops on hover, on keyboard focus and with the
// Pause button, and becomes an ordinary scrolling list for people who ask their device for less motion.
import { useState } from 'react';
import { when } from '@/lib/releases';

function Item({ r }) {
  const w = when(r);
  return (
    <li className="feed-item">
      {r.image_url && <img src={r.image_url} alt="" width="64" height="64" loading="lazy" />}
      <div>
        <span className={`pill ${w.tone}`}>{w.text}</span>
        <b>{r.url ? <a href={r.url}>{r.name}</a> : r.name}</b>
        {r.blurb && <small>{r.blurb}</small>}
      </div>
    </li>
  );
}

export default function ReleaseFeed({ rows, title = 'What is opening in the Neighborhood', more = true }) {
  const [paused, setPaused] = useState(false);
  if (!rows?.length) return null;
  return (
    <section className="card feed" aria-label={title}>
      <div className="feed-top">
        <h2>{title}</h2>
        <span className="row-actions">
          <button type="button" className="btn ghost sm feed-pause" onClick={() => setPaused(!paused)}>{paused ? 'Play' : 'Pause'}</button>
          {more && <a className="btn sm" href="/releases">Full catalog</a>}
        </span>
      </div>
      <div className={`feed-window${paused ? ' paused' : ''}`}>
        <div className="feed-track" style={{ animationDuration: `${rows.length * 3.4}s` }}>
          <ul className="feed-copy" aria-hidden="true" inert>{rows.map((r) => <Item key={r.id} r={r} />)}</ul>
          <ul>{rows.map((r) => <Item key={r.id} r={r} />)}</ul>
        </div>
      </div>
    </section>
  );
}
