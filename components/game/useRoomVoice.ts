'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceAudience, VoiceControl, VoiceLink } from '@/lib/game-types';

type Signal = { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
type VoiceMessage = { type: 'voicePeers'; links: VoiceLink[] } | { type: 'voiceSignal'; from: string; signal: Signal };
type Peer = {
  connection: RTCPeerConnection;
  pending: RTCIceCandidateInit[];
  remote?: MediaStream;
  playback?: MediaStreamAudioSourceNode;
};
const mutedAudience: VoiceAudience = { microphone: [], speaker: [] };

export function useRoomVoice(roomCode: string | undefined, playerId: string | undefined, send: (message: object) => void) {
  const peers = useRef(new Map<string, Peer>());
  const microphone = useRef<MediaStream | null>(null);
  const speaker = useRef<AudioContext | null>(null);
  const servers = useRef<RTCIceServer[] | null>(null);
  const selected = useRef<VoiceAudience>(mutedAudience);
  const allowed = useRef(new Map<string, VoiceLink>());
  const generation = useRef(0);
  const starting = useRef(false);
  const [audience, setAudience] = useState<VoiceAudience>(mutedAudience);
  const [links, setLinks] = useState<VoiceLink[]>([]);
  const [connected, setConnected] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<VoiceControl | null>(null);

  const closePeer = useCallback((id: string) => {
    const peer = peers.current.get(id);
    if (!peer) return;
    peers.current.delete(id);
    peer.playback?.disconnect();
    peer.connection.close();
    setConnected(previous => previous.filter(value => value !== id));
  }, []);

  const stop = useCallback(() => {
    generation.current++;
    starting.current = false;
    for (const id of peers.current.keys()) closePeer(id);
    microphone.current?.getTracks().forEach(track => track.stop());
    microphone.current = null;
    void speaker.current?.close().catch(() => {});
    speaker.current = null;
    selected.current = mutedAudience;
    allowed.current.clear();
    setAudience(mutedAudience);
    setLinks([]);
    setConnected([]);
    setBusy(null);
    setError('');
  }, [closePeer]);

  useEffect(() => () => {
    if (roomCode && (selected.current.microphone.length || selected.current.speaker.length)) send({ type: 'voiceLeave' });
    stop();
  }, [roomCode, playerId, send, stop]);

  const directions = useCallback((id: string) => {
    const link = allowed.current.get(id);
    return {
      sendAudio: Boolean(link?.sendAudio && selected.current.microphone.includes(id)),
      receiveAudio: Boolean(link?.receiveAudio && selected.current.speaker.includes(id)),
    };
  }, []);

  const syncAudio = useCallback(async (id: string, peer: Peer) => {
    if (peers.current.get(id) !== peer) return;
    const { sendAudio, receiveAudio } = directions(id);
    if (!receiveAudio && peer.playback) {
      peer.playback.disconnect();
      peer.playback = undefined;
    }
    if (receiveAudio && peer.remote && speaker.current && !peer.playback) {
      peer.playback = speaker.current.createMediaStreamSource(peer.remote);
      peer.playback.connect(speaker.current.destination);
    }
    const sender = peer.connection.getTransceivers()[0]?.sender;
    const track = sendAudio ? microphone.current?.getAudioTracks()[0] ?? null : null;
    if (sender && sender.track !== track) await sender.replaceTrack(track);
  }, [directions]);

  const syncPeer = useCallback((id: string, peer: Peer) => {
    const { sendAudio, receiveAudio } = directions(id);
    if (!sendAudio && !receiveAudio) {
      closePeer(id);
      return;
    }
    void syncAudio(id, peer).catch(() => {
      if (peers.current.get(id) === peer) setError('Could not update voice for this player.');
    });
  }, [closePeer, directions, syncAudio]);

  const applyAudience = (update: VoiceAudience) => {
    selected.current = update;
    setAudience(update);
    if (!update.microphone.length) {
      microphone.current?.getTracks().forEach(track => track.stop());
      microphone.current = null;
    }
    for (const [id,peer] of peers.current) syncPeer(id,peer);
    if (!update.speaker.length) {
      void speaker.current?.close().catch(() => {});
      speaker.current = null;
    }
    if (update.microphone.length || update.speaker.length) send({ type: 'voiceJoin', ...update });
    else send({ type: 'voiceLeave' });
  };

  const mute = (control: VoiceControl) => applyAudience({ ...selected.current, [control]: [] });

  const toggle = async (control: VoiceControl, id: string) => {
    if (!roomCode || !playerId || id === playerId || starting.current) return;
    setError('');
    const current = selected.current[control];
    const disabling = current.includes(id);
    const next = disabling ? current.filter(value => value !== id) : [...current, id];

    if (!disabling && (!servers.current || (control === 'microphone' ? !microphone.current : !speaker.current))) {
      const attempt = generation.current;
      starting.current = true;
      setBusy(control);
      try {
        if (control === 'speaker') {
          speaker.current ??= new AudioContext();
          await speaker.current.resume();
        }
        if (!servers.current) {
          const response = await fetch('/api/voice-config');
          if (!response.ok) throw new Error('Voice is unavailable.');
          const configuration = await response.json() as { iceServers?: RTCIceServer[] };
          if (!configuration.iceServers) throw new Error('Voice is unavailable.');
          if (attempt !== generation.current) return;
          servers.current = configuration.iceServers;
        }
        if (attempt !== generation.current) return;
        if (control === 'microphone' && !microphone.current) {
          if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access requires a secure connection.');
          const media = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          });
          if (attempt !== generation.current) {
            media.getTracks().forEach(track => track.stop());
            return;
          }
          microphone.current = media;
        }
      } catch (failure) {
        if (attempt === generation.current) {
          const issue = failure as Error;
          setError(control === 'microphone' && issue.name === 'NotAllowedError' ? 'Allow microphone access to speak.' : issue.message);
        }
        return;
      } finally {
        if (attempt === generation.current) {
          starting.current = false;
          setBusy(null);
        }
      }
    }

    applyAudience({ ...selected.current, [control]: next });
  };

  const makePeer = useCallback((id: string) => {
    const existing = peers.current.get(id);
    if (existing) return existing;
    const connection = new RTCPeerConnection({ iceServers: servers.current ?? [] });
    const peer: Peer = { connection, pending: [] };
    peers.current.set(id, peer);
    connection.onicecandidate = event => {
      if (event.candidate && peers.current.get(id) === peer) {
        send({ type: 'voiceSignal', to: id, signal: { candidate: event.candidate.toJSON() } });
      }
    };
    connection.ontrack = event => {
      if (peers.current.get(id) !== peer) return;
      peer.remote = event.streams[0] ?? new MediaStream([event.track]);
      syncPeer(id, peer);
    };
    connection.onconnectionstatechange = () => {
      if (peers.current.get(id) !== peer) return;
      if (connection.connectionState === 'connected') setConnected(previous => [...new Set([...previous, id])]);
      if (connection.connectionState === 'failed') {
        closePeer(id);
        setError('Voice could not connect. Toggle this player to retry.');
      }
    };
    return peer;
  }, [closePeer, send, syncPeer]);

  const receive = useCallback(async (message: VoiceMessage) => {
    if (!playerId || !servers.current) return;
    const sendDescription = (id: string, peer: Peer) => {
      if (peers.current.get(id) !== peer) return;
      send({ type: 'voiceSignal', to: id, signal: { description: peer.connection.localDescription } });
    };
    try {
      if (message.type === 'voicePeers') {
        allowed.current = new Map(message.links.map(link => [link.id, link]));
        setLinks(message.links);
        for (const [id, peer] of peers.current) syncPeer(id, peer);
        for (const { id } of message.links) {
          const { sendAudio, receiveAudio } = directions(id);
          if ((!sendAudio && !receiveAudio) || peers.current.has(id) || playerId >= id) continue;
          const peer = makePeer(id);
          peer.connection.addTransceiver('audio', { direction: 'sendrecv' });
          await syncAudio(id, peer);
          await peer.connection.setLocalDescription(await peer.connection.createOffer());
          sendDescription(id, peer);
        }
        return;
      }
      const { from, signal } = message;
      const { sendAudio, receiveAudio } = directions(from);
      if (!sendAudio && !receiveAudio) return;
      const peer = makePeer(from);
      if (signal.description) {
        await peer.connection.setRemoteDescription(signal.description);
        for (const candidate of peer.pending.splice(0)) await peer.connection.addIceCandidate(candidate);
        if (signal.description.type === 'offer') {
          const audio = peer.connection.getTransceivers()[0];
          if (audio) audio.direction = 'sendrecv';
          await syncAudio(from, peer);
          await peer.connection.setLocalDescription(await peer.connection.createAnswer());
          sendDescription(from, peer);
        }
      }
      if (signal.candidate) {
        if (peer.connection.remoteDescription) await peer.connection.addIceCandidate(signal.candidate);
        else peer.pending.push(signal.candidate);
      }
    } catch {
      if (selected.current.microphone.length || selected.current.speaker.length) {
        setError('Voice could not connect. Toggle this player to retry.');
      }
    }
  }, [directions, makePeer, playerId, send, syncAudio, syncPeer]);

  return { audience, links, connected, error, busy, toggle, mute, receive, stop };
}

export type RoomVoice = ReturnType<typeof useRoomVoice>;
