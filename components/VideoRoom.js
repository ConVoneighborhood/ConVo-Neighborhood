'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { SUPABASE_URL, SUPABASE_KEY } from '@/lib/supabase/env';
import { PresentView, uploadFiles, ACCEPT } from '@/components/Presenter';
import { ShareLink } from '@/components/MeetingTools';

const SpeechRec = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);

// In-house video: browser-to-browser (WebRTC) with Supabase Realtime as the private signaling channel.
// Mesh: every participant connects to every other one, which suits small meetings (about 6 people).

// Screen shares keep full resolution (text stays readable); cameras may trade resolution for smoothness.
async function tuneSender(sender, screen) {
  if (!sender?.getParameters) return;
  try {
    const p = sender.getParameters();
    if (!p.encodings || !p.encodings.length) p.encodings = [{}];
    p.encodings[0].maxBitrate = screen ? 3_000_000 : 1_200_000;
    p.encodings[0].scaleResolutionDownBy = 1;
    if (screen) p.encodings[0].maxFramerate = 15; else delete p.encodings[0].maxFramerate;
    p.degradationPreference = screen ? 'maintain-resolution' : 'balanced';
    await sender.setParameters(p);
  } catch (e) { console.warn('tune', e); }
}

function Tile({ stream, name, muted, mirror, off, state, version, screen, big }) {
  const ref = useRef(null);
  const box = useRef(null);
  const full = () => { const el = box.current; if (!el) return; if (document.fullscreenElement) document.exitFullscreen?.(); else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el); };
  useEffect(() => {
    const v = ref.current;
    if (v && stream) { if (v.srcObject !== stream) v.srcObject = stream; v.play?.().catch(() => {}); }
  }, [stream, version]);
  const label = state === 'failed' ? '⚠ Can’t connect: see note above' : state && state !== 'connected' ? 'Connecting…' : '';
  return (
    <div ref={box} className={`tile ${screen ? 'screen' : ''} ${big ? 'big' : ''}`} onDoubleClick={full}>
      {stream && !off ? <video ref={ref} autoPlay playsInline muted={muted} style={{ transform: mirror ? 'scaleX(-1)' : undefined, objectFit: screen ? 'contain' : 'cover' }} /> : <div className="tile-off">{(name || '?').slice(0, 1).toUpperCase()}</div>}
      {label && <span className="tile-state">{label}</span>}
      <span className="tile-name">{name}{screen ? ' · 🖥 sharing screen' : ''}</span>
      {stream && !off && <button className="tile-full" onClick={full} aria-label={`Full screen: ${name}`} title="Full screen">⛶</button>}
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
  const [sharers, setSharers] = useState({}); // peerId -> true when sharing a screen
  const [remotePres, setRemotePres] = useState(null); // { peer, byName, items, index }
  const [myPres, setMyPres] = useState(null); // { items, index }
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);
  const metaRef = useRef({});
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState('');
  // Transcriber: when anyone turns it on, every device in the room writes down what its own person says.
  const [roomTranscribing, setRoomTranscribing] = useState(false);
  const [captions, setCaptions] = useState([]); // [{ id, name, text }]
  const [interim, setInterim] = useState('');
  const [showCaptions, setShowCaptions] = useState(true);
  const recRef = useRef(null);
  const recWanted = useRef(false);
  const micRef = useRef(true);
  const offAt = useRef(0);
  const canTranscribe = typeof window !== 'undefined' && !!SpeechRec();
  const pcs = useRef(new Map());
  const chRef = useRef(null);
  const localRef = useRef(null);
  const screenRef = useRef(null);
  const namesRef = useRef({});
  const screenPeers = useRef(new Set()); // phone-app screen shares: they only send, so we never offer to them
  // Inside the CVN phone app (Android), the app itself captures the phone screen and joins as a "screen" participant.
  const nativeShare = typeof window !== 'undefined' && !!window.CVNApp?.screenShare && !!window.ReactNativeWebView;
  const [nativeSharing, setNativeSharing] = useState(false);
  useEffect(() => {
    if (!nativeShare) return undefined;
    const on = (e) => {
      const d = e.detail || {};
      if (d.type === 'screen-state') { setNativeSharing(!!d.on); if (d.error) setNote(d.error); }
    };
    window.addEventListener('cvn-native', on);
    return () => window.removeEventListener('cvn-native', on);
  }, [nativeShare]);
  const postNative = (msg) => window.ReactNativeWebView?.postMessage(JSON.stringify(msg));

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
    if (screenPeers.current.has(peer)) {
      // A phone-app screen share: it sends one video and needs nothing from us.
      pc.onicecandidate = ({ candidate }) => { if (candidate) send({ to: peer, candidate: candidate.toJSON() }); };
      pc.ontrack = ({ track }) => {
        const rs = entry.remote;
        rs.getTracks().filter((t) => t.kind === track.kind && t.id !== track.id).forEach((t) => rs.removeTrack(t));
        if (!rs.getTracks().includes(track)) rs.addTrack(track);
        track.onunmute = () => setRemotes((r) => ({ ...r, [peer]: { stream: rs, v: (r[peer]?.v || 0) + 1 } }));
        setRemotes((r) => ({ ...r, [peer]: { stream: rs, v: (r[peer]?.v || 0) + 1 } }));
      };
      pc.onconnectionstatechange = () => setStates((x) => ({ ...x, [peer]: pc.connectionState }));
      return entry;
    }
    const stream = localRef.current;
    const audio = stream?.getAudioTracks()[0];
    const video = stream?.getVideoTracks()[0];
    if (audio) pc.addTrack(audio, stream); else pc.addTransceiver('audio', { direction: 'recvonly' });
    // Always keep a video slot, so screen sharing works even without a camera.
    if (video) entry.videoSender = pc.addTrack(video, stream);
    else entry.videoSender = pc.addTransceiver('video', { direction: 'sendrecv' }).sender;
    const st = screenRef.current?.getVideoTracks()[0];
    if (st) { entry.videoSender.replaceTrack(st); tuneSender(entry.videoSender, true); }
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

  async function onSignal({ from, to, description, candidate, screen }) {
    if (to !== myPeer || from === myPeer) return;
    if (screen) screenPeers.current.add(from);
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
    const { error: joinErr } = await supabase.rpc('meet_join', { p_meeting: meeting.id });
    if (joinErr) { stream?.getTracks().forEach((t) => t.stop()); setNote(joinErr.message); return; }
    localRef.current = stream; setLocal(stream);
    const { data: { session } } = await supabase.auth.getSession();
    if (session) supabase.realtime.setAuth(session.access_token);
    const ch = supabase.channel(`meet:${meeting.id}`, { config: { private: true, broadcast: { self: false }, presence: { key: myPeer } } });
    chRef.current = ch;
    ch.on('broadcast', { event: 'signal' }, ({ payload }) => onSignal(payload))
      .on('broadcast', { event: 'end' }, () => { setNote('The host ended the meeting.'); leave(true); })
      .on('broadcast', { event: 'caption' }, ({ payload }) => addCaption(payload?.name, payload?.text))
      .on('broadcast', { event: 'transcribe-off' }, () => { offAt.current = Date.now(); setRoomTranscribing(false); updateMeta({ transcribe: false }); })
      .on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState();
        const peers = Object.keys(state).filter((k) => k !== myPeer);
        const names = {}, sh = {};
        let pres = null;
        let tr = !!metaRef.current.transcribe;
        const justOff = Date.now() - offAt.current < 4000;
        peers.forEach((k) => {
          const meta = state[k]?.[state[k].length - 1] || {};
          names[k] = meta.name || 'Guest';
          if (meta.screen) screenPeers.current.add(k);
          if (meta.sharing) sh[k] = true;
          if (meta.transcribe && !justOff) tr = true;
          if (meta.presenting?.items?.length) pres = { peer: k, byName: meta.name || 'Someone', ...meta.presenting };
        });
        namesRef.current = names; setRoster(names); setSharers(sh); setRemotePres(pres); setRoomTranscribing(tr);
        peers.filter((p) => !screenPeers.current.has(p)).forEach((p) => getPeer(p)); // screen shares call us
        [...pcs.current.keys()].forEach((p) => { if (!peers.includes(p)) closePeer(p); });
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') { metaRef.current = { name: me.name, userId: me.id }; await ch.track(metaRef.current); setJoined(true); }
        if (status === 'CHANNEL_ERROR') setNote('Could not connect to the meeting room. Check your connection and try again.');
      });
  }

  function stopAll() {
    if (nativeShare) postNative({ type: 'cvn-screen-stop' });
    pcs.current.forEach((e) => e.pc.close()); pcs.current.clear();
    localRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current?.getTracks().forEach((t) => t.stop());
    if (chRef.current) { chRef.current.untrack(); supabase.removeChannel(chRef.current); chRef.current = null; }
  }
  function leave(ended) {
    const alone = !Object.keys(namesRef.current).some((p) => !screenPeers.current.has(p));
    if (chRef.current) supabase.rpc('meet_leave', { p_meeting: meeting.id, p_alone: alone }).then(() => {}, () => {});
    stopRec();
    stopAll(); setJoined(false); setRemotes({}); setLocal(null);
    if (!ended) router.push(chatHref || '/meetings');
  }
  useEffect(() => () => { stopRec(); stopAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the meeting marked live while people are in it (empty rooms end on their own after 5 minutes).
  useEffect(() => {
    if (!joined) return undefined;
    const t = setInterval(() => { supabase.rpc('meet_ping', { p_meeting: meeting.id }).then(() => {}, () => {}); }, 60000);
    return () => clearInterval(t);
  }, [joined]); // eslint-disable-line react-hooks/exhaustive-deps

  function addCaption(name, text) {
    if (!text) return;
    const id = Math.random().toString(36).slice(2);
    setCaptions((c) => [...c.slice(-3), { id, name: name || 'Someone', text }]);
    setTimeout(() => setCaptions((c) => c.filter((x) => x.id !== id)), 12000);
  }
  async function saveLine(text) {
    const body = text.trim().slice(0, 2000);
    if (!body) return;
    addCaption(me.name, body);
    chRef.current?.send({ type: 'broadcast', event: 'caption', payload: { name: me.name, text: body } });
    const { error } = await supabase.from('meeting_transcript').insert({ meeting_id: meeting.id, speaker: me.name, body });
    if (error) console.warn('transcript', error.message);
  }
  function startRec() {
    const R = SpeechRec();
    if (!R || recRef.current) return;
    const r = new R();
    r.continuous = true; r.interimResults = true;
    r.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
    r.onresult = (e) => {
      let partial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) { if (micRef.current) saveLine(res[0].transcript); }
        else partial += res[0].transcript;
      }
      setInterim(micRef.current ? partial : '');
    };
    r.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { recWanted.current = false; setNote('Your browser blocked the transcriber. Allow the microphone for this site to have your words written down.'); } };
    r.onend = () => { recRef.current = null; setInterim(''); if (recWanted.current) setTimeout(startRec, 300); };
    recRef.current = r;
    try { r.start(); } catch { recRef.current = null; }
  }
  function stopRec() { recWanted.current = false; try { recRef.current?.stop(); } catch {} recRef.current = null; setInterim(''); }
  // Everyone's device transcribes its own person while the room's transcriber is on (and they are not muted).
  useEffect(() => {
    micRef.current = mic;
    // Carry the "transcriber on" flag ourselves, so it stays on when the person who started it leaves.
    if (joined && roomTranscribing && !metaRef.current.transcribe) updateMeta({ transcribe: true });
    if (joined && roomTranscribing && mic && canTranscribe && localRef.current?.getAudioTracks().length) { recWanted.current = true; startRec(); }
    else stopRec();
  }, [joined, roomTranscribing, mic]); // eslint-disable-line react-hooks/exhaustive-deps
  async function toggleTranscribe() {
    if (roomTranscribing) {
      offAt.current = Date.now();
      chRef.current?.send({ type: 'broadcast', event: 'transcribe-off', payload: {} });
      await updateMeta({ transcribe: false }); setRoomTranscribing(false);
    } else {
      await updateMeta({ transcribe: true }); setRoomTranscribing(true);
    }
  }

  function toggleMic() { const t = localRef.current?.getAudioTracks()[0]; if (t) { t.enabled = !t.enabled; setMic(t.enabled); } }
  function toggleCam() { const t = localRef.current?.getVideoTracks()[0]; if (t) { t.enabled = !t.enabled; setCam(t.enabled); } }
  const updateMeta = (patch) => { metaRef.current = { ...metaRef.current, ...patch }; return chRef.current?.track(metaRef.current); };
  const announce = (on) => updateMeta({ sharing: on });

  async function presentFiles(fileList) {
    const files = [...(fileList || [])];
    if (!files.length) return;
    setUploading(true); setNote('');
    try {
      const items = await uploadFiles(supabase, `meet/${meeting.id}`, files);
      const next = myPres ? { items: [...myPres.items, ...items], index: myPres.items.length } : { items, index: 0 };
      setMyPres(next);
      await updateMeta({ presenting: next });
    } catch (e) { setNote(e.message); }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = '';
  }
  async function presentIndex(i) { const next = { ...myPres, index: i }; setMyPres(next); await updateMeta({ presenting: next }); }
  async function stopPresenting() { setMyPres(null); await updateMeta({ presenting: null }); }
  const shareRef = useRef(null);
  async function toggleShare() {
    if (screenRef.current) {
      screenRef.current?.getTracks().forEach((t) => t.stop()); screenRef.current = null; setSharing(false);
      const cam = localRef.current?.getVideoTracks()[0] || null;
      pcs.current.forEach((e) => { e.videoSender?.replaceTrack(cam); tuneSender(e.videoSender, false); });
      setLocal(localRef.current);
      announce(false);
      return;
    }
    try {
      const scr = await navigator.mediaDevices.getDisplayMedia({
        video: { width: { ideal: 1920, max: 2560 }, height: { ideal: 1080, max: 1440 }, frameRate: { ideal: 15, max: 30 } },
        audio: false,
      });
      screenRef.current = scr; setSharing(true);
      const st = scr.getVideoTracks()[0];
      try { st.contentHint = 'text'; } catch { try { st.contentHint = 'detail'; } catch {} }
      st.onended = () => { if (screenRef.current) shareRef.current?.(); };
      pcs.current.forEach((e) => {
        e.videoSender?.replaceTrack(st);
        tuneSender(e.videoSender, true);
      });
      setLocal(scr);
      announce(true);
    } catch { /* cancelled */ }
  }
  shareRef.current = toggleShare;
  async function toggleNativeShare() {
    if (nativeSharing) { postNative({ type: 'cvn-screen-stop' }); return; }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setNote('Please sign in again to share your screen.'); return; }
    setNote('');
    postNative({ type: 'cvn-screen-start', meetingId: meeting.id, userId: me.id, name: me.name, accessToken: session.access_token,
      iceServers, supabaseUrl: SUPABASE_URL, supabaseKey: SUPABASE_KEY });
  }
  async function endForAll() {
    if (!window.confirm('End the meeting for everyone?')) return;
    chRef.current?.send({ type: 'broadcast', event: 'end', payload: {} });
    await supabase.rpc('meet_set_status', { p_meeting: meeting.id, p_status: 'ended' });
    stopRec(); stopAll(); setJoined(false);
    router.push(`/meetings/${meeting.id}`);
  }

  const count = Object.keys(roster).length + (joined ? 1 : 0);
  const tiles = Object.keys(roster);

  return (
    <div className={`room ${Object.keys(sharers).length || sharing ? 'wide' : ''}`}>
      <div className="room-head">
        <div><b>📹 {meeting.title}</b><div className="muted" style={{ fontSize: '.85rem' }}>{joined ? `${count} in the room` : meeting.status === 'ended' ? 'This meeting has ended' : 'Ready when you are'}</div></div>
        <div className="row-actions">
          {meeting.status !== 'ended' && <ShareLink id={meeting.id} title={meeting.title} small />}
          <a className="btn ghost sm" href={`/meetings/${meeting.id}`} target="_blank" rel="noopener noreferrer">📝 Transcript</a>
          {chatHref && <a className="btn ghost sm" href={chatHref} target="_blank" rel="noopener noreferrer">💬 Chat</a>}
        </div>
      </div>
      {note && <p className="muted" role="status" style={{ margin: '6px 0' }}>{note}</p>}

      {!joined && meeting.status === 'ended' ? (
        <div className="card" style={{ textAlign: 'center' }}>
          <p><b>This meeting has ended.</b></p>
          <p className="row-actions" style={{ justifyContent: 'center' }}><a className="btn" href={`/meetings/${meeting.id}`}>📝 Read what was discussed</a><a className="btn ghost" href="/meetings">All meetings</a></p>
        </div>
      ) : !joined ? (
        <div className="card" style={{ textAlign: 'center' }}>
          <p>Your browser will ask to use your camera and microphone.</p>
          <button className="btn" onClick={join}>Join {meeting.kind === 'call' ? 'call' : 'meeting'}</button>
          <p className="muted" style={{ fontSize: '.85rem' }}>Works best with up to about 6 people. Use Chrome, Edge, Safari or Firefox.</p>
        </div>
      ) : (
        <>
          {(() => {
            const pres = myPres ? { ...myPres, byName: me.name } : remotePres;
            if (pres) {
              return (
                <>
                  <PresentView supabase={supabase} pres={pres} mine={!!myPres} onIndex={presentIndex} onStop={stopPresenting} onAdd={() => fileRef.current?.click()} />
                  <div className="filmstrip">
                    <Tile key="me" stream={local} name={`${me.name} (you)`} muted mirror={!sharing} off={!cam && !sharing} screen={sharing} />
                    {tiles.map((p) => <Tile key={p} stream={remotes[p]?.stream} version={remotes[p]?.v} state={states[p]} name={roster[p]} screen={!!sharers[p]} />)}
                  </div>
                </>
              );
            }
            const spot = tiles.find((p) => sharers[p]);
            const mine = <Tile key="me" stream={local} name={`${me.name} (you)`} muted mirror={!sharing} off={!cam && !sharing} screen={sharing} />;
            const tile = (p, big) => <Tile key={p} stream={remotes[p]?.stream} version={remotes[p]?.v} state={states[p]} name={roster[p]} screen={!!sharers[p]} big={big} />;
            if (spot) {
              return (
                <>
                  <div className="spotlight">{tile(spot, true)}</div>
                  <div className="filmstrip">{mine}{tiles.filter((p) => p !== spot).map((p) => tile(p))}</div>
                </>
              );
            }
            return <div className={`grid-video n${Math.min(tiles.length + 1, 6)}`}>{mine}{tiles.map((p) => tile(p))}</div>;
          })()}
          {roomTranscribing && showCaptions && (captions.length > 0 || interim) && (
            <div className="captions" aria-live="polite">
              {captions.map((c) => <p key={c.id}><b>{c.name}:</b> {c.text}</p>)}
              {interim && <p className="interim"><b>{me.name}:</b> {interim}</p>}
            </div>
          )}
          {roomTranscribing && (
            <p className="room-tip"><span className="rec-dot" />Transcriber is on — what people say is written down for everyone in this meeting.
              {!canTranscribe && ' Your device can’t transcribe, so your own words won’t be written down (use Chrome or Edge on a computer, or Chrome on Android).'}
              {canTranscribe && !mic && ' You are muted, so nothing of yours is being written.'}
              {' '}<button type="button" className="btn ghost sm" onClick={() => setShowCaptions((x) => !x)}>{showCaptions ? 'Hide captions' : 'Show captions'}</button></p>
          )}
          {sharing && <p className="room-tip">🖥 You are sharing your screen. Everyone sees it large. For the sharpest text, share one window or tab and make your text a little bigger (Ctrl/Cmd +).</p>}
          {!tiles.length && <p className="room-tip">Waiting for others to join… Press 🔗 Share link above and send it to the people you want here.</p>}
          <div className="room-controls" role="toolbar" aria-label="Call controls">
            <button className={`ctl ${mic ? '' : 'off'}`} onClick={toggleMic} disabled={!localRef.current?.getAudioTracks().length} aria-pressed={!mic}>
              <span className="ctl-ico">{mic ? '🎙' : '🔇'}</span><span>{mic ? 'Mute' : 'Unmute'}</span>
            </button>
            <button className={`ctl ${cam ? '' : 'off'}`} onClick={toggleCam} disabled={!localRef.current?.getVideoTracks().length} aria-pressed={!cam}>
              <span className="ctl-ico">{cam ? '📷' : '🚫'}</span><span>{cam ? 'Camera off' : 'Camera on'}</span>
            </button>
            {nativeShare && (
              <button className={`ctl ${nativeSharing ? 'on' : ''}`} onClick={toggleNativeShare} aria-pressed={nativeSharing}>
                <span className="ctl-ico">{nativeSharing ? '⏹' : '📱'}</span><span>{nativeSharing ? 'Stop sharing' : 'Share screen'}</span>
              </button>
            )}
            {!nativeShare && (typeof navigator === 'undefined' || navigator.mediaDevices?.getDisplayMedia) && (
              <button className={`ctl ${sharing ? 'on' : ''}`} onClick={toggleShare} aria-pressed={sharing}>
                <span className="ctl-ico">{sharing ? '⏹' : '🖥'}</span><span>{sharing ? 'Stop sharing' : 'Share screen'}</span>
              </button>
            )}
            <button className={`ctl ${myPres ? 'on' : ''}`} onClick={() => (myPres ? stopPresenting() : fileRef.current?.click())} disabled={uploading || (!!remotePres && !myPres)}
              title={remotePres && !myPres ? `${remotePres.byName} is presenting` : 'Show a photo, screenshot or document to everyone'}>
              <span className="ctl-ico">{uploading ? '⏳' : myPres ? '⏹' : '📎'}</span><span>{uploading ? 'Uploading…' : myPres ? 'Stop presenting' : 'Present'}</span>
            </button>
            <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => presentFiles(e.target.files)} />
            <button className={`ctl ${roomTranscribing ? 'on' : ''}`} onClick={toggleTranscribe} aria-pressed={roomTranscribing}
              title="Write down what everyone says, so people who missed the meeting can read it">
              <span className="ctl-ico">{roomTranscribing ? '⏹' : '📝'}</span><span>{roomTranscribing ? 'Stop transcribing' : 'Transcribe'}</span>
            </button>
            <button className="ctl leave" onClick={() => leave(false)}><span className="ctl-ico">📞</span><span>Leave</span></button>
            {isHost && <button className="ctl leave" onClick={endForAll}><span className="ctl-ico">⛔</span><span>End for everyone</span></button>}
          </div>
          {nativeSharing && <p className="room-tip">📱 You are sharing your phone screen. Everyone sees it large. Switch to any app to show it; come back here and tap Stop sharing when done.</p>}
          {!nativeShare && typeof navigator !== 'undefined' && !navigator.mediaDevices?.getDisplayMedia && <p className="room-tip">📱 On a phone, use 📎 <b>Present</b> to show a photo, screenshot or document to everyone. (To share your live phone screen, use the ConVo Neighborhood app on Android.)</p>}
        </>
      )}
    </div>
  );
}
