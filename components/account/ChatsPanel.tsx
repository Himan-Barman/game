'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { request } from '@/lib/api-client';

type Conversation={id:string;public_id:number;username:string;display_name:string;avatar:string;preview:string;last_at:string;mine:boolean;blocked:boolean};

export function ChatAvatar({name,avatar}:{name:string;avatar?:string}) {
  return <span className="chat-avatar">{avatar?.startsWith('data:image/webp;')?<img src={avatar} alt=""/>:<span aria-hidden="true">{name?.[0]?.toUpperCase()??'P'}</span>}</span>;
}

export function ChatsPanel({initial,event}:{initial:{conversations:Conversation[]};event:any}) {
  const [conversations,setConversations]=useState(initial.conversations);
  useEffect(()=>{
    if(event?.type!=='message'&&event?.type!=='sync')return;
    let active=true;
    void request<{conversations:Conversation[]}>('direct-chats').then(data=>{if(active)setConversations(data.conversations);}).catch(()=>{});
    return()=>{active=false;};
  },[event]);
  return <div className="direct-chats-list" aria-label="Conversations">{conversations.length?conversations.map(item=><Link className="direct-chats__person" href={'/chats/'+encodeURIComponent(item.id)} key={item.id} aria-label={'Open chat with '+item.display_name}>
    <ChatAvatar name={item.display_name} avatar={item.avatar}/>
    <span className="direct-chats__person-text"><strong>{item.display_name}</strong><small>{item.mine?'You: ':''}{item.preview}</small></span>
    <span className="direct-chats__person-meta"><time dateTime={item.last_at}>{new Date(item.last_at).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</time><ArrowUpRight size={16}/></span>
  </Link>):<div className="direct-chats__empty"><span>No conversations yet.</span><p>Find a friend and start with hello.</p><Link href="/friends">Find friends <ArrowUpRight size={15}/></Link></div>}</div>;
}
