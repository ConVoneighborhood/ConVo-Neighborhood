// Native screen sharing for CVN meetings (Android).
// Web pages can't capture a phone's screen, so the app does it: it captures the screen with WebRTC and
// joins the same private meeting room (Supabase Realtime channel `meet:<id>`) as an extra "screen"
// participant that only sends video. Everyone in the meeting sees it large, like a computer screen share.
import 'react-native-url-polyfill/auto';
import { mediaDevices, RTCPeerConnection, RTCSessionDescription, RTCIceCandidate } from '@daily-co/react-native-webrtc';
import { createClient } from '@supabase/supabase-js';

let current = null;

export function isSharing() { return !!current; }

export async function stopScreenShare() {
  const c = current;
  current = null;
  if (!c) return;
  try { c.pcs.forEach((e) => e.pc.close()); } catch {}
  try { c.stream.getTracks().forEach((t) => t.stop()); } catch {}
  try { await c.channel.untrack(); } catch {}
  try { await c.supabase.removeChannel(c.channel); } catch {}
  c.onState?.(false);
}

export async function startScreenShare(opts, onState) {
  if (current) await stopScreenShare();
  const { meetingId, userId, name, accessToken, iceServers, supabaseUrl, supabaseKey } = opts;
  if (!meetingId || !accessToken || !supabaseUrl || !supabaseKey) throw new Error('Missing meeting details.');

  // Android asks "Start recording or casting?"; the app's screen-capture service runs while sharing.
  const stream = await mediaDevices.getDisplayMedia({ video: true, audio: false });
  const track = stream.getVideoTracks()[0];
  if (!track) throw new Error('No screen picture was captured.');

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  supabase.realtime.setAuth(accessToken);
  const myPeer = `${userId}:screen-${Math.random().toString(36).slice(2, 8)}`;
  const channel = supabase.channel(`meet:${meetingId}`, {
    config: { private: true, broadcast: { self: false }, presence: { key: myPeer } },
  });
  const pcs = new Map();
  const c = { supabase, channel, stream, pcs, onState };
  current = c;

  const send = (payload) => channel.send({ type: 'broadcast', event: 'signal', payload: { ...payload, from: myPeer, screen: true } });

  async function offer(peer, entry) {
    try {
      const o = await entry.pc.createOffer({});
      await entry.pc.setLocalDescription(o);
      send({ to: peer, description: { type: o.type, sdp: o.sdp } });
    } catch (e) { console.warn('offer', e); }
  }

  function getPeer(peer) {
    if (pcs.has(peer)) return pcs.get(peer);
    const pc = new RTCPeerConnection({ iceServers: iceServers || [{ urls: 'stun:stun.l.google.com:19302' }] });
    const entry = { pc };
    pcs.set(peer, entry);
    pc.addTrack(track, stream);
    pc.addEventListener('icecandidate', (ev) => {
      if (ev.candidate) send({ to: peer, candidate: ev.candidate.toJSON ? ev.candidate.toJSON() : ev.candidate });
    });
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed') { try { pc.restartIce?.(); } catch {} offer(peer, entry); }
    });
    // Keep the shared picture sharp for reading text.
    try {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      const p = sender?.getParameters?.();
      if (p) {
        if (!p.encodings || !p.encodings.length) p.encodings = [{}];
        p.encodings[0].maxBitrate = 2_500_000;
        p.degradationPreference = 'maintain-resolution';
        sender.setParameters(p).catch(() => {});
      }
    } catch {}
    offer(peer, entry);
    return entry;
  }

  function closePeer(peer) {
    const e = pcs.get(peer);
    if (e) { try { e.pc.close(); } catch {} pcs.delete(peer); }
  }

  channel
    .on('broadcast', { event: 'signal' }, async ({ payload }) => {
      const { from, to, description, candidate } = payload || {};
      if (to !== myPeer || from === myPeer) return;
      const entry = pcs.get(from);
      if (!entry) return; // we always start the conversation, so answers only come from known people
      try {
        if (description && description.type === 'answer') {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(description));
        } else if (description && description.type === 'offer') {
          // Someone renegotiated with us: answer it.
          await entry.pc.setRemoteDescription(new RTCSessionDescription(description));
          const a = await entry.pc.createAnswer();
          await entry.pc.setLocalDescription(a);
          send({ to: from, description: { type: a.type, sdp: a.sdp } });
        } else if (candidate) {
          await entry.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
        }
      } catch (e) { console.warn('signal', e); }
    })
    .on('broadcast', { event: 'end' }, () => { stopScreenShare(); })
    .on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState();
      const people = Object.keys(state).filter((k) => {
        if (k === myPeer) return false;
        const meta = state[k]?.[state[k].length - 1] || {};
        return !meta.screen && meta.userId !== userId; // not other screen shares, and not my own camera window
      });
      people.forEach((p) => getPeer(p));
      [...pcs.keys()].forEach((p) => { if (!people.includes(p)) closePeer(p); });
    });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Could not reach the meeting room. Check your connection.')), 15000);
    channel.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        clearTimeout(timer);
        await channel.track({ name: `${name || 'Member'} · phone screen`, userId, sharing: true, screen: true });
        resolve();
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(timer); reject(new Error('Could not join the meeting room to share.')); }
    });
  }).catch(async (e) => { await stopScreenShare(); throw e; });

  // Sharing ends if Android stops the capture (e.g. from the notification).
  track.addEventListener?.('ended', () => { stopScreenShare(); });
  onState?.(true);
}
