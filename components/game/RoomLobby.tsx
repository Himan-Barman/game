'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Bot, Check, Copy, DoorOpen, Share2, Users } from 'lucide-react';
import { COLORS } from '@/lib/ludo';
import { memberPhoto, type Room } from '@/lib/game-types';
import { Badge, Button, Eyebrow, PlayerAvatar } from '@/components/ui';

export function RoomLobby({ room, guestId, connected, error, onReady, onAddBot, onStart, onLeave }: {
  room: Room;
  guestId?: string;
  connected: boolean;
  error: string;
  onReady: (ready: boolean) => void;
  onAddBot: () => void;
  onStart: () => void;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState<'id'|'link'|null>(null);
  const [shareAvailable,setShareAvailable]=useState(false);
  const [manualLink,setManualLink]=useState('');
  useEffect(()=>{setShareAvailable(typeof navigator.share==='function');},[]);
  useEffect(()=>{if(!copied)return;const timer=window.setTimeout(()=>setCopied(null),2000);return()=>window.clearTimeout(timer);},[copied]);
  const member = room.members.find(player => player.id === guestId);
  const isHost = room.host === guestId;
  const waitingReason=!connected?'Room controls will return when you reconnect.':room.members.length<2?'Invite another player or add a computer.':room.members.some(player=>!player.connected)?'Waiting for disconnected players to return.':room.members.some(player=>!player.ready)?'Waiting for everyone to get ready.':'';
  const canStart = isHost && !waitingReason;
  const inviteLink=()=>`${location.origin}/play/ludo?mode=private&room=${encodeURIComponent(room.code)}`;
  const copyInvite = async (kind:'id'|'link') => {
    try {
      await navigator.clipboard.writeText(kind==='id'?room.code:inviteLink());
      setCopied(kind);
      setManualLink('');
    } catch { setCopied(null);setManualLink(kind==='id'?room.code:inviteLink()); }
  };
  const shareInvite=async()=>{
    try {await navigator.share({title:'Join my BroPlay Ludo room',url:inviteLink()});}
    catch(error){if((error as Error).name!=='AbortError')await copyInvite('link');}
  };
  return <main className="lobby-page container">
    <div className="lobby-page__heading"><Eyebrow dot>{room.private ? 'PRIVATE ROOM' : 'QUICK MATCH'}</Eyebrow>{!room.private && <p>Waiting for players to join.</p>}</div>
    <div className="lobby-card"><div className="lobby-card__top"><div><span>CLASSIC LUDO</span><strong>{room.members.length} / {room.capacity} seats filled</strong></div><Users size={22} /></div>
      {room.private && <div className="room-invite"><span><small>ROOM ID</small><strong>{room.code}</strong></span><div className="room-invite__actions"><button type="button" className="room-invite__copy" onClick={()=>copyInvite('id')} aria-label="Copy room ID">{copied==='id'?<Check size={17}/>:<Copy size={17}/>} Copy ID</button><button type="button" className="room-invite__copy" onClick={()=>copyInvite('link')} aria-label="Copy invitation link">{copied==='link'?<Check size={17}/>:<Copy size={17}/>} Copy link</button>{shareAvailable&&<button type="button" className="room-invite__copy" onClick={shareInvite}><Share2 size={17}/> Share</button>}</div>{manualLink&&<input className="room-invite__manual" aria-label="Invitation to copy" readOnly value={manualLink} onFocus={event=>event.currentTarget.select()} autoFocus/>}<span className="sr-only" role="status">{copied==='id'?'Room ID copied.':copied==='link'?'Invitation link copied.':''}</span></div>}
      <div className="lobby-members" aria-label="Room members">{room.members.map((player, index) => <div key={player.id} className="lobby-member"><PlayerAvatar name={player.name} color={COLORS[index]} photo={memberPhoto(player)}/><div><strong>{player.name}{player.id === guestId ? ' (you)' : ''}</strong><small>{player.bot ? 'Computer player' : player.connected ? 'Connected' : 'Disconnected'}</small></div><Badge tone={player.ready ? 'mint' : 'amber'}>{player.ready ? 'READY' : 'WAITING'}</Badge></div>)}{Array.from({ length: room.capacity - room.members.length }, (_, index) => <div key={`empty-${index}`} className="lobby-member lobby-member--empty"><span className="lobby-member__empty-icon">+</span><div><strong>Open seat</strong><small>{room.private ? 'Share your invite to fill it' : 'Finding a player…'}</small></div></div>)}</div>
      <div className="lobby-card__actions">{member && <Button variant="secondary" disabled={!connected} onClick={() => onReady(!member.ready)}>{member.ready ? 'Set not ready' : 'I’m ready'}</Button>}{room.private && isHost && <Button variant="secondary" disabled={!connected||room.members.length>=room.capacity} onClick={onAddBot}><Bot size={17} /> Add computer</Button>}{room.private && isHost && <Button disabled={!canStart} aria-describedby={waitingReason?'lobby-status':undefined} onClick={onStart}>Start match <ArrowRight size={17} /></Button>}<Button variant="quiet" disabled={!connected} onClick={onLeave}><DoorOpen size={17} /> Leave room</Button></div>
      {waitingReason&&(isHost||!connected)&&<p className="lobby-status" id="lobby-status" role="status">{waitingReason}</p>}
      {error && <p className="ui-error" role="alert">{error}</p>}
    </div>
    <p className="lobby-page__footnote">{room.private ? 'Only people with this code can join this room.' : 'The game starts automatically when all seats are filled.'}</p>
  </main>;
}
