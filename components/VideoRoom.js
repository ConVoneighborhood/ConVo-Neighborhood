'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { SUPABASE_URL, SUPABASE_KEY } from '@/lib/supabase/env';
import { PresentView, uploadFiles, ACCEPT } from '@/components/Presenter';
import { ShareLink } from '@/components/MeetingTools';
import { recordRank, startRecorder } from '@/lib/callRecorder';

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
  const [joining, setJoining] = useState(false);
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
  // Webinar mode: the host and the people the host invites on stage talk; everyone else watches, raises a hand or asks questions.
  const [webinar, setWebinar] = useState(!!meeting.webinar);
  const [onStage, setOnStage] = useState(!meeting.webinar || isHost);
  const [stageMap, setStageMap] = useState({}); // peerId -> true when on stage
  const [hands, setHands] = useState({}); // peerId -> { name, userId }
  const [peerUsers, setPeerUsers] = useState({}); // peerId -> userId
  const [myHand, setMyHand] = useState(false);
  const [invited, setInvited] = useState(false);
  const [questions, setQuestions] = useState([]); // [{ id, name, text }]
  const webinarRef = useRef(!!meeting.webinar);
  const onStageRef = useRef(!meeting.webinar || isHost);
  const [cam, setCam] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState('');
  // Transcriber: on by itself in every meeting. Each device writes down what its own person says. If someone stops it, it stays off
  // for people who join later, until someone turns it back on.
  const trChosen = useRef(false);
  const [roomTranscribing, setRoomTranscribing] = useState(false);
  const [captions, setCaptions] = useState([]); // [{ id, name, text }]
  const [interim, setInterim] = useState('');
  const [showCaptions, setShowCaptions] = useState(true);
  const recRef = useRef(null);
  const recWanted = useRef(false);
  const micRef = useRef(true);
  const offAt = useRef(0);
  const canTranscribe = typeof window !== 'undefined' && !!SpeechRec();
  // Recording: each person is asked on screen. Only people who approve are in the file, and one approving person's browser records for the room.
  const [consent, setConsent] = useState(''); // '' not answered, 'yes', 'no'
  const [asking, setAsking] = useState(false);
  const [recPeers, setRecPeers] = useState({}); // peerId -> { yes, rank, on }
  const [recording, setRecording] = useState(false);
  const recorder = useRef(null);
  const recPeople = useRef([]);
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
    // Keep a sending audio slot even without a microphone, so someone invited on stage can start talking without reconnecting.
    if (audio) entry.audioSender = pc.addTrack(audio, stream);
    else entry.audioSender = pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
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
    if (joining) return;
    setNote(''); trChosen.current = false; setJoining(true);
    let stream = null;
    if (webinarRef.current && !onStageRef.current) {
      setMic(false); setCam(false);
      setNote('You joined the webinar to watch and listen. Press ✋ Raise hand to ask to speak, or ❓ Ask a question.');
    } else try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); setCam(false); setNote('No camera found or allowed, so you joined with audio only.'); }
      catch { setMic(false); setCam(false); setNote('Camera and microphone are blocked, so you joined to watch and listen. Allow them in your browser and rejoin to talk.'); }
    }
    const { error: joinErr } = await supabase.rpc('meet_join', { p_meeting: meeting.id });
    if (joinErr) { stream?.getTracks().forEach((t) => t.stop()); setNote(joinErr.message); setJoining(false); return; }
    localRef.current = stream; setLocal(stream);
    const { data: { session } } = await supabase.auth.getSession();
    if (session) supabase.realtime.setAuth(session.access_token);
    const ch = supabase.channel(`meet:${meeting.id}`, { config: { private: true, broadcast: { self: false }, presence: { key: myPeer } } });
    chRef.current = ch;
    ch.on('broadcast', { event: 'signal' }, ({ payload }) => onSignal(payload))
      .on('broadcast', { event: 'end' }, () => { setNote('The host ended the meeting.'); leave(true); })
      .on('broadcast', { event: 'caption' }, ({ payload }) => addCaption(payload?.name, payload?.text))
      .on('broadcast', { event: 'stage' }, ({ payload }) => {
        if (payload?.userId !== me.id) return;
        if (payload.on) { setInvited(true); setMyHand(false); updateMeta({ hand: false }); setNote('The host invited you to speak. Press 🎤 Go on stage when you are ready.'); }
        else { setInvited(false); leaveStage(); setNote('You are back in the audience.'); }
      })
      .on('broadcast', { event: 'webinar' }, ({ payload }) => {
        const on = !!payload?.on; webinarRef.current = on; setWebinar(on);
        if (on && !isHost && onStageRef.current) { leaveStage(); setNote('The host started webinar mode. Raise your hand to speak.'); }
        if (!on) { setNote('Webinar mode is off: everyone can talk. Press 🎤 Go on stage to turn on your camera and microphone.'); setInvited(true); }
      })
      .on('broadcast', { event: 'question' }, ({ payload }) => addQuestion(payload?.name, payload?.text))
      .on('broadcast', { event: 'transcribe-off' }, () => { offAt.current = Date.now(); setRoomTranscribing(false); updateMeta({ transcribe: false }); })
      .on('presence', { event: 'sync' }, () => {
        const state = ch.presenceState();
        const peers = Object.keys(state).filter((k) => k !== myPeer);
        const names = {}, sh = {}, stg = {}, hs = {}, pu = {}, rp = {};
        const said = {}; // a phone screen share follows its owner's answer
        Object.values(state).forEach((m) => { const x = m?.[m.length - 1]; if (x?.userId && x.consent) said[x.userId] = x.consent; });
        let pres = null;
        let tr = !!metaRef.current.transcribe;
        const justOff = Date.now() - offAt.current < 4000;
        peers.forEach((k) => {
          const meta = state[k]?.[state[k].length - 1] || {};
          names[k] = meta.name || 'Guest';
          pu[k] = meta.userId;
          if (meta.stage !== false) stg[k] = true;
          rp[k] = { yes: (meta.screen ? said[meta.userId] : meta.consent) === 'yes', rank: meta.screen ? 0 : meta.recRank || 0, on: !!meta.recording };
          if (meta.hand) hs[k] = { name: meta.name || 'Guest', userId: meta.userId };
          if (meta.screen) screenPeers.current.add(k);
          if (meta.sharing) sh[k] = true;
          if (meta.transcribe && !justOff) tr = true;
          if (meta.presenting?.items?.length) pres = { peer: k, byName: meta.name || 'Someone', ...meta.presenting };
        });
        if (!trChosen.current && state[myPeer]) {
          trChosen.current = true;
          const people = peers.map((k) => state[k]?.[state[k].length - 1] || {}).filter((m) => !m.screen);
          const stopped = !tr && people.some((m) => m.transcribe === false);
          updateMeta({ transcribe: !stopped });
          if (!stopped) tr = true;
        }
        setStageMap(stg); setHands(hs); setPeerUsers(pu); setRecPeers(rp);
        namesRef.current = names; setRoster(names); setSharers(sh); setRemotePres(pres); setRoomTranscribing(tr);
        peers.filter((p) => !screenPeers.current.has(p)).forEach((p) => getPeer(p)); // screen shares call us
        [...pcs.current.keys()].forEach((p) => { if (!peers.includes(p)) closePeer(p); });
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') { metaRef.current = { name: me.name, userId: me.id, stage: onStageRef.current, recRank: recordRank() }; setConsent(''); setAsking(onStageRef.current); await ch.track(metaRef.current); setJoined(true); setJoining(false); setNote((n) => (n.startsWith('Opening the room') ? '' : n)); }
        if (status === 'CHANNEL_ERROR') setNote('Opening the room is taking a moment. We keep trying by ourselves, so stay on this page. If nothing happens in 30 seconds, refresh.'); // the first room of the day can miss once; the client rejoins on its own
      });
  }

  function stopAll() {
    endRecording();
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

  function endRecording(discard) { const r = recorder.current; recorder.current = null; setRecording(false); r?.stop?.(discard); }
  async function answer(yes) {
    setAsking(false);
    const { error } = await supabase.rpc('rec_consent', { p_meeting: meeting.id, p_yes: yes });
    if (error) { setNote(error.message); return; }
    setConsent(yes ? 'yes' : 'no'); updateMeta({ consent: yes ? 'yes' : 'no' });
  }
  // One recorder per room: a computer before a phone, then whoever sorts first. If they leave, the next person takes over.
  useEffect(() => {
    const mineKey = `${recordRank()}${myPeer}`, key = (p) => `${recPeers[p].rank}${p}`;
    if (!joined || consent !== 'yes' || !recordRank()) { if (recorder.current) { endRecording(); updateMeta({ recording: false }); } return undefined; }
    const others = Object.keys(recPeers).filter((p) => recPeers[p].yes && recPeers[p].rank);
    if (recorder.current) {
      if (others.some((p) => recPeers[p].on && key(p) < mineKey)) { endRecording(true); updateMeta({ recording: false }); }
      return undefined;
    }
    if (others.some((p) => recPeers[p].on || key(p) < mineKey)) return undefined;
    const t = setTimeout(async () => {
      if (recorder.current) return;
      const hold = { stop: () => { hold.gone = true; } }; recorder.current = hold;
      try {
        const r = await startRecorder({ supabase, meetingId: meeting.id, getPeople: () => recPeople.current, onError: () => setNote('Part of this meeting’s recording did not save. The meeting itself is fine.') });
        if (hold.gone) { r.stop(true); return; }
        recorder.current = r; setRecording(true); updateMeta({ recording: true });
      } catch (e) { recorder.current = null; console.warn('recording', e); setNote('The recording could not start. The meeting itself is fine.'); }
    }, 1200);
    return () => clearTimeout(t);
  }, [joined, consent, recPeers]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleMic() { const t = localRef.current?.getAudioTracks()[0]; if (t) { t.enabled = !t.enabled; setMic(t.enabled); } }
  function toggleCam() { const t = localRef.current?.getVideoTracks()[0]; if (t) { t.enabled = !t.enabled; setCam(t.enabled); } }
  // Phones and tablets: switch between the front and back camera.
  const [facing, setFacing] = useState('user');
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
  async function flipCam() {
    const old = localRef.current?.getVideoTracks()[0]; if (!old || screenRef.current) return;
    const next = facing === 'user' ? 'environment' : 'user';
    old.stop(); // iPhones only allow one camera at a time
    const open = (f) => navigator.mediaDevices.getUserMedia({ video: { facingMode: f, width: { ideal: 1280 }, height: { ideal: 720 } } });
    let s = null, now = next;
    try { s = await open(next); } catch { now = facing; try { s = await open(facing); } catch { /* no camera left */ } }
    if (!s) { localRef.current.removeTrack(old); setCam(false); setNote('The camera stopped. Leave and rejoin to turn it back on.'); return; }
    const t = s.getVideoTracks()[0]; t.enabled = cam;
    const stream = new MediaStream([...localRef.current.getAudioTracks(), t]);
    localRef.current = stream; setLocal(stream); setFacing(now);
    pcs.current.forEach((e) => { e.videoSender?.replaceTrack(t); });
  }
  // Keep the phone's screen on during a meeting.
  useEffect(() => {
    if (!joined || !navigator.wakeLock) return undefined;
    let lock = null;
    const hold = () => { if (!document.hidden) navigator.wakeLock.request('screen').then((l) => { lock = l; }, () => {}); };
    hold(); document.addEventListener('visibilitychange', hold);
    return () => { document.removeEventListener('visibilitychange', hold); lock?.release?.().catch(() => {}); };
  }, [joined]);
  function addQuestion(name, text) {
    if (!text) return;
    setQuestions((q) => [...q.slice(-7), { id: Math.random().toString(36).slice(2), name: name || 'Someone', text }]);
  }
  async function askQuestion() {
    const text = (window.prompt('Your question for the speakers:') || '').trim().slice(0, 500);
    if (!text) return;
    addQuestion(me.name, text);
    chRef.current?.send({ type: 'broadcast', event: 'question', payload: { name: me.name, text } });
    await supabase.from('meeting_transcript').insert({ meeting_id: meeting.id, speaker: `${me.name} (question)`, body: text });
  }
  function toggleHand() { const on = !myHand; setMyHand(on); updateMeta({ hand: on }); }
  async function goOnStage() {
    let stream = null;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { setNote('Your camera and microphone are blocked. Allow them in your browser, then try again.'); return; } }
    localRef.current = stream; setLocal(stream);
    const a = stream.getAudioTracks()[0] || null, v = stream.getVideoTracks()[0] || null;
    pcs.current.forEach((e) => { e.audioSender?.replaceTrack(a); if (!screenRef.current) e.videoSender?.replaceTrack(v); });
    setMic(!!a); setCam(!!v); setInvited(false); setNote('');
    if (!consent) setAsking(true);
    onStageRef.current = true; setOnStage(true); updateMeta({ stage: true, hand: false }); setMyHand(false);
  }
  function leaveStage() {
    if (isHost && webinarRef.current) return;
    localRef.current?.getTracks().forEach((t) => t.stop());
    pcs.current.forEach((e) => { e.audioSender?.replaceTrack(null); if (!screenRef.current) e.videoSender?.replaceTrack(null); });
    localRef.current = null; setLocal(null); setMic(false); setCam(false);
    onStageRef.current = false; setOnStage(false); updateMeta({ stage: false });
  }
  const setStage = (peer, on) => chRef.current?.send({ type: 'broadcast', event: 'stage', payload: { userId: peerUsers[peer] || hands[peer]?.userId, on } });
  async function toggleWebinar() {
    const on = !webinar;
    const { error } = await supabase.rpc('meet_set_webinar', { p_meeting: meeting.id, p_on: on });
    if (error) { setNote(error.message); return; }
    webinarRef.current = on; setWebinar(on);
    chRef.current?.send({ type: 'broadcast', event: 'webinar', payload: { on } });
  }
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
  const tiles = Object.keys(roster).filter((p) => !webinar || stageMap[p]);
  const recOn = recording || Object.values(recPeers).some((p) => p.on);
  recPeople.current = [
    ...(consent === 'yes' && (onStage || sharing) ? [{ key: 'me', name: me.name, stream: local, sound: localRef.current, on: cam || sharing, screen: sharing }] : []),
    ...tiles.filter((p) => recPeers[p]?.yes).map((p) => ({ key: p, name: roster[p], stream: remotes[p]?.stream, on: true, screen: !!sharers[p] || screenPeers.current.has(p) })),
  ];
  const audience = webinar ? Object.keys(roster).filter((p) => !stageMap[p]).length + (onStage ? 0 : 1) : 0;

  return (
    <div className={`room ${Object.keys(sharers).length || sharing ? 'wide' : ''}`}>
      <div className="room-head">
        <div><b>📹 {meeting.title}</b><div className="muted" style={{ fontSize: '.85rem' }}>{joined ? `${count} in the room${webinar ? ` · 🎤 Webinar · ${audience} watching` : ''}` : meeting.status === 'ended' ? 'This meeting has ended' : 'Ready when you are'}</div></div>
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
          <p><b>📝 This meeting is written down automatically.</b> What you say while your microphone is on is saved as text for everyone in the meeting. By joining, you agree to that. Anyone can press Stop transcribing.</p>
          <p><b>🎬 Meetings are recorded for training.</b> After you join, a button asks if you approve. If you say no, you can still take part, and you are left out of the video.</p>
          <button className="btn" onClick={join} disabled={joining}>{joining ? 'Opening the room…' : `Join ${webinar ? 'webinar' : meeting.kind === 'call' ? 'call' : 'meeting'}`}</button>
          {webinar && !isHost && <p className="muted" style={{ fontSize: '.85rem' }}>This is a webinar: you join to watch and listen. You can raise your hand to speak or ask questions.</p>}
          <p className="muted" style={{ fontSize: '.85rem' }}>{webinar ? 'Webinars work best with a few speakers and up to about 25 viewers.' : 'Works best with up to about 6 people.'} Use Chrome, Edge, Safari or Firefox. On an iPhone use Safari, and on Android use Chrome.</p>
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
                    <Tile key="me" stream={local} name={`${me.name} (you)`} muted mirror={!sharing && facing === 'user'} off={!cam && !sharing} screen={sharing} />
                    {tiles.map((p) => <Tile key={p} stream={remotes[p]?.stream} version={remotes[p]?.v} state={states[p]} name={roster[p]} screen={!!sharers[p]} />)}
                  </div>
                </>
              );
            }
            const spot = tiles.find((p) => sharers[p]);
            const mine = onStage || sharing ? <Tile key="me" stream={local} name={`${me.name} (you)`} muted mirror={!sharing && facing === 'user'} off={!cam && !sharing} screen={sharing} /> : null;
            const tile = (p, big) => <Tile key={p} stream={remotes[p]?.stream} version={remotes[p]?.v} state={states[p]} name={roster[p]} screen={!!sharers[p]} big={big} />;
            if (spot) {
              return (
                <>
                  <div className="spotlight">{tile(spot, true)}</div>
                  <div className="filmstrip">{mine}{tiles.filter((p) => p !== spot).map((p) => tile(p))}</div>
                </>
              );
            }
            return <div className={`grid-video n${Math.min(tiles.length + (mine ? 1 : 0), 6) || 1}`}>{mine}{tiles.map((p) => tile(p))}{!mine && !tiles.length && <div className="tile"><div className="tile-off">🎤</div><span className="tile-name">Waiting for the speakers…</span></div>}</div>;
          })()}
          {roomTranscribing && showCaptions && (captions.length > 0 || interim) && (
            <div className="captions" aria-live="polite">
              {captions.map((c) => <p key={c.id}><b>{c.name}:</b> {c.text}</p>)}
              {interim && <p className="interim"><b>{me.name}:</b> {interim}</p>}
            </div>
          )}
          {asking && createPortal(
            <div className="rec-ask" role="dialog" aria-modal="true" aria-labelledby="rec-ask-t">
              <div className="card">
                <h2 id="rec-ask-t" style={{ marginTop: 0 }}>🎬 This meeting is recorded</h2>
                <p>We save meetings for training. The video goes privately to the Owner and Admin. After they review it, they may share it in the Study Hall Café or use it as ConVo Neighborhood content.</p>
                <p>If you don’t approve, you can stay in the meeting. Your picture and voice are left out of the video.</p>
                <div className="row-actions"><button type="button" className="btn" autoFocus onClick={() => answer(true)}>✅ I approve</button><button type="button" className="btn ghost" onClick={() => answer(false)}>Don’t record me</button></div>
              </div>
            </div>
          , document.body)}
          {recOn && <p className="room-tip" role="status"><span className="rec-dot" /><b>Recording for training.</b> {consent === 'yes' ? 'You approved, so you are in the video.' : 'You are not in the video.'}</p>}
          {count === 1 && <p className="room-tip">You are the only one here. Your own picture is all you will see until someone joins. Use the share button above to send them the link.</p>}
          {roomTranscribing && (
            <p className="room-tip"><span className="rec-dot" />Transcriber is on — what people say is written down for everyone in this meeting.
              {!canTranscribe && ' Your device can’t transcribe, so your own words won’t be written down (use Chrome or Safari on a computer, Chrome on Android, or Safari on an iPhone).'}
              {canTranscribe && !mic && ' You are muted, so nothing of yours is being written.'}
              {' '}<button type="button" className="btn ghost sm" onClick={() => setShowCaptions((x) => !x)}>{showCaptions ? 'Hide captions' : 'Show captions'}</button></p>
          )}
          {sharing && <p className="room-tip">🖥 You are sharing your screen. Everyone sees it large. For the sharpest text, share one window or tab and make your text a little bigger (Ctrl/Cmd +).</p>}
          {!tiles.length && <p className="room-tip">Waiting for others to join… Press 🔗 Share link above and send it to the people you want here.</p>}
          {webinar && isHost && Object.keys(hands).length > 0 && (
            <div className="room-tip" role="status"><b>✋ Raised hands:</b>{' '}
              {Object.entries(hands).map(([p, h]) => <span key={p} style={{ marginRight: 8 }}>{h.name} <button type="button" className="btn sm" onClick={() => setStage(p, true)}>Let speak</button></span>)}
            </div>
          )}
          {webinar && isHost && tiles.some((p) => peerUsers[p] && peerUsers[p] !== me.id) && (
            <p className="room-tip"><b>On stage:</b>{' '}
              {tiles.map((p) => <span key={p} style={{ marginRight: 8 }}>{roster[p]} <button type="button" className="btn ghost sm" onClick={() => setStage(p, false)}>Back to audience</button></span>)}
            </p>
          )}
          {questions.length > 0 && (
            <div className="room-tip" aria-live="polite"><b>❓ Questions</b>
              {questions.map((q) => <div key={q.id}><b>{q.name}:</b> {q.text}</div>)}
            </div>
          )}
          {invited && !onStage && <p className="room-tip"><button type="button" className="btn" onClick={goOnStage}>🎤 Go on stage</button> Your camera and microphone turn on and everyone can see and hear you.</p>}
          <div className="room-controls" role="toolbar" aria-label="Call controls">
            {onStage && <button className={`ctl ${mic ? '' : 'off'}`} onClick={toggleMic} disabled={!localRef.current?.getAudioTracks().length} aria-pressed={!mic}>
              <span className="ctl-ico">{mic ? '🎙' : '🔇'}</span><span>{mic ? 'Mute' : 'Unmute'}</span>
            </button>}
            {onStage && <button className={`ctl ${cam ? '' : 'off'}`} onClick={toggleCam} disabled={!localRef.current?.getVideoTracks().length} aria-pressed={!cam}>
              <span className="ctl-ico">{cam ? '📷' : '🚫'}</span><span>{cam ? 'Camera off' : 'Camera on'}</span>
            </button>}
            {touch && onStage && cam && !sharing && (
              <button className="ctl" onClick={flipCam}><span className="ctl-ico">🔄</span><span>Flip camera</span></button>
            )}
            {webinar && !onStage && (
              <button className={`ctl ${myHand ? 'on' : ''}`} onClick={toggleHand} aria-pressed={myHand}>
                <span className="ctl-ico">✋</span><span>{myHand ? 'Lower hand' : 'Raise hand'}</span>
              </button>
            )}
            {webinar && onStage && !isHost && (
              <button className="ctl" onClick={leaveStage}><span className="ctl-ico">🪑</span><span>Leave stage</span></button>
            )}
            {webinar && <button className="ctl" onClick={askQuestion}><span className="ctl-ico">❓</span><span>Ask a question</span></button>}
            {isHost && (
              <button className={`ctl ${webinar ? 'on' : ''}`} onClick={toggleWebinar} aria-pressed={webinar}
                title="Webinar mode: only you and the people you invite on stage can talk; everyone else watches, raises a hand or asks questions">
                <span className="ctl-ico">🎤</span><span>{webinar ? 'Webinar on' : 'Webinar mode'}</span>
              </button>
            )}
            {nativeShare && (
              <button className={`ctl ${nativeSharing ? 'on' : ''}`} onClick={toggleNativeShare} aria-pressed={nativeSharing}>
                <span className="ctl-ico">{nativeSharing ? '⏹' : '📱'}</span><span>{nativeSharing ? 'Stop sharing' : 'Share screen'}</span>
              </button>
            )}
            {onStage && !nativeShare && (typeof navigator === 'undefined' || navigator.mediaDevices?.getDisplayMedia) && (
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
            {onStage && !asking && <button className={`ctl ${consent === 'yes' ? 'on' : ''}`} onClick={() => (consent === 'yes' ? answer(false) : setAsking(true))} aria-pressed={consent === 'yes'} title="Choose if you are in the training video">
              <span className="ctl-ico">🎬</span><span>{consent === 'yes' ? 'Stop recording me' : 'Record me'}</span>
            </button>}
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
