// Records a meeting in one person's browser: everyone who approved is drawn on one picture and mixed into one sound.
// It uploads every few seconds, so closing the page loses seconds, not the meeting.
const W = 1280, H = 720, SLICE = 15000;
export const BUCKET = 'cvn-recordings';
export const partPath = (r, n) => `${r.id}/${String(n).padStart(5, '0')}.${r.mime === 'video/mp4' ? 'mp4' : 'webm'}`;

const pickMime = () => ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) => window.MediaRecorder?.isTypeSupported?.(m));
// 0 = cannot record, 1 = computer, 2 = phone or tablet (only when no computer is in the room).
export function recordRank() {
  if (typeof window === 'undefined' || !window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream || !pickMime()) return 0;
  return window.matchMedia?.('(pointer: coarse)').matches ? 2 : 1;
}

export async function startRecorder({ supabase, meetingId, getPeople, onError }) {
  const mime = pickMime(), type = mime.split(';')[0];
  const { data: id, error } = await supabase.rpc('rec_start', { p_meeting: meetingId, p_mime: type });
  if (error) throw new Error(error.message);
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const AC = window.AudioContext || window.webkitAudioContext;
  const audio = new AC(); audio.resume?.().catch(() => {});
  const out = audio.createMediaStreamDestination();
  const seen = new Map(); // key -> { video, stream, src, track }

  function sync(people) {
    const keys = new Set(people.map((p) => p.key));
    [...seen].forEach(([k, s]) => { if (!keys.has(k)) { s.src?.disconnect(); s.video.srcObject = null; seen.delete(k); } });
    people.forEach((p) => {
      let s = seen.get(p.key);
      if (!s) { s = { video: document.createElement('video') }; s.video.muted = true; s.video.playsInline = true; seen.set(p.key, s); }
      if (s.stream !== p.stream) { s.stream = p.stream; s.video.srcObject = p.stream || null; }
      if (p.stream && s.video.paused) s.video.play().catch(() => {});
      const t = (p.sound || p.stream)?.getAudioTracks()[0] || null;
      if (s.track !== t) { s.src?.disconnect(); s.src = null; s.track = t; if (t) { s.src = audio.createMediaStreamSource(new MediaStream([t])); s.src.connect(out); } }
    });
  }
  function box(p, x, y, w, h) {
    const v = seen.get(p.key)?.video;
    g.save(); g.beginPath(); g.rect(x + 3, y + 3, w - 6, h - 6); g.clip();
    g.fillStyle = '#2a1a0c'; g.fillRect(x, y, w, h);
    if (p.on && v?.videoWidth) {
      const k = p.screen ? Math.min(w / v.videoWidth, h / v.videoHeight) : Math.max(w / v.videoWidth, h / v.videoHeight);
      const dw = v.videoWidth * k, dh = v.videoHeight * k;
      g.drawImage(v, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    } else { g.fillStyle = '#EC6D36'; g.font = `700 ${Math.round(h / 3)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((p.name || '?')[0].toUpperCase(), x + w / 2, y + h / 2); }
    g.font = '600 20px sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    const tw = g.measureText(p.name).width + 20; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x + 10, y + h - 42, tw, 32); g.fillStyle = '#fff'; g.fillText(p.name, x + 20, y + h - 26);
    g.restore();
  }
  function draw() {
    const people = getPeople(); sync(people);
    g.fillStyle = '#120b05'; g.fillRect(0, 0, W, H);
    const big = people.find((p) => p.screen);
    if (big) {
      const rest = people.filter((p) => p !== big).slice(0, 5);
      box(big, 0, 0, rest.length ? W - 240 : W, H);
      rest.forEach((p, i) => box(p, W - 240, i * (H / 5), 240, H / 5));
    } else {
      const n = people.length || 1, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
      people.forEach((p, i) => box(p, (i % cols) * (W / cols), Math.floor(i / cols) * (H / rows), W / cols, H / rows));
    }
  }
  // A worker keeps time, because browsers slow down page timers while another tab is in front.
  const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),83)'], { type: 'text/javascript' }));
  const clock = new Worker(url); clock.onmessage = draw; draw();

  const stream = canvas.captureStream(12);
  out.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 600_000, audioBitsPerSecond: 48_000 });
  let no = 0, line = Promise.resolve(), drop = false, failed = false;
  rec.ondataavailable = ({ data }) => {
    if (drop || !data?.size) return;
    const n = no++;
    line = line.then(async () => {
      for (let i = 0; ; i++) {
        const { error: e } = await supabase.storage.from(BUCKET).upload(partPath({ id, mime: type }, n), data, { contentType: type, upsert: false });
        if (!e || /exist/i.test(e.message)) break;
        if (i === 3) { if (!failed) { failed = true; onError?.(e.message); } return; }
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
      await supabase.rpc('rec_part', { p_rec: id, p_no: n, p_bytes: data.size });
    }).catch(() => {});
  };
  const over = new Promise((r) => { rec.onstop = r; });
  rec.start(SLICE);
  let ended = null;
  return {
    id,
    stop(discard) {
      if (ended) return ended;
      drop = !!discard && no === 0;
      ended = (async () => {
        if (rec.state !== 'inactive') { rec.stop(); await over; }
        clock.terminate(); URL.revokeObjectURL(url); stream.getTracks().forEach((t) => t.stop());
        seen.forEach((s) => { s.src?.disconnect(); s.video.srcObject = null; }); audio.close().catch(() => {});
        await line; await supabase.rpc('rec_finish', { p_rec: id });
      })();
      return ended;
    },
  };
}

// Put the saved pieces back together as one video file.
export async function loadRecording(supabase, r, onProgress) {
  const paths = Array.from({ length: r.parts }, (_, n) => partPath(r, n));
  const blobs = new Array(paths.length); let next = 0, done = 0, missing = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < paths.length) {
      const n = next++;
      const { data } = await supabase.storage.from(BUCKET).download(paths[n]);
      if (data) blobs[n] = data; else missing++;
      onProgress?.(Math.round((++done / paths.length) * 100));
    }
  }));
  if (!blobs[0]) throw new Error('This recording could not be opened.');
  return { blob: new Blob(blobs.filter(Boolean), { type: r.mime }), missing };
}
