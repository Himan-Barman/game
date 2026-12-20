'use client';

import { useEffect, useState } from 'react';
import { Headphones, MessageCircle, Send, X } from 'lucide-react';
import { AudiencePicker } from './AudiencePicker';
import { VoicePanel } from './VoicePanel';
import { PlayerAvatar } from '@/components/ui';
import { request } from '@/lib/api-client';
import type { Room } from '@/lib/game-types';
import type { RoomVoice } from './useRoomVoice';

export function MatchRoomPanel({room,voice,playerId,panel,input,error,onClose,onInput,onSend}:{room:Room;voice:RoomVoice;playerId?:string;panel:'chat'|'voice'|null;input:string;error:string;onClose:()=>void;onInput:(text:string)=>void;onSend:(text:string,recipients?:string[])=>void}) {
  const [audience,setAudience]=useState<string[]|null>(null);
  const [muted,setMuted]=useState<string[]>([]);
  const [notice,setNotice]=useState('');
  useEffect(()=>{setAudience(previous=>previous?.filter(id=>room.members.some(member=>member.id===id))??null);},[room.members]);
  const messages=room.chat.filter(message=>!muted.includes(message.playerId ?? message.name));
  const act=async(path:string,data:unknown)=>{try{await request(path,data);setNotice(path==='report'?'Report sent for review.':'Player blocked.');}catch(error){setNotice((error as Error).message);}};
  const submit=(text:string)=>{if(text.trim() && (audience===null||audience.length))onSend(text,audience??undefined);};
  return <><button className={`chat-scrim ${panel?'is-open':''}`} onClick={onClose} aria-label="Close match panel"/>
    <aside className={`match-side match-room-panel ${panel?'is-open':''}`} aria-label={panel==='voice'?'Voice room':'Match chat'}>
      <header className="match-side__heading"><div className="match-side__title">{panel==='voice'?<Headphones size={19}/>:<MessageCircle size={19}/>}<div><small>MATCH ROOM</small><h2>{panel==='voice'?'Voice':'Chat'}</h2></div></div><button className="match-side__close" onClick={onClose} aria-label="Close panel"><X size={21}/></button></header>
      {panel==='voice'?<VoicePanel voice={voice} room={room} playerId={playerId}/>:<>
        <div className="chat-list" aria-live="polite">{messages.length?messages.map(message=><div key={message.id} className="chat-message"><PlayerAvatar name={message.name} color="#7bb5ff" size="sm"/><div><span><strong>{message.name}</strong><time>{new Date(message.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time></span>{message.recipients && <small className="chat-message__audience">To {message.recipients.map(id=>room.members.find(member=>member.id===id)?.name ?? 'player').join(', ')}</small>}<p>{message.text}</p>{message.playerId!==playerId && <details className="chat-message-actions"><summary aria-label={`Actions for ${message.name}'s message`}>More</summary><button onClick={()=>setMuted(previous=>[...previous,message.playerId ?? message.name])}>Mute chat</button>{message.playerId && <button onClick={()=>act('block',{id:message.playerId,blocked:true})}>Block player</button>}<button onClick={()=>{const reason=window.prompt('What should our moderation team review?');if(reason)void act('report',{messageId:message.id,reason});}}>Report</button></details>}</div></div>):<div className="chat-empty"><MessageCircle size={24}/><strong>No messages yet</strong><p>Say hello to start the conversation.</p></div>}</div>
        {!!muted.length && <button className="chat-unmute" onClick={()=>setMuted([])}>Unmute chat ({muted.length})</button>}
        <AudiencePicker room={room} playerId={playerId} label="Send to" value={audience} onChange={setAudience}/>
        <form className="chat-entry" onSubmit={event=>{event.preventDefault();submit(input);}}><input value={input} onChange={event=>onInput(event.target.value)} maxLength={160} aria-label="Chat message" placeholder="Write a message"/><button aria-label="Send message" disabled={!input.trim()||Boolean(audience&&!audience.length)}><Send size={18}/></button></form>
        {(error||notice)&&<p className="ui-error" role="status">{error||notice}</p>}
      </>}
    </aside></>;
}
