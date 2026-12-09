'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

// In-house video: browser-to-browser (WebRTC) with Supabase Realtime as the private signaling channel.
// Mesh: every participant connects to every other one, which suits small meetings (about 6 people).

function Tile({ stream, name, muted, mirror, off, state, version }) {
  const ref = useRef(null);
  useEffect(() => {
    const v = ref.current;
    if (v && stream) { if (v.srcObject !== stream) v.srcObject = stream; v.play?.().catch(() => {}); }
  }, [stream, version]);
  const label = state === 'failed' ? '⚠ Can’t connect: see note above' : state && state !== 'connected' ? 'Connecting…' : '';
  return (
    <div className="tile">
      {stream && !off ? <video ref={ref} autoPlay playsInline muted={muted} style={mirror ? { transform: 'scaleX(-1)' } : undefined} /> : <div className="tile-off">{(name || '?').slice(0, 1).toUpperCase()}</div>}
      {label && <span className="tile-state">{label}</span>}
      <span className="tile-name">{name}</span>
    </div>
  );
}

export default function VideoRoom({ meeting, me, iceServers, isHost, chatHref, hasRelay }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const myPeer = useMemo(() => `${me.id}:${Math.random().toString(36).slice(2, 8)}`, [me.id]);
  const [joined, setJoined] = useState(false);
  const [local, setLocal] = useState(null);
  const [remotes, setRemotes] = useState({}); // peerId -> { stream, v }
  const [states, setStates] = useState({}); // peerId -> connection state
  const [roster, setRoster] = useState({}); // peerId -> name
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState('');
  const pcs = useRef(new Map());
  const chRef = useRef(null);
  const localRef = useRef(null);
  const screenRef = useRef(null);
  const namesRef = useRef({});

  const send = (payload) => chRef.current?.send({ type: 'broadcast', event: 'signal', payload: { ...payload, from: myPeer } });

  function closePeer(peer) {
    const e = pcs.current.get(peer);
    if (e) { e.pc.close(); pcs.current.delete(peer); }
    setRemotes((r) => { const n = { ...r }; delete n[peer]; return n; });
    setStates((r) => { const n = { ...r }; delete n[peer]; return n; });
  }

  function getPeer(peer) {
    if (pcs.current.has(peer)) return pcs.current.get(peer);
    const pc = new RTCPeerConnection({ iceServers });
    const entry = { pc, makingOffer: false, ignoreOffer: false, videoSender: null, remote: new MediaStream() };
    pcs.current.set(peer, entry);
    const stream = localRef.current;
    const audio = stream?.getAudioTracks()[0];
    const video = stream?.getVideoTracks()[0];
    if (audio) pc.addTrack(audio, stream); else pc.addTransceiver('audio', { direction: 'recvonly' });
    // Always keep a video slot, so screen sharing works even without a camera.
    if (video) entry.videoSender = pc.addTrack(video, stream);
    else entry.videoSender = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
    const st = screenRef.current?.getVideoTracks()[0];
    if (st) entry.videoSender.replaceTrack(st);
    pc.onnegotiationneeded = async () => {
      try { entry.makingOffer = true; await pc.setLocalDescription(); send({ to: peer, description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); }
      catch (e) { console.warn(e); } finally { entry.makingOffer = false; }
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) send({ to: peer, candidate: candidate.toJSON() }); };
    pc.ontrack = ({ track, streams }) => {
      // Collect every incoming track into one stream per person (some browsers send tracks without a stream).
      const rs = entry.remote;
      rs.getTracks().filter((t) => t.kind === track.kind && t.id !== track.id).forEach((t) => rs.removeTrack(t));
      if (!rs.getTracks().includes(track)) rs.addTrack(track);
      track.onunmute = () => setRemotes((r) => ({ ...r, [peer]: { stream: rs, v: (r[peer]?.v || 0) + 1 } }));
      setRemotes((r) => ({ ...r, [peer]: { stream: rs, v: (r[peer]?.v || 0) + 1 } }));
    };
    pc.onconnectionstatechange = () => {
      const cs = pc.connectionState;
      setStates((x) => ({ ...x, [peer]: cs }));
      if (cs === 'failed') {
        pc.restartIce();
        setNote(hasRelay
          ? 'Reconnecting… If someone stays blank, ask them to leave and rejoin.'
          : 'Someone can’t be reached directly (different networks or strict Wi-Fi). An admin can add a free relay under Configure → Integrations → Video calls to fix this.');
      }
      if (cs === 'connected') setNote('');
    };
    return entry;
  }

  async function onSignal({ from, to, description, candidate }) {
    if (to !== myPeer || from === myPeer) return;
    const entry = getPeer(from);
    const pc = entry.pc;
    const polite = myPeer < from;
    try {
      if (description) {
        const collision = description.type === 'offer' && (entry.makingOffer || pc.signalingState !== 'stable');
        entry.ignoreOffer = !polite && collision;
        if (entry.ignoreOffer) return;
        await pc.setRemoteDescription(description);
        if (description.type === 'offer') {
          await pc.setLocalDescription();
          send({ to: from, description: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
        }
      } else if (candidate) {
        try { await pc.addIceCandidate(candidate); } catch (e) { if (!entry.ignoreOffer) console.warn(e); }
      }
    } catch (e) { console.warn(e); }
  }

  async function join() {
    setNote('');
    let stream = null;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); setCam(false); setNote('No camera found or allowed, so you joined with audio only.'); }
      catch { setMic(false); setCam(false); setNote('Camera and microphone are blocked, so you joined to watch and listen. Allow them in your browser and rejoin to talk.'); }
    }
    localRef.current = stream; setLocal(stream);
    await supabase.rpc('meet_set_status', { p_meeting: meeting.id, p_status: 'live' });
    const { data: { session } } = await supabase.auth.getSession();
    if (session) supabase.realtime.setAuth(session.access_token);
    const ch = supabase.channel(`meet:${meeting.id}`, { config: { private: true, broadcast: { self: false }, presence: { key: myPeer } } });
    chRef.current = ch;
    ch.on('broadcast', { event: 'signal' }, ({ payload }) => onSignal(payload))
      .on('broadcast', { event: 'end' }, () => { setNote('The host ended the meeting.'); leave(true); })
      .on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState();
        const peers = Object.keys(state).filter((k) => k !== myPeer);
        const names = {};
        peers.forEach((k) => { names[k] = state[k]?.[0]?.name || 'Guest'; });
        namesRef.current = names; setRoster(names);
        peers.forEach((p) => getPeer(p));
        [...pcs.current.keys()].forEach((p) => { if (!peers.includes(p)) closePeer(p); });
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') { await ch.track({ name: me.name, userId: me.id }); setJoined(true); }
        if (status === 'CHANNEL_ERROR') setNote('Could not connect to the meeting room. Check your connection and try again.');
      });
  }

  function stopAll() {
    pcs.current.forEach((e) => e.pc.close()); pcs.current.clear();
    localRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current?.getTracks().forEach((t) => t.stop());
    if (chRef.current) { chRef.current.untrack(); supabase.removeChannel(chRef.current); chRef.current = null; }
  }
  function leave(ended) {
    stopAll(); setJoined(false); setRemotes({}); setLocal(null);
    if (!ended) router.push(chatHref || '/meetings');
  }
  useEffect(() => () => stopAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleMic() { const t = localRef.current?.getAudioTracks()[0]; if (t) { t.enabled = !t.enabled; setMic(t.enabled); } }
  function toggleCam() { const t = localRef.current?.getVideoTracks()[0]; if (t) { t.enabled = !t.enabled; setCam(t.enabled); } }
  async function toggleShare() {
    if (sharing) {
      screenRef.current?.getTracks().forEach((t) => t.stop()); screenRef.current = null; setSharing(false);
      const cam = localRef.current?.getVideoTracks()[0] || null;
      pcs.current.forEach((e) => { e.videoSender?.replaceTrack(cam); });
      setLocal(localRef.current);
      return;
    }
    try {
      const scr = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenRef.current = scr; setSharing(true);
      const st = scr.getVideoTracks()[0];
      st.onended = () => { if (screenRef.current) toggleShare(); };
      pcs.current.forEach((e) => { e.videoSender?.replaceTrack(st); });
      setLocal(scr);
    } catch { /* cancelled */ }
  }
  async function endForAll() {
    if (!window.confirm('End the meeting for everyone?')) return;
    chRef.current?.send({ type: 'broadcast', event: 'end', payload: {} });
    await supabase.rpc('meet_set_status', { p_meeting: meeting.id, p_status: 'ended' });
    leave(false);
  }

  const count = Object.keys(roster).length + (joined ? 1 : 0);
  const tiles = Object.keys(roster);

  return (
    <div className="room">
      <div className="room-head">
        <div><b>📹 {meeting.title}</b><div className="muted" style={{ fontSize: '.85rem' }}>{joined ? `${count} in the room` : meeting.status === 'ended' ? 'This meeting has ended' : 'Ready when you are'}</div></div>
        {chatHref && <a className="btn ghost sm" href={chatHref} target="_blank" rel="noopener noreferrer">💬 Chat</a>}
      </div>
      {note && <p className="muted" role="status" style={{ margin: '6px 0' }}>{note}</p>}

      {!joined ? (
        <div className="card" style={{ textAlign: 'center' }}>
          <p>Your browser will ask to use your camera and microphone.</p>
          <button className="btn" onClick={join}>Join {meeting.kind === 'call' ? 'call' : 'meeting'}</button>
          <p className="muted" style={{ fontSize: '.85rem' }}>Works best with up to about 6 people. Use Chrome, Edge, Safari or Firefox.</p>
        </div>
      ) : (
        <>
          <div className={`grid-video n${Math.min(tiles.length + 1, 6)}`}>
            <Tile stream={local} name={`${me.name} (you)${sharing ? ' · sharing screen' : ''}`} muted mirror={!sharing} off={!cam && !sharing} />
            {tiles.map((p) => <Tile key={p} stream={remotes[p]?.stream} version={remotes[p]?.v} state={states[p]} name={roster[p]} />)}
          </div>
          {!tiles.length && <p className="muted" style={{ textAlign: 'center' }}>Waiting for others to join… Share this page’s link with invited members.</p>}
          <div className="room-controls">
            <button className={`btn ${mic ? 'ghost' : 'red'}`} onClick={toggleMic} disabled={!local?.getAudioTracks?.().length}>{mic ? '🎙 Mute' : '🔇 Unmute'}</button>
            <button className={`btn ${cam ? 'ghost' : 'red'}`} onClick={toggleCam} disabled={!localRef.current?.getVideoTracks().length}>{cam ? '📷 Camera off' : '🚫 Camera on'}</button>
            {typeof navigator !== 'undefined' && !navigator.mediaDevices?.getDisplayMedia && <span className="muted" style={{ alignSelf: 'center', fontSize: '.85rem' }}>Screen sharing works from a computer browser, not phones.</span>}
            <button className="btn ghost" onClick={toggleShare}>{sharing ? '⏹ Stop sharing' : '🖥 Share screen'}</button>
            <button className="btn red" onClick={() => leave(false)}>Leave</button>
            {isHost && <button className="btn red" onClick={endForAll}>End for everyone</button>}
          </div>
        </>
      )}
    </div>
  );
}
