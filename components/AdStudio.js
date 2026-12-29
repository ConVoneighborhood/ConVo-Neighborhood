'use client';
// Ad Studio: draws CVN ads with the member's own referral code, right on their device. Nothing is uploaded.
// - Picture: one frame, saved as a PNG.
// - Video: the same ad in motion, recorded from the canvas (MP4 where the browser can, WebM otherwise). No voice is added.
// - My story: the member's own words about something they really used.
// - My clip: the member's own video inside the branded frame, with its own sound.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ADS, SIZES, EXPERIENCES, DISCLOSURE, adLink } from '@/lib/ads';

const INK = '#2f2219', ORANGE = '#ec6d36', GOLD = '#f3c548', CREAM = '#fff4e6';
const LOOKS = [[ORANGE, '#f0844f', '#fff'], [GOLD, '#f7d677', INK], [CREAM, '#fde3cd', INK]];
const pics = {};
const pic = (src) => (pics[src] ??= new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));

function lines(c, text, max) {
  const out = []; let row = '';
  for (const w of text.split(/\s+/)) { const t = row ? `${row} ${w}` : w; if (c.measureText(t).width > max && row) { out.push(row); row = w; } else row = t; }
  return row ? [...out, row] : out;
}
// Writes text centered in a box, as large as it fits.
function fit(c, text, x, y, w, h, { font = 'Bangers', weight = '', max = 400, color = INK, gap = 1.04 } = {}) {
  let size = max, rows;
  for (; size > 14; size *= 0.94) {
    c.font = `${weight} ${size}px ${font}, "Arial Black", Arial, sans-serif`;
    rows = lines(c, text, w);
    if (rows.length * size * gap <= h && rows.every((r) => c.measureText(r).width <= w)) break;
  }
  c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
  rows.forEach((r, i) => c.fillText(r, x + w / 2, y + h / 2 + (i - (rows.length - 1) / 2) * size * gap));
}
function box(c, x, y, w, h, r, fill, line = 0) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); } }
function place(c, img, x, y, w, h, contain) {
  const iw = img.videoWidth || img.naturalWidth, ih = img.videoHeight || img.naturalHeight; if (!iw) return;
  const k = contain ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
  c.save(); if (!contain) { c.beginPath(); c.roundRect(x, y, w, h, Math.min(w, h) * 0.06); c.clip(); }
  c.drawImage(img, x + (w - iw * k) / 2, y + (h - ih * k) / 2, iw * k, ih * k); c.restore();
}
function backdrop(c, W, H, look, t) {
  c.fillStyle = look[0]; c.fillRect(0, 0, W, H);
  c.fillStyle = look[1]; const R = W + H;
  for (let i = 0; i < 12; i++) { const a = t * 0.06 + (i * Math.PI) / 6; c.beginPath(); c.moveTo(W / 2, H * 0.42); c.arc(W / 2, H * 0.42, R, a, a + Math.PI / 12); c.fill(); }
  const b = H * 0.03;
  [INK, '#c8501f', ORANGE, GOLD, CREAM].forEach((col, i) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += W / 24) c.lineTo(x, H - b * (4.2 - i * 0.85) + Math.sin(x / (W / 6) + t * 0.8) * b * 0.35);
    c.lineTo(W, H); c.fill();
  });
}

