'use client';
import { useState } from 'react';
import { MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { Eyebrow, PlayerAvatar } from '@/components/ui';
import type { Room } from '@/lib/game-types';
import type { RoomVoice } from './useRoomVoice';
import { VoicePanel } from './VoicePanel';
import { request } from '@/lib/api-client';

const quickMessages=['Good luck!','Nice move!','Well played!','Your turn!'];
export function ChatPanel({voice,playerId,room,event,open,input,error,onClose,onInput,onSend}:{voice:RoomVoice;playerId?:string;room:Room;event:string;open:boolean;input:string;error:string;onClose:()=>void;onInput:(text:string)=>void;onSend:(text:string)=>void}) {
  const [muted,setMuted]=useState<string[]>([]);
  const [notice,setNotice]=useState('');
  const act=async(path:string,data:unknown)=>{try{await request(path,data);setNotice(path==='report'?'Report sent for review.':'Player blocked.');}catch(error){setNotice((error as Error).message);}};
  const messages=room.chat.filter(message=>!muted.includes(message.playerId ?? message.name));
  return <><button className={`chat-scrim ${open?'is-open':''}`} onClick={onClose} aria-label="Close match room"/><aside className={`match-side ${open?'is-open':''}`} aria-label="Match room">
    <div className="match-side__heading"><div><Eyebrow>THE SIDELINES</Eyebrow><h2>Match room</h2></div><button className="match-side__close" onClick={onClose} aria-label="Close chat"><X size={21}/></button></div>
    <div className="match-event"><Sparkles size={18}/><span>{event}</span></div>
    <VoicePanel voice={voice} room={room} playerId={playerId}/>
    <div className="match-side__tab"><span>Chat</span><span>{room.members.length} players</span></div>
    <div className="chat-list" aria-live="polite">{messages.length?messages.map(message=><div key={message.id} className="chat-message"><PlayerAvatar name={message.name} color="#7bb5ff" size="sm"/><div><span><strong>{message.name}</strong><time>{new Date(message.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time></span><p>{message.text}</p>{message.playerId!==playerId && <details className="chat-message-actions"><summary aria-label={`Actions for ${message.name}'s message`}>More</summary><button onClick={()=>setMuted(previous=>[...previous,message.playerId ?? message.name])}>Mute chat</button>{message.playerId && <button onClick={()=>act('block',{id:message.playerId,blocked:true})}>Block player</button>}<button onClick={()=>{const reason=window.prompt('What should our moderation team review? (5–500 characters)');if(reason)void act('report',{messageId:message.id,reason});}}>Report</button></details>}</div></div>):<div className="chat-empty"><MessageCircle size={24}/><strong>No messages yet</strong><p>Say hello to start the conversation.</p></div>}</div>
    {!!muted.length && <button className="chat-unmute" onClick={()=>setMuted([])}>Unmute chat ({muted.length})</button>}
    <div className="quick-chat">{quickMessages.map(message=><button key={message} onClick={()=>onSend(message)}>{message}</button>)}</div>
    <form className="chat-entry" onSubmit={event=>{event.preventDefault();onSend(input);}}><input value={input} onChange={event=>onInput(event.target.value)} maxLength={160} aria-label="Chat message" placeholder="Say something…"/><button aria-label="Send message"><Send size={18}/></button></form>
    {(error || notice) && <p className="ui-error" role="status">{error || notice}</p>}
  </aside></>;
}
