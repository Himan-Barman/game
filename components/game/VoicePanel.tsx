'use client';

import { Headphones, Mic, MicOff } from 'lucide-react';
import { AudiencePicker } from './AudiencePicker';
import type { RoomVoice } from './useRoomVoice';
import type { Room } from '@/lib/game-types';

export function VoicePanel({voice,room,playerId}:{voice:RoomVoice;room:Room;playerId?:string}) {
  return <div className="voice-panel">
    <div className="voice-panel__intro"><Headphones size={18}/><div><strong>Voice room</strong><span>{voice.joined?`${voice.connected.length+1} connected`:'Join to hear and speak with players'}</span></div></div>
    {!voice.joined?<button className="ui-button ui-button--secondary" disabled={voice.busy} onClick={voice.join}>{voice.busy?'Connecting...':'Join voice'}</button>:<>
      <div className="voice-actions"><button onClick={voice.toggleMute}>{voice.muted?<MicOff size={16}/>:<Mic size={16}/>} {voice.muted?'Unmute':'Mute'}</button><button onClick={voice.leave}>Leave voice</button></div>
      <AudiencePicker room={room} playerId={playerId} label="Hear from" value={voice.listenAudience} onChange={voice.setListen}/>
      <AudiencePicker room={room} playerId={playerId} label="Speak to" value={voice.speakAudience} onChange={voice.setSpeak}/>
      <label className="voice-push"><input type="checkbox" checked={voice.pushToTalk} onChange={voice.togglePush}/>Push to talk</label>
      {voice.pushToTalk && <button className="voice-talk" onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);voice.talk(true);}} onPointerUp={()=>voice.talk(false)} onPointerCancel={()=>voice.talk(false)} onKeyDown={event=>{if(event.key===' ' || event.key==='Enter'){event.preventDefault();voice.talk(true);}}} onKeyUp={()=>voice.talk(false)} onBlur={()=>voice.talk(false)}>Hold to speak</button>}
      <div className="voice-panel__people">{room.members.filter(member=>member.id===playerId || voice.connected.includes(member.id)).map(member=><label className="voice-person" key={member.id}><span><i className={voice.speaking.includes(member.id)?'is-speaking':''}/>{member.name}</span>{member.id!==playerId && <input aria-label={`${member.name} volume`} type="range" min="0" max="1" step="0.05" defaultValue="1" onChange={event=>voice.volume(member.id,Number(event.target.value))}/>}</label>)}</div>
    </>}{voice.error && <p role="alert">{voice.error}</p>}
  </div>;
}