// One frame. `t` is seconds into the video; `still` draws the finished picture.
function draw(c, W, H, a, t, still) {
  const { ad, code, price, coin, photo, clip, story } = a;
  const tall = H > W, wide = W > H, u = Math.min(W, H), pad = u * 0.06, n = ad.scenes.length;
  const step = 2.4, endAt = clip ? clip.duration : n * step;
  const end = still || t >= endAt, s = Math.min(n - 1, Math.floor(t / step));
  const k = still ? 1 : Math.min(1, ((end ? t - endAt : t - s * step) / 0.35));
  const look = LOOKS[end ? 0 : s % LOOKS.length];
  backdrop(c, W, H, look, still ? 0 : t);
  // Always on screen: the disclosure and the coin.
  c.font = `700 ${u * 0.024}px "Open Sans", Arial, sans-serif`; const dw = c.measureText(DISCLOSURE).width + pad * 0.7;
  box(c, pad * 0.6, pad * 0.6, dw, u * 0.046, u * 0.023, INK); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(DISCLOSURE, pad * 0.6 + dw / 2, pad * 0.6 + u * 0.024);
  if (coin) { const z = u * 0.12; c.drawImage(coin, W - z - pad * 0.5, pad * 0.4, z, z); }
  const top = pad + u * 0.1, bottom = H * 0.86;
  c.save(); const pop = 0.86 + 0.14 * (1 - (1 - k) ** 3); c.translate(W / 2, H / 2); c.scale(pop, pop); c.translate(-W / 2, -H / 2); c.globalAlpha = Math.max(0.05, k);
  if (!end) {
    if (clip) {
      box(c, pad, top, W - pad * 2, (bottom - top) * 0.84, u * 0.04, INK); place(c, clip.el, pad + u * 0.012, top + u * 0.012, W - pad * 2 - u * 0.024, (bottom - top) * 0.84 - u * 0.024);
      box(c, pad, bottom - (bottom - top) * 0.13, W - pad * 2, (bottom - top) * 0.13, u * 0.03, GOLD, u * 0.006);
      fit(c, `My code: ${code}`, pad * 1.5, bottom - (bottom - top) * 0.12, W - pad * 3, (bottom - top) * 0.11, { max: u * 0.09 });
    } else {
      const show = photo && (wide || s === 0 || tall);
      const area = show ? (wide ? [pad, top, W * 0.4, bottom - top] : [pad * 1.5, top, W - pad * 3, (bottom - top) * 0.46]) : null;
      if (area) place(c, photo, ...area, ad.fit === 'contain');
      const tx = area && wide ? W * 0.4 + pad * 2 : pad * 1.3, ty = area && !wide ? top + (bottom - top) * 0.5 : top;
      fit(c, ad.scenes[s], tx, ty, W - tx - pad * 1.3, bottom - ty, { max: u * 0.2, color: look[2] });
    }
  } else {
    const L = wide ? [W * 0.42 + pad, top, W * 0.58 - pad * 2, bottom - top] : [pad, top, W - pad * 2, bottom - top];
    let y = L[1]; const h = L[3];
    if (photo) { if (wide) place(c, photo, pad, top, W * 0.4, h, ad.fit === 'contain'); else { place(c, photo, pad * 2, y, W - pad * 4, h * (tall ? 0.36 : 0.3), ad.fit === 'contain'); y += h * (tall ? 0.39 : 0.32); } }
    const left = L[1] + h - y, head = story ? 0.42 : price ? 0.3 : 0.46;
    fit(c, still ? ad.still || ad.scenes[0] : ad.cta, L[0], y, L[2], left * head, { max: u * (story ? 0.085 : 0.13), color: '#fff' }); y += left * (head + 0.02);
    if (price) { box(c, L[0], y, L[2], left * 0.27, u * 0.03, GOLD, u * 0.007);
      fit(c, price.big, L[0] + pad * 0.4, y + left * 0.015, L[2] - pad * 0.8, left * (price.small ? 0.115 : 0.24), { max: u * 0.11 });
      if (price.small) fit(c, price.small, L[0] + pad * 0.4, y + left * 0.135, L[2] - pad * 0.8, left * 0.125, { font: '"Open Sans"', weight: '700', max: u * 0.036, gap: 1.15 });
      y += left * 0.3; }
    const rest = L[1] + h - y;
    fit(c, still ? ad.cta : 'Use my code', L[0], y, L[2], rest * 0.26, { max: u * 0.065, color: '#fff' });
    box(c, L[0], y + rest * 0.29, L[2], rest * 0.42, u * 0.04, '#fff', u * 0.007); fit(c, still ? `Code: ${code}` : code, L[0] + pad * 0.4, y + rest * 0.31, L[2] - pad * 0.8, rest * 0.38, { font: 'Roboto', weight: '900', max: u * 0.09, color: '#b5461a' });
    fit(c, 'convoneighborhood.com', L[0], y + rest * 0.75, L[2], rest * 0.2, { font: 'Roboto', weight: '900', max: u * 0.045, color: '#fff' });
  }
  c.restore();
}

