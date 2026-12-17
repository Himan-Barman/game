'use client';

import { useState } from 'react';
import { ArrowRight, Bot, Check, Copy, DoorOpen, Users } from 'lucide-react';
import { COLORS } from '@/lib/ludo';
import type { Room } from '@/lib/game-types';
import { Badge, Button, Eyebrow, PlayerAvatar } from '@/components/ui';

export function RoomLobby({ room, guestId, error, onReady, onAddBot, onStart, onLeave }: {
  room: Room;
  guestId?: string;
  error: string;
  onReady: (ready: boolean) => void;
  onAddBot: () => void;
  onStart: () => void;
  onLeave: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const member = room.members.find(player => player.id === guestId);
  const isHost = room.host === guestId;
  const canStart = isHost && room.members.length >= 2 && room.members.every(player => player.ready);
  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/play/ludo?mode=private&room=${room.code}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { setCopied(false); }
  };
  return <main className="lobby-page container">
    <div className="lobby-page__heading"><Eyebrow dot>{room.private ? 'PRIVATE ROOM' : 'QUICK MATCH'}</Eyebrow><h1>{room.private ? 'Your table is ready.' : 'Pulling up more chairs.'}</h1><p>{room.private ? 'Share the invite, wait for everyone to get ready, then start the match.' : `Looking for ${room.capacity - room.members.length} more ${room.capacity - room.members.length === 1 ? 'player' : 'players'} for a ${room.capacity}-player game.`}</p></div>
    <div className="lobby-card"><div className="lobby-card__top"><div><span>CLASSIC LUDO</span><strong>{room.members.length} / {room.capacity} seats filled</strong></div><Users size={22} /></div>
      {room.private && <button type="button" className="room-invite" onClick={copyInvite} aria-label="Copy room invitation link"><span><small>YOUR ROOM CODE</small><strong>{room.code}</strong></span><span className="room-invite__copy">{copied ? <Check size={19} /> : <Copy size={19} />}{copied ? 'Copied' : 'Copy invite'}</span></button>}
      <div className="lobby-members" aria-label="Room members">{room.members.map((player, index) => <div key={player.id} className="lobby-member"><PlayerAvatar name={player.name} color={COLORS[index]} /><div><strong>{player.name}{player.id === guestId ? ' (you)' : ''}</strong><small>{player.bot ? 'Computer player' : player.connected ? 'Connected' : 'Disconnected'}</small></div><Badge tone={player.ready ? 'mint' : 'amber'}>{player.ready ? 'READY' : 'WAITING'}</Badge></div>)}{Array.from({ length: room.capacity - room.members.length }, (_, index) => <div key={`empty-${index}`} className="lobby-member lobby-member--empty"><span className="lobby-member__empty-icon">+</span><div><strong>Open seat</strong><small>{room.private ? 'Share your invite to fill it' : 'Finding a player…'}</small></div></div>)}</div>
      <div className="lobby-card__actions">{member && <Button variant="secondary" onClick={() => onReady(!member.ready)}>{member.ready ? 'Set not ready' : 'I’m ready'}</Button>}{room.private && isHost && <Button variant="secondary" disabled={room.members.length >= room.capacity} onClick={onAddBot}><Bot size={17} /> Add computer</Button>}{room.private && isHost && <Button disabled={!canStart} onClick={onStart}>Start match <ArrowRight size={17} /></Button>}<Button variant="quiet" onClick={onLeave}><DoorOpen size={17} /> Leave room</Button></div>
      {error && <p className="ui-error" role="alert">{error}</p>}
    </div>
    <p className="lobby-page__footnote">{room.private ? 'Only people with this code can join this room.' : 'The game starts automatically when all seats are filled.'}</p>
  </main>;
}
