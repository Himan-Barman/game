import { randomUUID, createHash } from 'node:crypto';
import type { LudoState } from '../lib/ludo';
import type { Database } from './database';
import type { ActionReceipt } from './action-receipts';

export type StoredGuest = { id: string; secret: string; name: string; accountId?: string; verifiedEmail?: string };
export type StoredRoom = { code: string; capacity: number; private: boolean; host: string; members: {id:string;name:string;bot?:boolean;ready:boolean}[]; state?: LudoState; matchId?: string; rematchVotes?: string[]; lastAction?: {id:string;version:number}; chat: {id:string;playerId?:string;name:string;text:string;time:number;recipients?:string[]}[]; actions: string[]; deadline?: number; receipts?:ActionReceipt[] };

/** One game process owns its rooms. All writes are awaited before broadcasting. */
export class GameStore {
  private fingerprints=new Map<string,string>();
  constructor(private db: Database) {}
  async load() {
    const guests = await this.db.query('SELECT snapshot FROM guest_identities');
    const rooms = await this.db.query('SELECT snapshot FROM rooms');
    return {guests:guests.rows.map(row=>row.snapshot as StoredGuest),rooms:rooms.rows.map(row=>row.snapshot as StoredRoom)};
  }
  async save(guests: StoredGuest[], rooms: StoredRoom[], closedRoom?: StoredRoom) {
    const fingerprints=new Map<string,string>();
    const changed=(key:string,value:unknown)=>{
      const digest=createHash('sha256').update(JSON.stringify(value)).digest('hex');
      fingerprints.set(key,digest);
      return this.fingerprints.get(key)!==digest;
    };
    const changedGuests=guests.filter(guest=>!guest.accountId && changed(`guest:${guest.id}`,guest));
    const changedRooms=rooms.filter(room=>changed(`room:${room.code}`,room));
    const updates = closedRoom ? [...changedRooms, closedRoom] : changedRooms;
    const ids=updates.flatMap(room=>room.state?.players.map(player=>player.id) ?? room.members.map(member=>member.id)).filter(id=>/^[0-9a-f-]{36}$/i.test(id));
    await this.db.transaction(async sql=>{
      const accountIds=new Set((await sql.query('SELECT id FROM users WHERE id=ANY($1::uuid[])',[ids])).rows.map(row=>row.id));
      for(const guest of changedGuests) await sql.query('INSERT INTO guest_identities(id,snapshot) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot',[guest.id,JSON.stringify(guest)]);
      await sql.query('DELETE FROM rooms WHERE NOT (code=ANY($1::text[]))',[rooms.map(room=>room.code)]);
      for(const room of updates) {
        if (room !== closedRoom) {
          await sql.query(`INSERT INTO rooms(code,game_id,snapshot) VALUES($1,'ludo',$2) ON CONFLICT(code) DO UPDATE SET snapshot=excluded.snapshot,updated_at=now()`,[room.code,JSON.stringify(room)]);
          await sql.query('DELETE FROM room_players WHERE room_code=$1',[room.code]);
          for(const member of room.members) await sql.query('INSERT INTO room_players(room_code,player_id,user_id) VALUES($1,$2,$3)',[room.code,member.id,accountIds.has(member.id)?member.id:null]);
        }
        if(room.state && room.matchId) {
          await sql.query("INSERT INTO matches(id,game_id,room_code) VALUES($1,'ludo',$2) ON CONFLICT DO NOTHING",[room.matchId,room.code]);
          for(const player of room.state.players) await sql.query('INSERT INTO match_participants(match_id,player_id,user_id,name,bot) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[room.matchId,player.id,accountIds.has(player.id)?player.id:null,player.name,Boolean(player.bot)]);
          await sql.query(`INSERT INTO game_states(match_id,version,state) VALUES($1,$2,$3) ON CONFLICT(match_id) DO UPDATE SET version=excluded.version,state=excluded.state WHERE game_states.version<=excluded.version`,[room.matchId,room.state.version,JSON.stringify(room.state)]);
          await sql.query('INSERT INTO game_events(match_id,version,action_id,event) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[room.matchId,room.state.version,room.lastAction?.version===room.state.version?room.lastAction.id:null,JSON.stringify({description:room.state.event,lastRoll:room.state.lastRoll,ruleset:room.state.ruleset,transition:room.state.lastEvent})]);
          if(room.state.phase==='finished') {
            await sql.query('UPDATE matches SET finished_at=COALESCE(finished_at,now()) WHERE id=$1',[room.matchId]);
            const standings=room.state.cancelled ? [] : [...room.state.rankings,...room.state.players.filter(player=>!room.state!.rankings.includes(player.id)).map(player=>player.id)];
            for(const [index,playerId] of standings.entries()) await sql.query('INSERT INTO match_results(match_id,player_id,place) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[room.matchId,playerId,index+1]);
          }
        }
        if (room !== closedRoom) {
          for(const message of room.chat) await sql.query('INSERT INTO chat_messages(id,room_code,user_id,player_id,body,created_at,recipients) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING',[message.id,room.code,accountIds.has(message.playerId ?? '')?message.playerId:null,message.playerId ?? 'legacy',message.text,new Date(message.time),message.recipients ?? null]);
        }
      }
    });
    this.fingerprints=fingerprints;
  }
}
export const newMatchId = randomUUID;
