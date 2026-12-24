import type { LudoState } from './ludo';

export type Mode = 'local' | 'computer' | 'online' | 'private';
export type RoomConnection = 'connecting' | 'connected' | 'reconnecting' | 'offline';
export const connectionLabel: Record<RoomConnection,string> = { connecting:'Connecting', connected:'Connected', reconnecting:'Reconnecting', offline:'Disconnected' };
export const REACTIONS = { nice:'👏', wow:'😮', lucky:'🍀', goodGame:'🤝' } as const;
export type Reaction = keyof typeof REACTIONS;
export type RoomReaction = { playerId:string; reaction:Reaction; sequence:number };
export type PlayProfile = { name: string; username: string; avatar: string };
export const PLAYER_ACTION_MS = 60_000;
export const BOT_ACTION_MS = 2250;
export type VoiceControl = 'microphone' | 'speaker';
export type VoiceAudience = Record<VoiceControl, string[]>;
export type VoiceLink = { id: string; sendAudio: boolean; receiveAudio: boolean };
export type Guest = { id: string; secret: string; name: string };
export type Room = {
  code: string;
  capacity: number;
  private: boolean;
  host: string;
  matchId?: string;
  rematchVotes?: string[];
  members: { id: string; name: string; ready: boolean; bot?: boolean; connected: boolean; avatarId?: string }[];
  state?: LudoState;
  chat: { id: string; playerId?: string; name: string; text: string; time: number; recipients?: string[] }[];
  deadline: number | null;
  serverTime?: number;
};

export const memberPhoto=(member:Room['members'][number]|undefined)=>member?.avatarId?`/api/players/avatar?user=${encodeURIComponent(member.avatarId)}`:undefined;
