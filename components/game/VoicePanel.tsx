'use client';
import { Mic, MicOff, Headphones } from 'lucide-react';
import type { RoomVoice } from './useRoomVoice';
import type { Room } from '@/lib/game-types';
export function VoicePanel({voice,room,playerId}:{voice:RoomVoice;room:Room;playerId?:string}) {
  return <details className="voice-panel"><summary><Headphones size={16}/> Room voice <span>{voice.joined?`${voice.connected.length+1} connected`:'Microphone off'}</span></summary>
    {!voice.joined?<button className="ui-button ui-button--secondary" disabled={voice.busy} onClick={voice.join}>{voice.busy?'Connecting…':'Enable microphone'}</button>:<>
      <div className="voice-actions"><button onClick={voice.toggleMute}>{voice.muted?<MicOff size={16}/>:<Mic size={16}/>} {voice.muted?'Unmute':'Mute'}</button><button onClick={voice.leave}>Leave voice</button></div>
      <label className="voice-push"><input type="checkbox" checked={voice.pushToTalk} onChange={voice.togglePush}/>Push to talk</label>
      {voice.pushToTalk && <button className="voice-talk" onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);voice.talk(true);}} onPointerUp={()=>voice.talk(false)} onPointerCancel={()=>voice.talk(false)} onKeyDown={event=>{if(event.key===' ' || event.key==='Enter'){event.preventDefault();voice.talk(true);}}} onKeyUp={()=>voice.talk(false)} onBlur={()=>voice.talk(false)}>Hold to speak</button>}
      {room.members.filter(member=>member.id===playerId || voice.connected.includes(member.id)).map(member=><label className="voice-person" key={member.id}><span><i className={voice.speaking.includes(member.id)?'is-speaking':''}/>{member.name}</span>{member.id!==playerId && <input aria-label={`${member.name} volume`} type="range" min="0" max="1" step="0.05" defaultValue="1" onChange={event=>voice.volume(member.id,Number(event.target.value))}/>}</label>)}
    </>}{voice.error && <p role="alert">{voice.error}</p>}
  </details>;
}
