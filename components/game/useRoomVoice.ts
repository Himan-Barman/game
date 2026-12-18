'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

type Peer={connection:RTCPeerConnection;audio:HTMLAudioElement;pending:RTCIceCandidateInit[];analyser?:AnalyserNode};
export function useRoomVoice(roomCode:string|undefined,playerId:string|undefined,send:(message:object)=>void) {
  const peers=useRef(new Map<string,Peer>());
  const stream=useRef<MediaStream|null>(null);
  const context=useRef<AudioContext|null>(null);
  const localMeter=useRef<AnalyserNode|null>(null);
  const servers=useRef<RTCIceServer[]>([]);
  const active=useRef(false);
  const generation=useRef(0);
  const [joined,setJoined]=useState(false);
  const [muted,setMuted]=useState(false);
  const [pushToTalk,setPushToTalk]=useState(false);
  const [speaking,setSpeaking]=useState<string[]>([]);
  const [connected,setConnected]=useState<string[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const closePeer=useCallback((id:string)=>{
    const peer=peers.current.get(id);
    if(peer) {peer.connection.close();peer.audio.pause();peer.audio.srcObject=null;peer.audio.remove();peers.current.delete(id);}
    setConnected(previous=>previous.filter(value=>value!==id));
  },[]);
  const stop=useCallback(()=>{
    generation.current++;
    active.current=false;
    stream.current?.getTracks().forEach(track=>track.stop());stream.current=null;
    for(const id of peers.current.keys()) closePeer(id);
    void context.current?.close();context.current=null;localMeter.current=null;
    setJoined(false);setSpeaking([]);setMuted(false);setPushToTalk(false);
  },[closePeer]);
  useEffect(()=>()=>{send({type:'voiceLeave'});stop();},[roomCode,send,stop]);
  useEffect(()=>{
    if(!joined) return;
    const timer=window.setInterval(()=>{
      const loud:string[]=[];
      const measure=(id:string,analyser?:AnalyserNode|null)=>{
        if(!analyser) return;
        const values=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(values);
        if(Math.sqrt(values.reduce((sum,value)=>sum+(value-128)**2,0)/values.length)>5) loud.push(id);
      };
      if(stream.current?.getAudioTracks()[0]?.enabled && playerId) measure(playerId,localMeter.current);
      for(const [id,peer] of peers.current) measure(id,peer.analyser);
      setSpeaking(loud);
    },250);
    return ()=>window.clearInterval(timer);
  },[joined,playerId]);
  const join=async()=>{
    if(busy || active.current) return;
    setBusy(true);setError('');
    const attempt=generation.current;
    try {
      if(!navigator.mediaDevices?.getUserMedia) throw new Error('Voice needs a secure connection and microphone support.');
      const configuration=await fetch('/api/voice-config').then(response=>response.json());
      if(!configuration.iceServers) throw new Error('Voice is unavailable.');
      servers.current=configuration.iceServers;
      const media=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
      if(attempt!==generation.current) {media.getTracks().forEach(track=>track.stop());return;}
      stream.current=media;
      context.current=new AudioContext();await context.current.resume();
      const meter=context.current.createAnalyser();meter.fftSize=256;
      context.current.createMediaStreamSource(media).connect(meter);localMeter.current=meter;
      active.current=true;setJoined(true);setMuted(false);send({type:'voiceJoin'});
    } catch(error) {stop();setError((error as Error).name==='NotAllowedError'?'Microphone permission was denied. Enable it in your browser to join voice.':(error as Error).message);} finally {setBusy(false);}
  };
  const makePeer=useCallback((id:string)=>{
    const existing=peers.current.get(id);if(existing)return existing;
    const connection=new RTCPeerConnection({iceServers:servers.current});
    const audio=new Audio();audio.autoplay=true;
    const peer:Peer={connection,audio,pending:[]};peers.current.set(id,peer);
    for(const track of stream.current?.getTracks() ?? []) connection.addTrack(track,stream.current!);
    connection.onicecandidate=event=>{if(event.candidate)send({type:'voiceSignal',to:id,signal:{candidate:event.candidate.toJSON()}});};
    connection.ontrack=event=>{
      const media=event.streams[0] ?? new MediaStream([event.track]);audio.srcObject=media;
      void audio.play().catch(()=>setError('Tap Join voice again if your browser blocks audio playback.'));
      if(context.current) {peer.analyser=context.current.createAnalyser();peer.analyser.fftSize=256;context.current.createMediaStreamSource(media).connect(peer.analyser);}
    };
    connection.onconnectionstatechange=()=>{
      if(connection.connectionState==='connected') setConnected(previous=>[...new Set([...previous,id])]);
      if(connection.connectionState==='failed') {setError('A voice connection failed. Some networks require a configured TURN relay.');closePeer(id);}
    };
    return peer;
  },[closePeer,send]);
  const receive=useCallback(async(message:any)=>{
    if(!active.current || !playerId) return;
    try {
      if(message.type==='voicePeers') {
        const ids=(message.ids as string[]).filter(id=>id!==playerId);
        for(const id of peers.current.keys()) if(!ids.includes(id))closePeer(id);
        for(const id of ids) if(!peers.current.has(id) && playerId<id) {
          const peer=makePeer(id);await peer.connection.setLocalDescription(await peer.connection.createOffer());
          send({type:'voiceSignal',to:id,signal:{description:peer.connection.localDescription}});
        }
      }
      if(message.type==='voiceSignal') {
        const peer=makePeer(message.from);
        if(message.signal.description) {
          await peer.connection.setRemoteDescription(message.signal.description);
          for(const candidate of peer.pending) await peer.connection.addIceCandidate(candidate);peer.pending=[];
          if(message.signal.description.type==='offer') {await peer.connection.setLocalDescription(await peer.connection.createAnswer());send({type:'voiceSignal',to:message.from,signal:{description:peer.connection.localDescription}});}
        }
        if(message.signal.candidate) {
          if(peer.connection.remoteDescription) await peer.connection.addIceCandidate(message.signal.candidate);
          else peer.pending.push(message.signal.candidate);
        }
      }
    } catch {setError('Voice could not connect. Leave voice and try again.');}
  },[closePeer,makePeer,playerId,send]);
  const microphone=(enabled:boolean)=>stream.current?.getAudioTracks().forEach(track=>{track.enabled=enabled;});
  return {joined,muted,pushToTalk,speaking,connected,error,busy,join,receive,stop,
    leave:()=>{send({type:'voiceLeave'});stop();},
    toggleMute:()=>{microphone(muted && !pushToTalk);setMuted(!muted);},
    togglePush:()=>{microphone(pushToTalk && !muted);setPushToTalk(!pushToTalk);},
    talk:(pressed:boolean)=>{if(pushToTalk && !muted) microphone(pressed);},
    volume:(id:string,value:number)=>{const peer=peers.current.get(id);if(peer)peer.audio.volume=value;},
  };
}
export type RoomVoice=ReturnType<typeof useRoomVoice>;
