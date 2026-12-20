'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MoreHorizontal, Send } from 'lucide-react';
import { request } from '@/lib/api-client';
import { ChatAvatar } from './ChatsPanel';
import '@/app/account.css';

type Peer={id:string;public_id:number;username:string;display_name:string;avatar:string;blocked:boolean;blocked_by_me:boolean;suspended:boolean};
type Message={id:string;sender:string;recipient:string;body:string;created_at:string};

export default function ConversationPage({userId,currentUserId}:{userId:string;currentUserId:string}) {
  const [peer,setPeer]=useState<Peer|null>(null);
  const [messages,setMessages]=useState<Message[]>([]);
  const [draft,setDraft]=useState('');
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [menuOpen,setMenuOpen]=useState(false);
  const pageRef=useRef<HTMLElement>(null);
  const messagesRef=useRef<HTMLDivElement>(null);
  const menuRef=useRef<HTMLDivElement>(null);
  const refresh=useCallback(async()=>{
    const data=await request<{peer:Peer;messages:Message[]}>('direct-chats/thread?user='+encodeURIComponent(userId));
    setPeer(data.peer);setMessages(data.messages);
  },[userId]);
  useEffect(()=>{
    let active=true;
    void request<{peer:Peer;messages:Message[]}>('direct-chats/thread?user='+encodeURIComponent(userId)).then(data=>{if(active){setPeer(data.peer);setMessages(data.messages);setLoading(false);}}).catch(error=>{if(active){setError((error as Error).message);setLoading(false);}});
    return()=>{active=false;};
  },[userId]);
  useEffect(()=>{
    const stream=new EventSource('/api/direct-chats/events');
    stream.onmessage=message=>{try{const event=JSON.parse(message.data);if(event.type==='message'&&event.peerId===userId)void refresh().catch(()=>{});}catch{}};
    stream.onopen=()=>{void refresh().catch(()=>{});};
    return()=>stream.close();
  },[userId,refresh]);
  useEffect(()=>{
    const viewport=window.visualViewport;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    const syncViewport=()=>{
      if(!pageRef.current||!viewport)return;
      pageRef.current.style.top=viewport.offsetTop+'px';
      pageRef.current.style.height=viewport.height+'px';
    };
    syncViewport();
    viewport?.addEventListener('resize',syncViewport);
    viewport?.addEventListener('scroll',syncViewport);
    return()=>{
      document.body.style.overflow=previousOverflow;
      viewport?.removeEventListener('resize',syncViewport);
      viewport?.removeEventListener('scroll',syncViewport);
    };
  },[]);
  useEffect(()=>{
    if(!menuOpen)return;
    const closeOnOutside=(event:PointerEvent)=>{if(!menuRef.current?.contains(event.target as Node))setMenuOpen(false);};
    const closeOnEscape=(event:KeyboardEvent)=>{if(event.key==='Escape')setMenuOpen(false);};
    document.addEventListener('pointerdown',closeOnOutside);
    document.addEventListener('keydown',closeOnEscape);
    return()=>{document.removeEventListener('pointerdown',closeOnOutside);document.removeEventListener('keydown',closeOnEscape);};
  },[menuOpen]);
  useEffect(()=>{const list=messagesRef.current;if(list)list.scrollTop=list.scrollHeight;},[messages]);
  const send=async(event:React.FormEvent)=>{
    event.preventDefault();const text=draft.trim();if(!text||busy)return;
    setBusy(true);setError('');
    try {
      const result=await request<{message:Message}>('direct-chats/send',{to:userId,text});
      setMessages(previous=>previous.some(item=>item.id===result.message.id)?previous:[...previous,result.message]);
      setDraft('');
    } catch(error) {setError((error as Error).message);} finally {setBusy(false);}
  };
  const block=async()=>{
    if(!peer)return;
    setMenuOpen(false);setError('');
    try {await request('block',{id:peer.id,blocked:!peer.blocked_by_me});await refresh();setNotice(peer.blocked_by_me?'Player unblocked.':'Player blocked.');}
    catch(error){setError((error as Error).message);}
  };
  return <main className="conversation-page" ref={pageRef}><section className="conversation-frame" aria-label="Direct conversation">
    <header className="conversation-header"><Link className="conversation-header__back" href="/chats" aria-label="Back to chats"><ArrowLeft size={21}/></Link>
      {peer?<><ChatAvatar name={peer.display_name} avatar={peer.avatar}/><div className="conversation-header__name"><strong>{peer.display_name}</strong><small>@{peer.username}</small></div><div className="conversation-header__menu" ref={menuRef}><button type="button" aria-label="Conversation options" aria-expanded={menuOpen} onClick={()=>setMenuOpen(!menuOpen)}><MoreHorizontal size={22}/></button>{menuOpen&&<div className="conversation-header__options"><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(String(peer.public_id));setNotice('Player ID copied.');}catch{setError('Could not copy the player ID.');}finally{setMenuOpen(false);}}}>Copy player ID</button>{(!peer.blocked||peer.blocked_by_me)&&<button type="button" onClick={block}>{peer.blocked_by_me?'Unblock player':'Block player'}</button>}</div>}</div></>:<div className="conversation-header__name"><strong>Conversation</strong></div>}
    </header>
    <div className="conversation-messages" aria-live="polite" ref={messagesRef}>{loading?<p className="conversation-state">Loading conversation…</p>:!peer?<p className="conversation-state">{error||'Conversation unavailable.'}</p>:messages.length?messages.map(item=><div className={'direct-chats__bubble'+(item.sender===currentUserId?' is-mine':'')} key={item.id}><p>{item.body}</p><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}</time></div>):<p className="conversation-state">Say hello to {peer.display_name}.</p>}</div>
    {(notice||peer&&error)&&<p className={error?'ui-error conversation-feedback':'conversation-feedback'} role="status">{error||notice}</p>}
    {peer&&(peer.blocked||peer.suspended?<div className="direct-chats__disabled">Messaging is unavailable for this player.</div>:<form className="direct-chats__composer" onSubmit={send}><input className="ui-input" aria-label="Message" placeholder={'Message '+peer.display_name} value={draft} onChange={event=>setDraft(event.target.value)} maxLength={500} disabled={busy}/><button type="submit" aria-label="Send message" disabled={busy||!draft.trim()}><Send size={19}/></button></form>)}
  </section></main>;
}
