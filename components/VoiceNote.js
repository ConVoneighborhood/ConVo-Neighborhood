'use client';
// Record a voice note, listen back, then send it. Up to 3 minutes.
import { useEffect, useRef, useState } from 'react';
const LIMIT = 180;
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export default function VoiceNote({ onSend, busy }) {
  const [on, setOn] = useState(false);
  const [sec, setSec] = useState(0);
  const [clip, setClip] = useState(null);
  const [err, setErr] = useState('');
  const rec = useRef(null), gone = useRef(false);
  const drop = () => { if (clip) URL.revokeObjectURL(clip.url); setClip(null); setSec(0); };
  useEffect(() => { gone.current = false; return () => { gone.current = true; const r = rec.current; if (r) { if (r.state !== 'inactive') r.stop(); r.stream.getTracks().forEach((t) => t.stop()); } }; }, []);
  useEffect(() => {
    if (!on) return undefined;
    const t = setInterval(() => setSec((s) => { if (s + 1 >= LIMIT && rec.current?.state === 'recording') rec.current.stop(); return s + 1; }), 1000);
    return () => clearInterval(t);
  }, [on]);
  async function start() {
    setErr(''); drop();
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return setErr('This browser cannot record. Try Chrome or Safari.');
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return setErr('The microphone is off. Allow it for this site, then try again.'); }
    if (gone.current) return stream.getTracks().forEach((t) => t.stop());
    const type = ['audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined), parts = [];
    r.ondataavailable = (e) => e.data.size && parts.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (gone.current) return;
      setOn(false);
      const base = (r.mimeType || type || 'audio/webm').split(';')[0];
      const file = new File(parts, `voice.${base === 'audio/mp4' ? 'm4a' : base.split('/')[1]}`, { type: base });
      setClip({ file, url: URL.createObjectURL(file) });
    };
    rec.current = r; r.start(1000); setSec(0); setOn(true);
  }
  return (
    <div className="hand-voice">
      {!clip && <button type="button" className={`btn ${on ? 'red' : 'ghost'}`} disabled={busy} onClick={() => (on ? rec.current.stop() : start())}>{on ? `Stop recording ${clock(sec)}` : '🎙 Record your voice'}</button>}
      {clip && <><audio controls src={clip.url} /><span className="row-actions">
        <button type="button" className="btn" disabled={busy} onClick={async () => { if (await onSend(clip.file)) drop(); }}>{busy ? 'Sending…' : 'Send voice note'}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={drop}>Record again</button></span></>}
      {err && <p role="alert" className="error">{err}</p>}
    </div>
  );
}
