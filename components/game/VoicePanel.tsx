'use client';

import { useEffect, useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import type { RoomVoice } from './useRoomVoice';
import type { Room } from '@/lib/game-types';

export function VoicePanel({ voice, room, playerId, open, onOpenChange }: {
  voice: RoomVoice;
  room: Room;
  playerId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const players = room.members.filter(member => member.id !== playerId && !member.bot);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!anchor.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      onOpenChange(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [open, onOpenChange]);

  return <div ref={anchor} className="arena-voice">
    <button ref={trigger} type="button" onClick={() => onOpenChange(!open)} aria-label="Open voice controls"
      aria-expanded={open} aria-controls="arena-voice-players">
      {voice.selected.length ? <Volume2 size={19}/> : <VolumeX size={19}/>}
    </button>
    {open && <section className="arena-voice__panel" id="arena-voice-players" aria-label="Voice players">
      <h2>Voice</h2>
      {players.length ? players.map(player => {
        const enabled = voice.selected.includes(player.id);
        const status = !player.connected ? 'Offline' : !enabled ? 'Muted' : voice.connected.includes(player.id) ? 'Connected' : 'Waiting for player';
        return <div className="arena-voice__player" key={player.id}>
          <div><strong>{player.name}</strong><small>{status}</small></div>
          <button type="button" onClick={() => void voice.toggle(player.id)} disabled={voice.busy || (!player.connected && !enabled)}
            aria-label={(enabled ? 'Mute ' : 'Unmute ') + player.name} data-enabled={enabled}>
            {enabled ? <Volume2 size={18}/> : <VolumeX size={18}/>}
          </button>
        </div>;
      }) : <p>No other players in voice range.</p>}
      {voice.busy && <p role="status">Connecting microphone…</p>}
      {voice.error && <p className="arena-voice__error" role="alert">{voice.error}</p>}
    </section>}
  </div>;
}
