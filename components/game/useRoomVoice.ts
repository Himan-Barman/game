'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type Signal = { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
type VoiceMessage = { type: 'voicePeers'; ids: string[] } | { type: 'voiceSignal'; from: string; signal: Signal };
type Peer = { connection: RTCPeerConnection; audio: HTMLAudioElement; pending: RTCIceCandidateInit[] };

export function useRoomVoice(roomCode: string | undefined, playerId: string | undefined, send: (message: object) => void) {
  const peers = useRef(new Map<string, Peer>());
  const stream = useRef<MediaStream | null>(null);
  const servers = useRef<RTCIceServer[]>([]);
  const selectedIds = useRef<string[]>([]);
  const allowedIds = useRef(new Set<string>());
  const generation = useRef(0);
  const starting = useRef(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [connected, setConnected] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const closePeer = useCallback((id: string) => {
    const peer = peers.current.get(id);
    if (!peer) return;
    peers.current.delete(id);
    peer.connection.close();
    peer.audio.pause();
    peer.audio.srcObject = null;
    setConnected(previous => previous.filter(value => value !== id));
  }, []);

  const stop = useCallback(() => {
    generation.current++;
    starting.current = false;
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    selectedIds.current = [];
    allowedIds.current.clear();
    for (const id of peers.current.keys()) closePeer(id);
    setSelected([]);
    setConnected([]);
    setBusy(false);
    setError('');
  }, [closePeer]);

  useEffect(() => () => {
    if (roomCode && stream.current) send({ type: 'voiceLeave' });
    stop();
  }, [roomCode, playerId, send, stop]);

  const toggle = async (id: string) => {
    if (!roomCode || !playerId || id === playerId || starting.current) return;
    setError('');
    const current = selectedIds.current;
    const next = current.includes(id) ? current.filter(value => value !== id) : [...current, id];

    if (!next.length) {
      send({ type: 'voiceLeave' });
      stop();
      return;
    }

    if (!stream.current) {
      const attempt = generation.current;
      starting.current = true;
      setBusy(true);
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access requires a secure connection.');
        const response = await fetch('/api/voice-config');
        if (!response.ok) throw new Error('Voice is unavailable.');
        const configuration = await response.json() as { iceServers?: RTCIceServer[] };
        if (!configuration.iceServers) throw new Error('Voice is unavailable.');
        if (attempt !== generation.current) return;
        const media = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (attempt !== generation.current) {
          media.getTracks().forEach(track => track.stop());
          return;
        }
        servers.current = configuration.iceServers;
        stream.current = media;
      } catch (failure) {
        if (attempt === generation.current) {
          const issue = failure as Error;
          setError(issue.name === 'NotAllowedError' ? 'Allow microphone access to use voice.' : issue.message);
        }
        return;
      } finally {
        if (attempt === generation.current) {
          starting.current = false;
          setBusy(false);
        }
      }
    }

    selectedIds.current = next;
    setSelected(next);
    if (!next.includes(id)) {
      allowedIds.current.delete(id);
      closePeer(id);
    }
    send({ type: 'voiceJoin', recipients: next });
  };

  const makePeer = useCallback((id: string) => {
    const existing = peers.current.get(id);
    if (existing) return existing;
    const connection = new RTCPeerConnection({ iceServers: servers.current });
    const audio = new Audio();
    audio.autoplay = true;
    const peer: Peer = { connection, audio, pending: [] };
    peers.current.set(id, peer);

    for (const track of stream.current?.getAudioTracks() ?? []) connection.addTrack(track, stream.current!);
    connection.onicecandidate = event => {
      if (event.candidate && peers.current.get(id) === peer) {
        send({ type: 'voiceSignal', to: id, signal: { candidate: event.candidate.toJSON() } });
      }
    };
    connection.ontrack = event => {
      if (peers.current.get(id) !== peer) return;
      audio.srcObject = event.streams[0] ?? new MediaStream([event.track]);
      void audio.play().catch(() => {
        if (peers.current.get(id) === peer) setError('Voice playback was blocked by your browser.');
      });
    };
    connection.onconnectionstatechange = () => {
      if (peers.current.get(id) !== peer) return;
      if (connection.connectionState === 'connected') setConnected(previous => [...new Set([...previous, id])]);
      if (connection.connectionState === 'failed') {
        closePeer(id);
        setError('Voice could not connect. Mute and unmute this player to retry.');
      }
    };
    return peer;
  }, [closePeer, send]);

  const receive = useCallback(async (message: VoiceMessage) => {
    if (!stream.current || !playerId) return;
    const sendDescription = (id: string, peer: Peer) => {
      if (peers.current.get(id) !== peer) return;
      send({ type: 'voiceSignal', to: id, signal: { description: peer.connection.localDescription } });
    };
    try {
      if (message.type === 'voicePeers') {
        const ids = new Set(message.ids.filter(id => selectedIds.current.includes(id)));
        allowedIds.current = ids;
        for (const id of peers.current.keys()) if (!ids.has(id)) closePeer(id);
        for (const id of ids) {
          if (!allowedIds.current.has(id) || peers.current.has(id) || playerId >= id) continue;
          const peer = makePeer(id);
          await peer.connection.setLocalDescription(await peer.connection.createOffer());
          sendDescription(id, peer);
        }
        return;
      }
      const { from, signal } = message;
      if (!allowedIds.current.has(from)) return;
      const peer = makePeer(from);
      if (signal.description) {
        await peer.connection.setRemoteDescription(signal.description);
        for (const candidate of peer.pending.splice(0)) await peer.connection.addIceCandidate(candidate);
        if (signal.description.type === 'offer') {
          await peer.connection.setLocalDescription(await peer.connection.createAnswer());
          sendDescription(from, peer);
        }
      }
      if (signal.candidate) {
        if (peer.connection.remoteDescription) await peer.connection.addIceCandidate(signal.candidate);
        else peer.pending.push(signal.candidate);
      }
    } catch {
      if (stream.current) setError('Voice could not connect. Mute and unmute this player to retry.');
    }
  }, [closePeer, makePeer, playerId, send]);

  return { selected, connected, error, busy, toggle, receive, stop };
}

export type RoomVoice = ReturnType<typeof useRoomVoice>;
