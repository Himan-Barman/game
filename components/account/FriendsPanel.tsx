'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MoreHorizontal, Search } from 'lucide-react';
import { request } from '@/lib/api-client';
import { PlayerAvatar } from '@/components/ui';

type Player={id:string;public_id:number;username:string;display_name:string;avatar:string;online?:boolean;accepted?:boolean;incoming?:boolean;outgoing?:boolean};

export function FriendsPanel({initial,event}:{initial:{friends:Player[]};event:any}) {
  const [friends,setFriends]=useState(initial.friends);
  const [results,setResults]=useState<Player[]|null>(null);
  const [query,setQuery]=useState('');
  const [busy,setBusy]=useState(false);
  const [openMenu,setOpenMenu]=useState<string|null>(null);
  const [message,setMessage]=useState('');
  useEffect(()=>{setFriends(initial.friends);},[initial]);
  useEffect(()=>{if(event?.type==='presence') {setFriends(rows=>rows.map(row=>row.id===event.userId?{...row,online:event.online}:row));setResults(rows=>rows?.map(row=>row.id===event.userId?{...row,online:event.online}:row)??null);}if(event?.type==='friends'||event?.type==='sync')void refresh();},[event]);
  const refresh=async()=>{const data=await request('friends');setFriends(data.friends);if(query.trim().length>=2){const found=await request('players/search?q='+encodeURIComponent(query.trim()));setResults(found.players);}};
  const search=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setMessage('');try{const found=await request('players/search?q='+encodeURIComponent(query.trim()));setResults(found.players);}catch(error){setMessage((error as Error).message);}finally{setBusy(false);}};
  const action=async(path:string,payload:unknown,success:string)=>{setBusy(true);setOpenMenu(null);setMessage('');try{await request(path,payload);await refresh();setMessage(success);}catch(error){setMessage((error as Error).message);}finally{setBusy(false);}};
  const rows=results??friends;
  return <div className="friends-screen">
    <form className="friends-search" onSubmit={search}><input className="ui-input" aria-label="Search by username or player ID" placeholder="Username or 8-digit player ID" value={query} onChange={e=>{setQuery(e.target.value);if(!e.target.value.trim())setResults(null);}} minLength={2} maxLength={25} required/><button className="ui-button ui-button--primary" disabled={busy}><Search size={17}/><span>Search</span></button></form>
    {message&&<p className="account-status" role="status">{message}</p>}
    <div className="friends-list" aria-label={results?'Search results':'Friends'}>{rows.length?rows.map(player=><div className="friends-person" key={player.id}>
      <Link className="friends-person__main" href={'/chats/'+player.id} aria-label={'Open chat with '+player.display_name}><PlayerAvatar className="friends-person__avatar" name={player.display_name} color="#27394f" photo={player.avatar}/><span className="friends-person__identity"><strong>{player.display_name}</strong><small>@{player.username} | ID {player.public_id}</small></span>{player.online&&<span className="friends-person__online">Online</span>}</Link>
      <div className="friends-person__menu"><button type="button" aria-label={'Options for '+player.display_name} aria-expanded={openMenu===player.id} onClick={()=>setOpenMenu(openMenu===player.id?null:player.id)}><MoreHorizontal size={21}/></button>{openMenu===player.id&&<div className="friends-person__options"><Link href={'/chats/'+player.id}>Message</Link>{player.accepted?<button onClick={()=>action('friends/respond',{id:player.id,accept:false},'Friend removed.')}>Remove friend</button>:player.incoming?<button onClick={()=>action('friends/respond',{id:player.id,accept:true},'Friend added.')}>Accept request</button>:!player.outgoing?<button onClick={()=>action('friends/request',{player:player.username},'Friend request sent.')}>Add friend</button>:<span>Request sent</span>}<button onClick={()=>action('block',{id:player.id,blocked:true},'Player blocked.')}>Block player</button></div>}</div>
    </div>):<div className="friends-list__empty">{results?'No players found. Try a username or eight-digit ID.':'No friends yet. Search for a player to start a conversation.'}</div>}</div>
  </div>;
}
