'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Send } from 'lucide-react';
import { request } from '@/lib/api-client';

type Conversation={id:string;public_id:number;username:string;display_name:string;avatar:string;preview:string;last_at:string;mine:boolean;blocked:boolean};
type Message={id:string;sender:string;recipient:string;body:string;created_at:string};

export function ChatsPanel({currentUser,initial,event}:{currentUser:{id:string};initial:{conversations:Conversation[]};event:any}) {
  const [conversations,setConversations]=useState(initial.conversations);
  const [selected,setSelected]=useState<string|null>(null);
  const [peer,setPeer]=useState<any>(null);
  const [messages,setMessages]=useState<Message[]>([]);
  const [draft,setDraft]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const bottom=useRef<HTMLDivElement>(null);
  const refreshList=useCallback(async()=>{const data=await request('direct-chats');setConversations(data.conversations);},[]);
  const open=useCallback(async(id:string)=>{setSelected(id);setError('');try{const data=await request('direct-chats/thread?user='+encodeURIComponent(id));setPeer(data.peer);setMessages(data.messages);}catch(error){setError((error as Error).message);}},[]);
  useEffect(()=>{const id=new URLSearchParams(window.location.search).get('user');if(id)void open(id);},[open]);
  useEffect(()=>{if(event?.type==='message'||event?.type==='sync'){void refreshList();if(selected && (event.type==='sync'||event.peerId===selected))void open(selected);}},[event,selected,open,refreshList]);
  useEffect(()=>{bottom.current?.scrollIntoView({block:'end'});},[messages]);
  const choose=(id:string)=>{window.history.replaceState(null,'','/chats?user='+id);void open(id);};
  const back=()=>{setSelected(null);setPeer(null);window.history.replaceState(null,'','/chats');};
  const send=async(e:React.FormEvent)=>{e.preventDefault();if(!selected||!draft.trim())return;setBusy(true);setError('');try{await request('direct-chats/send',{to:selected,text:draft.trim()});setDraft('');await Promise.all([open(selected),refreshList()]);}catch(error){setError((error as Error).message);}finally{setBusy(false);}};
  return <div className={'direct-chats'+(selected?' direct-chats--open':'')}>
    <div className="direct-chats__list"><div className="direct-chats__list-head">Messages</div>{conversations.length?conversations.map(item=><button className={'direct-chats__person'+(selected===item.id?' is-active':'')} key={item.id} onClick={()=>choose(item.id)}><span className="friends-person__avatar">{item.display_name?.[0]?.toUpperCase()}</span><span><strong>{item.display_name}</strong><small>{item.mine?'You: ':''}{item.preview}</small></span><time>{new Date(item.last_at).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time></button>):<p className="direct-chats__no-list">Tap a player in Friends to start chatting.</p>}</div>
    <div className="direct-chats__thread">{selected&&peer?<><header className="direct-chats__peer"><button className="direct-chats__back" onClick={back} aria-label="Back to conversations"><ArrowLeft size={19}/></button><span className="friends-person__avatar">{peer.display_name?.[0]?.toUpperCase()}</span><span><strong>{peer.display_name}</strong><small>@{peer.username} | ID {peer.public_id}</small></span></header><div className="direct-chats__messages">{messages.length?messages.map(item=><div className={'direct-chats__bubble'+(item.sender===currentUser.id?' is-mine':'')} key={item.id}><p>{item.body}</p><time>{new Date(item.created_at).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})}</time></div>):<div className="direct-chats__start">Your conversation with {peer.display_name} starts here.</div>}<div ref={bottom}/></div>{error&&<p className="ui-error" role="alert">{error}</p>}{peer.blocked||peer.suspended?<div className="direct-chats__disabled">Messaging is unavailable for this player.</div>:<form className="direct-chats__composer" onSubmit={send}><input className="ui-input" aria-label="Message" placeholder="Write a message" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={500} disabled={busy}/><button aria-label="Send message" disabled={busy||!draft.trim()}><Send size={19}/></button></form>}</>:<div className="direct-chats__placeholder">Select a conversation, or find a player in Friends.</div>}</div>
  </div>;
}
