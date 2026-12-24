'use client';

import { useEffect, useRef } from 'react';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { PlayerAvatar } from '@/components/ui';
import type { RoomVoice } from './useRoomVoice';
import { memberPhoto, type Room, type VoiceControl } from '@/lib/game-types';

export function VoicePanel({ voice, room, playerId, available, control, open, onOpenChange }: {
  voice: RoomVoice;
  room: Room;
  playerId?: string;
  available: boolean;
  control: VoiceControl;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const players = room.members.filter(member => member.id !== playerId && !member.bot);
  const isMicrophone = control === 'microphone';
  const label = isMicrophone ? 'Microphone' : 'Speaker';
  const On = isMicrophone ? Mic : Volume2;
  const Off = isMicrophone ? MicOff : VolumeX;
  const selected = voice.audience[control];
  const panelId = `arena-${control}-players`;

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
    <button ref={trigger} type="button" onClick={() => onOpenChange(!open)} aria-label={`${label} controls`}
      aria-expanded={open} aria-controls={panelId} title={`${label}: ${selected.length?'on':'muted'}`} data-voice-on={selected.length>0}>
      {selected.length ? <On size={19}/> : <Off size={19}/>}{selected.length>0&&<i aria-hidden="true"/>}
    </button>
    {open && <section className="arena-voice__panel" id={panelId} aria-label={`${label} players`}>
      <h2>{label}</h2>
      <p className="arena-voice__hint">{available?<>{selected.length?`On for ${selected.length} ${selected.length===1?'player':'players'}.`:'Muted for everyone.'} {isMicrophone?'Choose who can hear you.':'Choose who you can hear.'}</>:'Voice is paused until you reconnect.'}</p>
      {players.length ? players.map(player => {
        const enabled = selected.includes(player.id);
        const link = voice.links.find(entry => entry.id === player.id);
        const active = voice.connected.includes(player.id) && (isMicrophone ? link?.sendAudio : link?.receiveAudio);
        const status = !player.connected ? 'Offline' : !enabled ? 'Muted' : active ? 'Connected' : 'Waiting for player';
        return <div className="arena-voice__player" key={player.id}>
          <PlayerAvatar name={player.name} color="#7bb5ff" size="sm" photo={memberPhoto(player)}/>
          <div><strong>{player.name}</strong><small>{status}</small></div>
          <button type="button" onClick={() => void voice.toggle(control, player.id)} disabled={!available || Boolean(voice.busy) || (!player.connected && !enabled)}
            aria-label={isMicrophone ? `${enabled ? 'Stop speaking' : 'Speak'} to ${player.name}` : `${enabled ? 'Mute' : 'Hear'} ${player.name}`}
            aria-pressed={enabled} data-enabled={enabled}>
            {enabled ? <On size={18}/> : <Off size={18}/>}
          </button>
        </div>;
      }) : <p>No other players in voice range.</p>}
      {selected.length>0&&<button type="button" className="arena-voice__mute" disabled={Boolean(voice.busy)} onClick={()=>voice.mute(control)}>{isMicrophone?'Mute microphone':'Mute all speakers'}</button>}
      {voice.busy === control && <p role="status">{isMicrophone ? 'Connecting microphone…' : 'Connecting speaker…'}</p>}
      {voice.error && <p className="arena-voice__error" role="alert">{voice.error}</p>}
    </section>}
  </div>;
}
