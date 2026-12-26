'use client';
// A Study Hall Cafe room: live voice (no camera) with a stage and listeners, plus the room's shared board.
// Voice goes browser to browser. Speakers connect to everyone; two listeners never need to connect to each other.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import LiveBoard from '@/components/LiveBoard';

const initials = (n) => (n || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
function Voice({ stream }) { const r = useRef(null); useEffect(() => { if (r.current) { r.current.srcObject = stream; r.current.play?.().catch(() => {}); } }, [stream]); return <audio ref={r} autoPlay playsInline />; }

export default function CafeRoom({ room, me, isHost, iceServers, hasRelay }) {
  const supabase = useMemo(() => createClient(), []);
  const myPeer = useMemo(() => `${me.id}:${Math.random().toString(36).slice(2, 8)}`, [me.id]);
  const [people, setPeople] = useState({});
  const [inVoice, setInVoice] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [mic, setMic] = useState(true);
  const [hand, setHand] = useState(false);
  const [streams, setStreams] = useState({});
  const [loud, setLoud] = useState({});
  const [note, setNote] = useState('');
  const [invited, setInvited] = useState(false);
  const [copied, setCopied] = useState(false);
  const ch = useRef(null), meta = useRef({}), pcs = useRef(new Map()), local = useRef(null), inRef = useRef(false), spRef = useRef(false), peopleRef = useRef({});
  const bus = useRef({}), audio = useRef(null), meters = useRef(new Map());

  const send = (event, payload) => ch.current?.send({ type: 'broadcast', event, payload });
  const signal = (p) => send('signal', { ...p, from: myPeer });
  const update = (m) => { meta.current = { ...meta.current, ...m }; return ch.current?.track(meta.current); };

  function drop(p) {
    const e = pcs.current.get(p); if (e) { e.pc.close(); pcs.current.delete(p); }
    meters.current.delete(p); setStreams((s) => { const n = { ...s }; delete n[p]; return n; });
  }
  function meter(key, stream) {
    try { const c = audio.current; if (!c) return; const a = c.createAnalyser(); a.fftSize = 256; c.createMediaStreamSource(stream).connect(a); meters.current.set(key, a); } catch {}
  }
  // One side always starts the call (starts = true); the other answers on the same voice line, so offers never clash.
  function peer(p, starts) {
    if (pcs.current.has(p)) return pcs.current.get(p);
    const pc = new RTCPeerConnection({ iceServers });
    const entry = { pc, making: false, ignore: false, sender: null, at: Date.now() };
    pcs.current.set(p, entry);
    pc.onnegotiationneeded = async () => { try { entry.making = true; await pc.setLocalDescription(); signal({ to: p, description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); } catch (e) { console.warn(e); } finally { entry.making = false; } };
    pc.onicecandidate = ({ candidate }) => { if (candidate) signal({ to: p, candidate: candidate.toJSON() }); };
    pc.ontrack = ({ track }) => { const s = new MediaStream([track]); setStreams((x) => ({ ...x, [p]: s })); meter(p, s); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') { pc.restartIce(); setNote(hasRelay ? 'Reconnecting…' : 'Someone could not connect. Mobile data and some Wi-Fi need the free voice relay: an admin can add it under Configure, Integrations, Video calls.'); }
      if (pc.connectionState === 'connected') setNote('');
    };
    // The voice line is always there, so a listener can be brought on stage without reconnecting.
    if (starts) entry.sender = pc.addTransceiver(local.current?.getAudioTracks()[0] || 'audio', { direction: 'sendrecv' }).sender;
    return entry;
  }
  async function onSignal({ from, to, description, candidate, reset }) {
    if (to !== myPeer || !inRef.current) return;
    if (reset) { drop(from); return; }
    if (!description && !pcs.current.has(from)) return;
    const entry = peer(from, false), pc = entry.pc, polite = myPeer < from;
    try {
      if (description) {
        const clash = description.type === 'offer' && (entry.making || pc.signalingState !== 'stable');
        entry.ignore = !polite && clash; if (entry.ignore) return;
        await pc.setRemoteDescription(description);
        if (description.type === 'offer' && !entry.sender) {
          const t = pc.getTransceivers()[0];
          if (t) { t.direction = 'sendrecv'; entry.sender = t.sender; await t.sender.replaceTrack(local.current?.getAudioTracks()[0] || null); }
        }
        if (description.type === 'offer') { await pc.setLocalDescription(); signal({ to: from, description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }
      } else if (candidate) { try { await pc.addIceCandidate(candidate); } catch (e) { if (!entry.ignore) console.warn(e); } }
    } catch (e) { console.warn(e); }
  }
  function connect() {
    if (!inRef.current) return;
    const want = Object.entries(peopleRef.current).filter(([k, m]) => k !== myPeer && m.voice && (m.speaker || spRef.current)).map(([k]) => k);
    want.forEach((p) => { if (myPeer > p) peer(p, true); });
    // Only let go of people who left. Dropping someone while they step on stage would lose their voice.
    [...pcs.current.keys()].forEach((p) => { if (!peopleRef.current[p]?.voice && Date.now() - pcs.current.get(p).at > 5000) drop(p); });
  }

  useEffect(() => {
    let gone = false, first = true;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (gone) return;
      if (session) supabase.realtime.setAuth(session.access_token);
      const c = supabase.channel(`cafe:${room.id}`, { config: { private: true, broadcast: { self: false }, presence: { key: myPeer } } });
      ch.current = c;
      bus.current.sendBoard = (m) => send('board', m);
      c.on('broadcast', { event: 'signal' }, ({ payload }) => onSignal(payload))
        .on('broadcast', { event: 'board' }, ({ payload }) => bus.current.board?.(payload))
        .on('broadcast', { event: 'stage' }, ({ payload }) => {
          if (payload?.to !== myPeer) return;
          if (payload.on) { setInvited(true); setNote(''); } else { leaveStage(); setNote('You are back with the listeners.'); }
        })
        .on('presence', { event: 'sync' }, () => {
          const st = c.presenceState(), ps = {};
          Object.keys(st).forEach((k) => { ps[k] = st[k][st[k].length - 1]; });
          peopleRef.current = ps; setPeople(ps); connect();
        })
        .subscribe(async (s) => {
          if (s === 'SUBSCRIBED') { meta.current = { name: me.name, userId: me.id, voice: false, ...meta.current }; await c.track(meta.current); if (!first) bus.current.reload?.(); first = false; }
          if (s === 'CHANNEL_ERROR') setNote('The live connection dropped. Trying again…');
        });
    })();
    const bye = () => leave();
    window.addEventListener('pagehide', bye);
    return () => { gone = true; window.removeEventListener('pagehide', bye); leave(); if (ch.current) supabase.removeChannel(ch.current); ch.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // If a voice line has not connected after 10 seconds, one side starts it again.
  useEffect(() => {
    if (!inVoice) return undefined;
    const t = setInterval(() => {
      pcs.current.forEach((e, p) => { if (myPeer > p && e.pc.connectionState !== 'connected' && Date.now() - e.at > 9000) { signal({ to: p, reset: true }); drop(p); } });
      connect();
    }, 3000);
    return () => clearInterval(t);
  }, [inVoice]); // eslint-disable-line react-hooks/exhaustive-deps

  // Shows the room as live on the cafe page.
  const talking = Object.values(people).filter((p) => p.voice).length;
  useEffect(() => {
    if (!inVoice) return undefined;
    const ping = () => supabase.rpc('cafe_ping', { p_room: room.id, p_count: Object.values(peopleRef.current).filter((p) => p.voice).length || 1 }).then(() => {}, () => {});
    ping(); const t = setInterval(ping, 45000); return () => clearInterval(t);
  }, [inVoice]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!inVoice) return undefined;
    const buf = new Uint8Array(128);
    const t = setInterval(() => { const l = {}; meters.current.forEach((a, k) => { a.getByteFrequencyData(buf); let s = 0; for (const v of buf) s += v; if (s / buf.length > 14) l[k] = true; }); setLoud((o) => (Object.keys(o).join() === Object.keys(l).join() ? o : l)); }, 220);
    return () => clearInterval(t);
  }, [inVoice]);

  async function getMic() {
    try { return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { setNote('Your microphone is blocked. Allow it for this site to talk. You can still listen.'); return null; }
  }
  async function join() {
    setNote('');
    const A = window.AudioContext || window.webkitAudioContext; audio.current = A ? new A() : null; audio.current?.resume?.();
    const talk = room.openMic || isHost;
    const s = talk ? await getMic() : null;
    local.current = s; if (s) meter(myPeer, s);
    inRef.current = true; spRef.current = !!s; setInVoice(true); setSpeaker(!!s); setMic(true);
    await update({ voice: true, speaker: !!s, muted: false, hand: false }); connect();
  }
  async function goOnStage() {
    const s = await getMic(); if (!s) return;
    local.current = s; meter(myPeer, s); const t = s.getAudioTracks()[0];
    pcs.current.forEach((e) => e.sender?.replaceTrack(t)?.catch(() => {}));
    spRef.current = true; setSpeaker(true); setMic(true); setHand(false); setInvited(false);
    await update({ speaker: true, muted: false, hand: false }); connect();
  }
  function leaveStage() {
    local.current?.getTracks().forEach((t) => t.stop()); local.current = null; meters.current.delete(myPeer);
    pcs.current.forEach((e) => e.sender?.replaceTrack(null)?.catch(() => {}));
    spRef.current = false; setSpeaker(false); setInvited(false); update({ speaker: false, hand: false }); connect();
  }
  function leave() {
    if (!inRef.current) return;
    inRef.current = false; spRef.current = false;
    const left = Object.entries(peopleRef.current).filter(([k, p]) => k !== myPeer && p.voice).length;
    if (!left) supabase.rpc('cafe_ping', { p_room: room.id, p_count: 0 }).then(() => {}, () => {});
    [...pcs.current.keys()].forEach(drop); local.current?.getTracks().forEach((t) => t.stop()); local.current = null;
    audio.current?.close?.().catch(() => {}); audio.current = null; meters.current.clear();
    setInVoice(false); setSpeaker(false); setHand(false); setInvited(false); update({ voice: false, speaker: false, hand: false });
  }
  function toggleMic() { const t = local.current?.getAudioTracks()[0]; if (!t) return; t.enabled = !t.enabled; setMic(t.enabled); update({ muted: !t.enabled }); }
  const list = Object.entries(people);
  const stage = list.filter(([, p]) => p.voice && p.speaker), listen = list.filter(([, p]) => p.voice && !p.speaker), around = list.filter(([, p]) => !p.voice);
  const Face = ([k, p]) => (
    <li key={k} className={loud[k] && !p.muted ? 'loud' : ''}>
      <span className="face">{initials(p.name)}</span><b>{p.name}{k === myPeer ? ' (you)' : ''}</b>
      <small>{p.muted ? 'Muted' : p.hand ? '✋ Would like to speak' : ''}</small>
      {isHost && k !== myPeer && (p.speaker ? <button type="button" onClick={() => send('stage', { to: k, on: false })}>Move to listeners</button> : <button type="button" onClick={() => send('stage', { to: k, on: true })}>Invite to speak</button>)}
    </li>
  );
  return (
    <div className="cafe-room">
      <p><a href="/cafe#rooms">← Study Hall Cafe</a></p>
      <section className="voice">
        <div className="voice-top"><div><h1>{room.name}</h1>{room.topic && <p>{room.topic}</p>}</div>
          <button type="button" className="btn ghost sm" onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); setCopied(true); } catch { window.prompt('Copy this link:', window.location.href); } }}>{copied ? 'Link copied' : 'Copy room link'}</button></div>
        {note && <p role="status" className="voice-note">{note}</p>}
        {stage.length > 0 && <><h2>On stage</h2><ul className="faces">{stage.map(Face)}</ul></>}
        {listen.length > 0 && <><h2>Listening</h2><ul className="faces small">{listen.map(Face)}</ul></>}
        {!talking && <p>Nobody is talking yet. Be the first to sit down.</p>}
        {around.length > 0 && <p className="around">At the board: {around.map(([, p]) => p.name).join(', ')}</p>}
        {invited && !speaker && <p><button type="button" className="btn" onClick={goOnStage}>You are invited to speak. Go on stage</button></p>}
        <div className="voice-btns">
          {!inVoice ? <button type="button" className="btn" onClick={join}>{room.openMic || isHost ? 'Join and talk' : 'Join and listen'}</button> : (
            <>
              {speaker && <button type="button" className="btn" onClick={toggleMic} aria-pressed={!mic}>{mic ? 'Mute' : 'Unmute'}</button>}
              {!speaker && (room.openMic ? <button type="button" className="btn" onClick={goOnStage}>Turn on my microphone</button> : <button type="button" className="btn" aria-pressed={hand} onClick={() => { const h = !hand; setHand(h); update({ hand: h }); }}>{hand ? 'Lower my hand' : 'Raise my hand'}</button>)}
              <button type="button" className="btn red" onClick={leave}>Leave quietly</button>
            </>
          )}
        </div>
        {Object.entries(streams).map(([k, s]) => <Voice key={k} stream={s} />)}
      </section>
      <LiveBoard supabase={supabase} roomId={room.id} meId={me.id} isHost={isHost} bus={bus} />
    </div>
  );
}