const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
// H.264 first: every phone and app plays it.
const KINDS = ['video/mp4;codecs=avc1.64002A,mp4a.40.2', 'video/mp4;codecs=avc1.4D402A,mp4a.40.2', 'video/mp4;codecs=avc1.42E02A,mp4a.40.2', 'video/mp4;codecs=avc1.64002A,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

export default function AdStudio({ code, prices }) {
  const [id, setId] = useState(ADS[0].id);
  const [size, setSize] = useState('square');
  const [words, setWords] = useState('');
  const [used, setUsed] = useState(EXPERIENCES[0]);
  const [mine, setMine] = useState(false);
  const [clip, setClip] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const canvas = useRef(null), stop = useRef(false);
  const own = id === 'story' || id === 'clip';
  const ad = useMemo(() => (id === 'story'
    ? { id, scenes: [words.trim() ? `“${words.trim()}”` : 'Your own words go here', `I used them for: ${used}`], cta: 'Ask me about it', path: '/services/', image: null }
    : id === 'clip' ? { id, scenes: ['Hear it from me'], cta: 'Start your conversation', path: '/services/', image: null } : ADS.find((x) => x.id === id)), [id, words, used]);
  const price = useMemo(() => { try { return ad.price?.(prices) || null; } catch { return null; } }, [ad, prices]);
  const shown = code || 'your-code-here';
  const link = adLink(ad.path, shown);
  const [W, H] = SIZES[size].slice(1);
  const caption = `${ad.id === 'story' && words.trim() ? words.trim() : ad.scenes.join(' ')}${price ? ` ${price.big}${price.small ? ` (${price.small})` : ''}.` : ''} Use my code ${shown}: ${link} #ad (I earn a reward if you buy with my code)`;
  const parts = async () => ({ ad, code: shown, price, story: id === 'story', clip: id === 'clip' ? clip : null, coin: await pic('/images/cvn-coin-256.png'), photo: ad.image ? await pic(ad.image) : null });
  const fonts = () => Promise.all(['80px Bangers', '900 80px Roboto', '700 40px "Open Sans"'].map((f) => document.fonts.load(f).catch(() => {})));

  // The moving preview (a still picture for people who prefer less motion).
  useEffect(() => {
    if (busy) return; let on = true, raf;
    (async () => {
      await fonts(); const a = await parts(); if (!on || !canvas.current) return;
      const c = canvas.current.getContext('2d'); const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (a.clip) return draw(c, W, H, a, 1, false);
      if (calm) return draw(c, W, H, a, 0, true);
      const len = ad.scenes.length * 2.4 + 4, t0 = performance.now();
      const tick = () => { if (!on) return; draw(c, W, H, a, ((performance.now() - t0) / 1000) % len, false); raf = requestAnimationFrame(tick); };
      tick();
    })();
    return () => { on = false; cancelAnimationFrame(raf); };
  }, [ad, price, W, H, shown, clip, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = !!code && (!own || mine) && (id !== 'story' || words.trim().length > 7) && (id !== 'clip' || clip);
  const name = `cvn-ad-${id}-${size}-${shown}`;

  async function picture() {
    await fonts(); const el = document.createElement('canvas'); el.width = W; el.height = H;
    draw(el.getContext('2d'), W, H, { ...(await parts()), clip: null }, 0, true);
    el.toBlob((b) => { save(b, `${name}.png`); setMsg('Picture saved. Copy the caption to go with it.'); }, 'image/png');
  }
  async function video() {
    const kind = KINDS.find((x) => window.MediaRecorder?.isTypeSupported(x));
    if (!kind || !HTMLCanvasElement.prototype.captureStream) return setMsg('This browser cannot make videos. Try Chrome, Edge or Safari, or save the picture.');
    setBusy(true); setMsg('Making your video. Keep this page open until it is done.'); stop.current = false;
    try {
      await fonts(); const a = await parts(); const c = canvas.current.getContext('2d');
      const len = (a.clip ? a.clip.duration : ad.scenes.length * 2.4) + 4;
      const stream = canvas.current.captureStream(30);
      if (a.clip) {
        // One sound source per clip: a browser only lets a video be connected once.
        a.clip.ctx ??= new AudioContext(); await a.clip.ctx.resume();
        a.clip.src ??= a.clip.ctx.createMediaElementSource(a.clip.el);
        const out = a.clip.ctx.createMediaStreamDestination(); a.clip.src.connect(out);
        a.clip.el.currentTime = 0; await a.clip.el.play(); out.stream.getAudioTracks().forEach((x) => stream.addTrack(x));
      }
      const rec = new MediaRecorder(stream, { mimeType: kind, videoBitsPerSecond: 6e6 }); const bits = [];
      rec.ondataavailable = (e) => e.data.size && bits.push(e.data);
      const done = new Promise((ok) => { rec.onstop = ok; });
      rec.start(500); const t0 = performance.now();
      await new Promise((ok) => { const tick = () => { const t = (performance.now() - t0) / 1000; draw(c, W, H, a, t, false); if (t >= len || stop.current) ok(); else requestAnimationFrame(tick); }; tick(); });
      rec.stop(); await done; a.clip?.el.pause();
      if (stop.current) setMsg('Stopped.');
      else { const mp4 = kind.startsWith('video/mp4'); save(new Blob(bits, { type: kind.split(';')[0] }), `${name}.${mp4 ? 'mp4' : 'webm'}`); setMsg(`Video saved. ${mp4 ? '' : 'It is a WebM file, which some apps do not take. Chrome, Edge or Safari can make an MP4. '}Add your own voice or a sound inside TikTok, Instagram or CapCut.`); }
    } catch { setMsg('The video did not finish. Keep this page in front while it records, then try again.'); }
    setBusy(false);
  }
  function pickClip(e) {
    const f = e.target.files?.[0]; if (!f) return; setClip(null); setMsg('');
    const el = document.createElement('video'); el.playsInline = true; el.preload = 'auto'; el.src = URL.createObjectURL(f);
    el.onloadeddata = () => (!isFinite(el.duration) || el.duration > 60 ? setMsg('Please choose a clip of 60 seconds or less.') : setClip({ el, duration: el.duration, name: f.name }));
    el.onerror = () => setMsg('This browser cannot open that clip. Try an MP4.');
  }
  const copy = async (text, ok) => { try { await navigator.clipboard.writeText(text); setMsg(ok); } catch { setMsg('Copy did not work. Press and hold the text to copy it.'); } };

  return (
    <div className="studio">
      <section className="card">
        <h2>1. Pick an ad</h2>
        <div className="chips" role="group" aria-label="Ads">
          {[...ADS, { id: 'story', name: '✍ My own story' }, { id: 'clip', name: '🎥 My own video' }].map((x) => <button key={x.id} type="button" disabled={busy} aria-pressed={id === x.id} onClick={() => { setId(x.id); setMsg(''); }}>{x.name}</button>)}
        </div>
        {own && (
          <div className="own">
            {id === 'story' && <>
              <label>What did we help you with?<select value={used} onChange={(e) => setUsed(e.target.value)}>{EXPERIENCES.map((x) => <option key={x}>{x}</option>)}</select></label>
              <label>What happened, in your words ({140 - words.length} letters left)<textarea rows={3} maxLength={140} value={words} onChange={(e) => setWords(e.target.value)} placeholder="They fixed my logo and my mother finally stopped asking about it." /></label>
            </>}
            {id === 'clip' && <label>Your video (60 seconds or less; it stays on your device)<input type="file" accept="video/*" onChange={pickClip} />{clip && <small className="muted">{clip.name} is ready.</small>}</label>}
            <label className="rel-check"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> This is my real experience, and everyone in it said yes.</label>
          </div>
        )}
        <h2>2. Pick a shape</h2>
        <div className="chips" role="group" aria-label="Shape">{Object.entries(SIZES).map(([k, [t]]) => <button key={k} type="button" disabled={busy} aria-pressed={size === k} onClick={() => setSize(k)}>{t}</button>)}</div>
        <h2>3. Take it with you</h2>
        <div className="row-actions">
          <button type="button" className="btn" disabled={!ready || busy} onClick={video}>{busy ? 'Recording…' : 'Make the video'}</button>
          {id !== 'clip' && <button type="button" className="btn ghost" disabled={!ready || busy} onClick={picture}>Save the picture</button>}
          {busy && <button type="button" className="btn ghost" onClick={() => { stop.current = true; }}>Stop</button>}
        </div>
        {!code && <p className="error">Get your referral code first, then these buttons turn on.</p>}
        {code && !ready && <p className="muted">{id === 'clip' && !clip ? 'Choose your video and tick the box.' : id === 'story' && words.trim().length < 8 ? 'Write a few words and tick the box.' : 'Tick the box to turn the buttons on.'}</p>}
        <p role="status" className="muted">{msg}</p>
        <label>Caption to post with it<textarea readOnly rows={4} value={caption} /></label>
        <button type="button" className="btn ghost sm" disabled={!code} onClick={() => copy(caption, 'Caption copied.')}>Copy the caption</button>
        {ad.say && <details className="say"><summary><b>🎬 Film it yourself: what to say</b></summary><ol>{ad.say.map((x) => <li key={x}>{x}</li>)}</ol><p className="muted">{ad.film} Change the words so they are true for you.</p></details>}
      </section>
      <div className="studio-view"><canvas ref={canvas} width={W} height={H} role="img" aria-label={`Ad preview: ${ad.scenes.join(' ')}`} /></div>
    </div>
  );
}
