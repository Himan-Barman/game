'use client';

import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { AudiencePicker } from './AudiencePicker';
import { DismissibleDialog } from '@/components/DismissibleDialog';
import { Button, PlayerAvatar } from '@/components/ui';
import { request } from '@/lib/api-client';
import { memberPhoto, REACTIONS, type Reaction, type Room } from '@/lib/game-types';

const reactionLabels: Record<Reaction,string> = {nice:'Nice move',wow:'Wow',lucky:'Lucky roll',goodGame:'Good game'};

export function MatchRoomPanel({room,playerId,open,connected,input,error,onClose,onInput,onSend,onReact}:{room:Room;playerId?:string;open:boolean;connected:boolean;input:string;error:string;onClose:()=>void;onInput:(text:string)=>void;onSend:(text:string,recipients?:string[])=>void;onReact:(value:Reaction)=>void}) {
  const [audience,setAudience]=useState<string[]|null>(null);
  const [muted,setMuted]=useState<string[]>([]);
  const [notice,setNotice]=useState('');
  const [report,setReport]=useState<string|null>(null);
  const [reportError,setReportError]=useState('');
  const [reportBusy,setReportBusy]=useState(false);
  const panelRef=useRef<HTMLElement>(null);
  const listRef=useRef<HTMLDivElement>(null);
  const latest=room.chat.at(-1)?.id;

  useEffect(()=>{setAudience(previous=>previous?.filter(id=>room.members.some(member=>member.id===id))??null);},[room.members]);
  useEffect(()=>{const list=listRef.current;if(open&&list)list.scrollTop=list.scrollHeight;},[open,latest]);

  useEffect(()=>{
    if (!open) return;
    const menus=()=>panelRef.current?.querySelectorAll<HTMLDetailsElement>('details[open]') ?? [];
    const handleOutside=(event: PointerEvent)=>{
      for (const menu of menus()) if (!menu.contains(event.target as Node)) menu.open=false;
    };
    const handleEscape=(event: KeyboardEvent)=>{
      if (event.key!=='Escape' || report || document.querySelector('dialog[open]')) return;
      const opened=[...menus()];
      if (opened.length) {
        opened.forEach(menu=>{menu.open=false;});
        opened.at(-1)?.querySelector('summary')?.focus();
      } else {
        onClose();
      }
    };
    document.addEventListener('pointerdown',handleOutside);
    document.addEventListener('keydown',handleEscape);
    return ()=>{
      document.removeEventListener('pointerdown',handleOutside);
      document.removeEventListener('keydown',handleEscape);
    };
  },[open,report,onClose]);

  const messages=room.chat.filter(message=>!muted.includes(message.playerId ?? message.name));
  const submit=(text:string)=>{if(connected&&text.trim()&&(audience===null||audience.length))onSend(text,audience??undefined);};
  const block=async(id:string)=>{
    try { await request('block',{id,blocked:true});setNotice('Player blocked.'); }
    catch(error){setNotice((error as Error).message);}
  };

  return <>
    <aside id="match-chat" ref={panelRef} className={`match-side match-room-panel ${open?'is-open':''}`} aria-label="Match chat">
      <header className="match-side__heading">
        <div className="match-side__title"><MessageCircle size={19}/><h2>Chat</h2></div>
        <button className="match-side__close" onClick={onClose} aria-label="Close panel"><X size={19}/></button>
      </header>
      <div className="chat-list" aria-live="polite" ref={listRef}>
        {messages.length?messages.map(message=><div key={message.id} className="chat-message">
          <PlayerAvatar name={message.name} color="#7bb5ff" size="sm" photo={memberPhoto(room.members.find(member=>member.id===message.playerId))}/>
          <div>
            <span><strong>{message.name}</strong><time>{new Date(message.time).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</time></span>
            {message.recipients&&<small className="chat-message__audience">To {message.recipients.map(id=>room.members.find(member=>member.id===id)?.name ?? 'player').join(', ')}</small>}
            <p>{message.text}</p>
            {message.playerId!==playerId&&<details className="chat-message-actions">
              <summary aria-label={`Actions for ${message.name}'s message`}>More</summary>
              <button onClick={()=>setMuted(previous=>[...previous,message.playerId ?? message.name])}>Mute chat</button>
              {message.playerId&&<button onClick={()=>void block(message.playerId!)}>Block player</button>}
              <button disabled={reportBusy} onClick={()=>{setReportError('');setReport(message.id);}}>Report</button>
            </details>}
          </div>
        </div>):<div className="chat-empty"><MessageCircle size={24}/><strong>No messages yet</strong><p>Say hello to start the conversation.</p></div>}
      </div>
      {!!muted.length&&<button className="chat-unmute" onClick={()=>setMuted([])}>Unmute chat ({muted.length})</button>}
      <div className="match-chat-tools">
        <details className="match-chat-recipient"><summary>{audience===null?'Send to everyone':`Send to ${audience.length} selected`}</summary><AudiencePicker room={room} playerId={playerId} label="Send to" value={audience} onChange={setAudience}/></details>
        <div className="match-chat-reactions" role="group" aria-label="Quick reactions">
          {(Object.keys(REACTIONS) as Reaction[]).map(value=><button key={value} type="button" aria-label={reactionLabels[value]} title={reactionLabels[value]} disabled={!connected} onClick={()=>onReact(value)}>{REACTIONS[value]}</button>)}
        </div>
      </div>
      <form className="chat-entry" onSubmit={event=>{event.preventDefault();submit(input);}}>
        <input value={input} onChange={event=>onInput(event.target.value)} maxLength={160} aria-label="Chat message" placeholder={connected?'Write a message':'Chat unavailable while disconnected'}/>
        <button aria-label="Send message" disabled={!connected||!input.trim()||Boolean(audience&&!audience.length)}><Send size={18}/></button>
      </form>
      {(error||notice)&&<p className="ui-error" role="status">{error||notice}</p>}
    </aside>
    <DismissibleDialog open={report!==null} onClose={()=>setReport(null)} className="email-dialog" aria-labelledby="report-title">
      <h2 id="report-title">Report message</h2>
      {report&&<form key={report} onSubmit={async event=>{
        event.preventDefault();
        const reason=String(new FormData(event.currentTarget).get('reason') ?? '').trim();
        if (reason.length<5) {setReportError('Enter at least five characters.');return;}
        setReportBusy(true);
        setReportError('');
        try {await request('report',{messageId:report,reason});setNotice('Report sent for review.');setReport(null);}
        catch(error){setReportError((error as Error).message);}
        finally {setReportBusy(false);}
      }}>
        <label className="ui-field">Reason <textarea className="ui-input" name="reason" rows={3} minLength={5} maxLength={500} required/></label>
        {reportError&&<p className="ui-error" role="alert">{reportError}</p>}
        <Button type="submit" disabled={reportBusy}>Send report</Button>
        <Button type="button" variant="quiet" onClick={()=>setReport(null)}>Cancel</Button>
      </form>}
    </DismissibleDialog>
  </>;
}
