import { createServer } from 'node:http';
import { randomBytes, randomInt, randomUUID, createHmac } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import { applyCommand, cancelMatch, createGame, resign, restoreLudoState, type LudoState } from '../lib/ludo';
import { automaticCommand } from '../games/ludo/controller';
import { actionDeadline, turnActionDelay } from '../lib/ludo-timing';
import { REACTIONS, type Reaction, type VoiceControl, type VoiceLink } from '../lib/game-types';
import { STICKERS, type StickerId } from '../lib/game-stickers';

import { openDatabase, migrate } from './database';
import { Accounts, resendMailer, type Mailer } from './accounts';
import { api, sessionCookie } from './api';
import { GameStore, newMatchId } from './game-store';
import { findReceipt, rememberAction, type ActionReceipt } from './action-receipts';

import { EmailVerification, sendVerification } from './email-verification';
async function main() {
const allowedOrigin = process.env.ALLOWED_ORIGIN ?? 'http://localhost:3000';
const devMailboxFile=process.env.NODE_ENV!=='production'?process.env.DEV_MAILBOX_FILE:undefined;
const mailer:Mailer=devMailboxFile
  ? async(email,purpose,token,name)=>{appendFileSync(devMailboxFile,JSON.stringify({email,purpose,token,name})+'\n',{encoding:'utf8',mode:0o600});}
  : resendMailer(allowedOrigin);
const verification = new EmailVerification(devMailboxFile ? (email,code)=>mailer(email,'verify',code) : sendVerification);
const emailEnabled = Boolean(devMailboxFile || (process.env.RESEND_API_KEY && process.env.RESEND_FROM));
type Guest = { id: string; secret: string; name: string; verifiedEmail?: string; accountId?: string };
type Member = { id: string; name: string; ready: boolean; bot?: boolean };
type Room = { code: string; capacity: number; private: boolean; host: string; members: Member[]; state?: LudoState; matchId?: string; rematchVotes?: string[]; lastAction?: {id:string;version:number}; chat: { id: string; playerId?: string; name: string; text: string; time: number; recipients?: string[] }[]; deadline?: number; timer?: NodeJS.Timeout; actions: Set<string>; receipts?:ActionReceipt[] };
const rooms = new Map<string, Room>();
const guests = new Map<string, Guest>();
const sockets = new Map<string, WebSocket>();
const voiceAudience = new Map<string, Record<VoiceControl, Set<string>>>();
let reactionSequence=0;
let stickerSequence=0;
function audioAllowed(from: string, to: string) {
  return Boolean(voiceAudience.get(from)?.microphone.has(to) && voiceAudience.get(to)?.speaker.has(from));
}
function voicePeers(room: Room) {
  const humans = room.members.filter(member => !member.bot);
  for (const { id } of humans) {
    const socket = sockets.get(id);
    if (!socket) continue;
    const links: VoiceLink[] = humans.filter(peer => peer.id !== id).map(peer => ({
      id: peer.id, sendAudio: audioAllowed(id, peer.id), receiveAudio: audioAllowed(peer.id, id),
    })).filter(link => link.sendAudio || link.receiveAudio);
    send(socket, { type: 'voicePeers', links });
  }
}
const socketGuests = new WeakMap<WebSocket, Guest>();
const port = Number(process.env.GAME_SERVER_PORT ?? 2567);
const dataFile = process.env.DATA_FILE;
const connection = await openDatabase();
const accounts = connection ? new Accounts(connection.database,mailer,emailEnabled) : null;
if (accounts) setInterval(()=>{void accounts.db.query('DELETE FROM signup_challenges WHERE expires_at<=now()').catch(()=>{});},60_000).unref();
const store = connection ? new GameStore(connection.database) : null;
let queue: Promise<void> = Promise.resolve();
let storageFailed=false;
function enqueue(task: () => Promise<void>) {
  queue = queue.then(()=>storageFailed?undefined:task()).catch(error => {
    console.error('Game operation failed', error instanceof Error ? error.message : 'unknown');
    // Continuing from an uncommitted state could acknowledge data we cannot recover.
    if (store) { storageFailed=true; for(const room of rooms.values()) if(room.timer) clearTimeout(room.timer); for (const ws of sockets.values()) ws.close(1011,'Storage unavailable'); process.exitCode=1; server.close();setTimeout(()=>process.exit(1),1000).unref(); }
  });
}
let emitPresence: (id:string,online:boolean)=>void=()=>{};
const handler = accounts ? api(accounts,allowedOrigin,{
  rooms:()=>[...rooms.values()].map(room=>({code:room.code,players:room.members.length,phase:room.state?.phase ?? 'waiting'})),
  online:id=>sockets.has(id), revoke:id=>sockets.get(id)?.close(4003,'Session revoked'),onPresence:listener=>{emitPresence=listener;},
}) : null;
if (dataFile && existsSync(dataFile)) {
  const saved = JSON.parse(readFileSync(dataFile,'utf8')) as {guests:Guest[];rooms:(Omit<Room,'actions'|'timer'>&{actions:string[]})[]};
  for (const guest of saved.guests) guests.set(guest.id,guest);
  for (const entry of saved.rooms) rooms.set(entry.code,{...entry,actions:new Set(entry.actions.slice(-256)),receipts:entry.receipts?.slice(-256)});
}
async function persist(closedRoom?: Room) {
  if (store) {
    const snapshot = ({timer,actions,...room}: Room) => ({...room,actions:[...actions]});
    await store.save([...guests.values()], [...rooms.values()].map(snapshot), closedRoom && snapshot(closedRoom));
    return;
  }
  if (!dataFile) return;
  mkdirSync(dirname(dataFile),{recursive:true});
  const snapshot = JSON.stringify({guests:[...guests.values()],rooms:[...rooms.values()].map(({timer,actions,...room})=>({...room,actions:[...actions]}))});
  writeFileSync(`${dataFile}.tmp`,snapshot,{mode:0o600});
  renameSync(`${dataFile}.tmp`,dataFile);
}
const input = z.discriminatedUnion('type', [
  z.object({ type: z.literal('emailRequest'), email: z.string().trim().max(254).email().toLowerCase() }),
  z.object({ type: z.literal('emailConfirm'), code: z.string().regex(/^\d{6}$/) }),
  z.object({ type: z.literal('hello'), id: z.string().optional(), secret: z.string().optional(), name: z.string().max(24).optional() }),
  z.object({ type: z.literal('create'), capacity: z.number().int().min(2).max(6) }),
  z.object({ type: z.literal('find'), capacity: z.number().int().min(2).max(6) }),
  z.object({ type: z.literal('join'), code: z.string().regex(/^(?:\d{6}|[A-Fa-f0-9]{10})$/), resume: z.boolean().optional() }),
  z.object({ type: z.literal('ready'), value: z.boolean() }),
  z.object({ type: z.literal('addBot') }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('rematch'), ready: z.boolean() }),
  z.object({ type: z.literal('reaction'), reaction: z.enum(Object.keys(REACTIONS) as [Reaction,...Reaction[]]) }),
  z.object({ type: z.literal('sendSticker'), matchId: z.string().uuid(), to: z.string().max(100), sticker: z.enum(STICKERS.map(sticker=>sticker.id) as [StickerId,...StickerId[]]) }),
  z.object({ type: z.literal('roll'), actionId: z.string().uuid(), version: z.number().int().nonnegative() }),
  z.object({ type: z.literal('move'), actionId: z.string().uuid(), version: z.number().int().nonnegative(), token: z.number().int().min(0).max(3) }),
  z.object({ type: z.literal('chat'), text: z.string().trim().min(1).max(160), recipients: z.array(z.string().max(100)).max(5).optional() }),
  z.object({ type: z.literal('rename'), name: z.string().trim().min(1).max(24) }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.literal('voiceJoin'), microphone: z.array(z.string().max(100)).max(5), speaker: z.array(z.string().max(100)).max(5) }),
  z.object({ type: z.literal('voiceLeave') }),
  z.object({ type: z.literal('voiceSignal'),to:z.string().max(100),signal:z.object({
    description:z.object({type:z.enum(['offer','answer']),sdp:z.string().max(12000)}).optional(),
    candidate:z.object({candidate:z.string().max(2048),sdpMid:z.string().max(100).nullable().optional(),sdpMLineIndex:z.number().int().nullable().optional(),usernameFragment:z.string().max(256).optional()}).optional(),
  }) }),
]);
const send = (ws: WebSocket, payload: unknown) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload)); };
const error = (ws: WebSocket, message: string) => send(ws, { type: 'error', message });
const roomOf = (id: string) => [...rooms.values()].find(r => r.members.some(m => m.id === id));
async function broadcast(room: Room) {
  await persist();
  const hidden=new Set<string>();
  const blocked=new Map<string,Set<string>>();
  const playersWithPhotos=new Set<string>();
  if(connection) {
    const ids=room.members.map(member=>member.id).filter(id=>/^[0-9a-f-]{36}$/i.test(id));
    const [hiddenRows,blocks,photos]=await Promise.all([
      connection.database.query('SELECT id FROM chat_messages WHERE room_code=$1 AND hidden',[room.code]),
      connection.database.query('SELECT owner,target FROM blocks WHERE owner=ANY($1::uuid[])',[ids]),
      connection.database.query('SELECT user_id FROM profiles WHERE user_id=ANY($1::uuid[]) AND avatar LIKE $2',[ids,'data:image/webp;base64,%']),
    ]);
    for(const row of hiddenRows.rows) hidden.add(row.id);
    for(const row of blocks.rows) {if(!blocked.has(row.owner))blocked.set(row.owner,new Set());blocked.get(row.owner)!.add(row.target);}
    for(const row of photos.rows) playersWithPhotos.add(row.user_id);
  }
  const payload = {
    type: 'room', code: room.code, capacity: room.capacity, private: room.private, host: room.host,
    members: room.members.map(member => ({
      ...member,
      avatarId: playersWithPhotos.has(member.id) ? member.id : undefined,
      connected: Boolean(member.bot || sockets.has(member.id)),
    })),
    state: room.state, matchId:room.matchId, rematchVotes:room.rematchVotes, chat: room.chat, deadline: room.deadline ?? null, serverTime:Date.now(),
  };
  for (const m of room.members) if (!m.bot) {
    const socket=sockets.get(m.id);
    if(socket) send(socket,{...payload,chat:room.chat.filter(message=>!hidden.has(message.id) && !blocked.get(m.id)?.has(message.playerId ?? '') && (!message.recipients || message.playerId===m.id || message.recipients.includes(m.id)))});
  }
}
function publicCode(): string { let c: string; do { c = randomBytes(5).toString('hex').toUpperCase(); } while (rooms.has(c)); return c; }
async function privateCode(): Promise<string> {
  for(let attempt=0;attempt<40;attempt++) {
    const candidate=String(randomInt(100000,1000000));
    if(rooms.has(candidate)) continue;
    if(!connection) return candidate;
    const claim=await connection.database.query('INSERT INTO private_room_codes(code) VALUES($1) ON CONFLICT DO NOTHING RETURNING code',[candidate]);
    if(claim.rows.length) return candidate;
  }
  throw new Error('Could not reserve a room code.');
}
async function schedule(room: Room, previous?: LudoState, recovering = false) {
  if (room.timer) clearTimeout(room.timer);
  const state = room.state;
  if (!state || state.phase === 'finished') { room.deadline = undefined; await broadcast(room); return; }
  const actionTime = turnActionDelay(state, previous);
  room.deadline = actionDeadline(Date.now(), actionTime, recovering ? room.deadline : undefined);
  await broadcast(room);
  room.timer = setTimeout(() => enqueue(async () => {
    if (rooms.get(room.code) !== room || !room.state || room.state.version !== state.version) return;
    try {
      room.state = applyCommand(room.state, automaticCommand(room.state, () => randomInt(1,7)));
    } catch (e) { console.error('Turn timer failed', e);return; }
    await schedule(room, state);
  }), Math.max(0, room.deadline - Date.now()));
}
async function start(room: Room) {
  const nextVersion=(room.state?.version??-1)+1;
  room.matchId = newMatchId();
  room.rematchVotes=[];
  room.receipts=[];
  room.actions.clear();
  room.lastAction=undefined;
  room.state = {...createGame(room.members.map(m => ({ id: m.id, name: m.name, bot: m.bot ? 'medium' as const : undefined }))),version:nextVersion};
  await schedule(room);
}
const server = createServer((req,res) => {
  if(req.url==='/api/voice-config' && req.method==='GET') {
    const iceServers:object[]=[{urls:process.env.STUN_URL || 'stun:stun.l.google.com:19302'}];
    if(process.env.TURN_URL && process.env.TURN_SECRET) {
      const username=`${Math.floor(Date.now()/1000)+3600}:broplay`;
      iceServers.push({urls:process.env.TURN_URL,username,credential:createHmac('sha1',process.env.TURN_SECRET).update(username).digest('base64')});
    }
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({iceServers}));return;
  }
  if(req.url?.startsWith('/api/')) {
    if(handler) void handler(req,res);
    else { res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Accounts require a configured database.'})); }
    return;
  }
  if (req.url === '/health') { res.writeHead(storageFailed?503:200, {'content-type':'application/json'}); res.end(JSON.stringify({ok:!storageFailed,rooms:rooms.size})); return; }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, maxPayload: 16384, verifyClient: ({origin}: {origin: string}) => origin === allowedOrigin });
const responsiveSockets=new WeakSet<WebSocket>();
const heartbeat=setInterval(()=>{
  for(const socket of wss.clients){
    if(socket.readyState!==WebSocket.OPEN) continue;
    if(!responsiveSockets.delete(socket)){socket.terminate();continue;}
    socket.ping();
    if(socketGuests.has(socket))send(socket,{type:'heartbeat'});
  }
},12_000).unref();
wss.once('close',()=>clearInterval(heartbeat));
wss.on('connection', (ws,req) => {
  responsiveSockets.add(ws);
  ws.on('pong',()=>responsiveSockets.add(ws));
  let lastChat = 0;
  let lastReaction=0;
  let lastSticker=0;
  let burst=0;let windowStart=Date.now();
  let lastRoomRequest = 0;
  ws.on('message', data => {
    if(Date.now()-windowStart>10000) {burst=0;windowStart=Date.now();}
    if(++burst>100) {ws.close(1008,'Too many messages');return;}
    enqueue(async () => {
    let message: z.infer<typeof input>;
    try { message = input.parse(JSON.parse(data.toString())); } catch { error(ws,'Invalid message'); return; }
    if (message.type === 'hello') {
      if(socketGuests.has(ws)) return;
      const account = accounts ? await accounts.session(sessionCookie(req)) : null;
      let guest = message.id && message.secret ? guests.get(message.id) : undefined;
      if(account) { guest={id:account.id,secret:'',name:account.display_name,accountId:account.id,verifiedEmail:account.verified_at?account.email:undefined}; guests.set(guest.id,guest); }
      else if (!guest || guest.accountId || guest.secret !== message.secret) {
        guest = { id: randomUUID(), secret: randomBytes(24).toString('hex'), name: message.name?.trim() || 'Guest Player' };
        guests.set(guest.id, guest);
        await persist();
      }
      const prior = sockets.get(guest.id);
      if (prior && prior !== ws) {
        voiceAudience.delete(guest.id);
        prior.close(4001, 'Session moved');
      }
      socketGuests.set(ws, guest); sockets.set(guest.id, ws);
      if(guest.accountId)emitPresence(guest.id,true);
      const existing = roomOf(guest.id);
      send(ws, { type: 'welcome', ...guest, roomCode:existing?.code??null, emailEnabled: emailEnabled && !guest.accountId });
      if (existing) {
        if (existing.state) voicePeers(existing);
        await broadcast(existing);
      }
      return;
    }
    const guest = socketGuests.get(ws);
    if (!guest) { error(ws,'Connect first'); return; }
    if (sockets.get(guest.id) !== ws) return;
    if(guest.accountId && !(await accounts?.session(sessionCookie(req)))) { ws.close(4003,'Session expired'); return; }
    if (message.type === 'emailRequest' || message.type === 'emailConfirm') {
      if (!emailEnabled) { error(ws, 'Email verification is unavailable.'); return; }
      if (message.type === 'emailRequest') {
        void verification.request(guest.id, message.email)
          .then(() => send(ws, { type: 'emailSent' }))
          .catch(() => error(ws, 'Could not send a code. Check the address and try again later.'));
      } else {
        try {
          guest.verifiedEmail = verification.confirm(guest.id, message.code);
          await persist();
          send(ws, { type: 'emailVerified', email: guest.verifiedEmail });
        } catch { error(ws, 'Invalid or expired code.'); }
      }
      return;
    }
    if (message.type === 'create' || message.type === 'find' || message.type === 'join') {
      if (Date.now()-lastRoomRequest < 600) { error(ws,'Please wait before trying another room'); return; }
      lastRoomRequest = Date.now();
    }
    if (message.type === 'create' || message.type === 'find') {
      if (roomOf(guest.id)) { error(ws,'Already in a room'); return; }
      let room = message.type === 'find' ? [...rooms.values()].find(r => !r.private && !r.state && r.capacity === message.capacity && r.members.length < r.capacity && r.members.every(member=>sockets.get(member.id)?.readyState===WebSocket.OPEN)) : undefined;
      if (!room) { room = { code: message.type === 'create' ? await privateCode() : publicCode(), capacity: message.capacity, private: message.type === 'create', host: guest.id, members: [], chat: [], actions: new Set() }; rooms.set(room.code, room); }
      room.members.push({ id: guest.id, name: guest.name, ready: true });
      if (!room.private && room.members.length === room.capacity) await start(room); else await broadcast(room);
      return;
    }
    if (message.type === 'join') {
      const room = rooms.get(message.code.toUpperCase());
      if (!room) {
        if (message.resume) send(ws, { type: 'left', matchEnded: true });
        else error(ws,'Room not found');
        return;
      }
      if (!room.members.some(m => m.id === guest.id)) {
        if (room.state || room.members.length >= room.capacity || roomOf(guest.id)) { error(ws,'Room is full or already started'); return; }
        room.members.push({ id: guest.id, name: guest.name, ready: false });
      }
      await broadcast(room); return;
    }
    const room = roomOf(guest.id);
    if (message.type === 'rename') {
      if(guest.accountId) { error(ws,'Change your name in your profile.'); return; }
      if (room?.state) { error(ws,'Names cannot change during a match'); return; }
      guest.name=message.name;
      if (room) { const member=room.members.find(m=>m.id===guest.id); if(member) member.name=message.name; await broadcast(room); }
      else await persist();
      return;
    }
    if (!room) {
      if (!message.type.startsWith('voice')) error(ws,'Join a room first');
      return;
    }
    const member = room.members.find(m => m.id === guest.id)!;
    if (message.type === 'voiceJoin') {
      if (!room.state) return;
      const eligible = new Set(room.members.filter(player => !player.bot && player.id !== guest.id).map(player => player.id));
      voiceAudience.set(guest.id, {
        microphone: new Set(message.microphone.filter(id => eligible.has(id))),
        speaker: new Set(message.speaker.filter(id => eligible.has(id))),
      });
      voicePeers(room);
      return;
    }
    if (message.type === 'voiceLeave') { voiceAudience.delete(guest.id); voicePeers(room); return; }
    if(message.type==='voiceSignal') {
      if (!room.members.some(member => member.id === message.to)) return;
      if (!audioAllowed(guest.id, message.to) && !audioAllowed(message.to, guest.id)) return;
      const target=sockets.get(message.to);if(target)send(target,{type:'voiceSignal',from:guest.id,signal:message.signal});return;
    }
    if (message.type === 'leave') {
      const previous=room.state;
      voiceAudience.delete(guest.id);
      room.members=room.members.filter(player=>player.id!==guest.id);
      room.rematchVotes=room.rematchVotes?.filter(id=>id!==guest.id);
      if(room.host===guest.id) room.host=room.members.find(player=>!player.bot&&sockets.has(player.id))?.id??room.members.find(player=>!player.bot)?.id??'';
      if (!room.members.some(player=>!player.bot)) {
        clearTimeout(room.timer);
        room.deadline = undefined;
        if (previous && previous.phase!=='finished') room.state=cancelMatch(previous,member.id);
        rooms.delete(room.code);
        await persist(previous?room:undefined);
      } else if (previous&&previous.phase!=='finished') {
        room.state=resign(previous,member.id);
        const sameAction=room.state.turn===previous.turn&&room.state.phase===previous.phase;
        await schedule(room,previous,sameAction);
      } else {
        await broadcast(room);
      }
      if(previous)voicePeers(room);
      send(ws,{type:'left',matchEnded:Boolean(previous)});
      return;
    }
    if (message.type === 'ready') { if (room.state) return; member.ready = message.value; await broadcast(room); return; }
    if (message.type === 'addBot') {
      if (room.state || room.host !== guest.id || !room.private || room.members.length >= room.capacity) { error(ws,'Cannot add a computer player'); return; }
      const n = room.members.filter(m => m.bot).length+1;
      room.members.push({ id: `bot-${room.code}-${n}`, name: `Computer ${n}`, bot: true, ready: true }); await broadcast(room); return;
    }
    if (message.type === 'start') {
      if (room.state || room.host !== guest.id || room.members.length < 2 || !room.members.every(m=>m.ready&&(m.bot||sockets.get(m.id)?.readyState===WebSocket.OPEN))) { error(ws,'All players must be connected and ready'); return; }
      await start(room); return;
    }
    if (message.type === 'rematch') {
      if (room.state?.phase!=='finished') {error(ws,'Finish the match before voting for a rematch');return;}
      const humans=room.members.filter(player=>!player.bot);
      const votes=new Set(room.rematchVotes??[]);
      if(message.ready) votes.add(guest.id);else votes.delete(guest.id);
      room.rematchVotes=[...votes];
      if(room.members.length>=2&&humans.every(player=>votes.has(player.id)&&sockets.get(player.id)?.readyState===WebSocket.OPEN)) await start(room);
      else await broadcast(room);
      return;
    }
    if (message.type === 'reaction') {
      if(!room.state||Date.now()-lastReaction<1200)return;
      lastReaction=Date.now();
      const blockedBy=new Set<string>();
      if(connection) {
        const rows=await connection.database.query('SELECT owner FROM blocks WHERE target=$1',[guest.id]);
        for(const {owner} of rows.rows) blockedBy.add(owner);
      }
      const event={type:'reaction',sequence:++reactionSequence,playerId:guest.id,reaction:message.reaction};
      for(const target of room.members){const socket=sockets.get(target.id);if(socket&&!blockedBy.has(target.id))send(socket,event);}
      return;
    }
    if (message.type === 'sendSticker') {
      const reject=(reason:string)=>send(ws,{type:'stickerError',matchId:message.matchId,reason});
      if (!room.state || room.state.phase==='finished' || room.matchId!==message.matchId) {reject('This match is no longer available for stickers.');return;}
      if (Date.now()-lastSticker<1200) {reject('Wait a moment before sending another sticker.');return;}
      const recipient=room.members.find(player=>player.id===message.to&&!player.bot&&player.id!==guest.id);
      const target=recipient ? sockets.get(recipient.id) : undefined;
      if (!target || target.readyState!==WebSocket.OPEN) {reject('This player is unavailable for stickers.');return;}
      lastSticker=Date.now();
      if (connection) {
        const {rows}=await connection.database.query(`SELECT 1 FROM blocks WHERE
          (owner=$1 AND target=$2) OR (owner=$2 AND target=$1) LIMIT 1`,[guest.id,message.to]);
        if (rows.length) {reject('This player is unavailable for stickers.');return;}
      }
      if (target.readyState!==WebSocket.OPEN) {reject('This player is unavailable for stickers.');return;}
      send(target,{type:'sticker',matchId:room.matchId,sequence:++stickerSequence,from:guest.id,sticker:message.sticker});
      send(ws,{type:'stickerSent',matchId:room.matchId,to:message.to});
      return;
    }
    if (message.type === 'chat') {
      if (Date.now()-lastChat < 1500) { error(ws,'Please wait before sending another message'); return; }
      const recipients=message.recipients ? [...new Set(message.recipients)] : undefined;
      if(recipients && (!recipients.length || recipients.some(id=>id===guest.id || !room.members.some(member=>member.id===id && !member.bot)))) { error(ws,'Choose players in this match.'); return; }
      lastChat = Date.now();
      room.chat.push({ id: randomUUID(), playerId:guest.id, name: guest.name, text: message.text, time: Date.now(), recipients });
      room.chat = room.chat.slice(-40); await broadcast(room); return;
    }
    if (message.type === 'roll' || message.type === 'move') {
      const state = room.state;
      try {
        const receipt = findReceipt(room.receipts ?? [],guest.id,message);
        if (receipt) { send(ws,{type:'ack',actionId:message.actionId,version:receipt.committedVersion}); return; }
      } catch (e) { error(ws,e instanceof Error ? e.message : 'Invalid action'); return; }
      if (!state || state.players[state.turn].id !== guest.id) { error(ws,'It is not your turn'); return; }
      if (state.version !== message.version) { await broadcast(room); error(ws,'The match changed. Please try again.'); return; }
      try {
        room.state = applyCommand(state, message.type === 'roll'
          ? { type:'roll', playerId:guest.id, version:message.version, dice:randomInt(1,7) }
          : { type:'move', playerId:guest.id, version:message.version, token:message.token });
        room.actions.add(message.actionId);
        if (room.actions.size > 256) room.actions.delete(room.actions.values().next().value!);
        room.receipts = rememberAction(room.receipts ?? [],guest.id,message,room.state.version);
        room.lastAction={id:message.actionId,version:room.state.version};
      } catch(e) { error(ws,e instanceof Error?e.message:'Invalid action');return; }
      await schedule(room, state);
      send(ws,{type:'ack',actionId:message.actionId,version:room.state.version});
    }
    });
  });
  ws.on('close', () => enqueue(async () => {
    const guest = socketGuests.get(ws);
    if (guest && sockets.get(guest.id) === ws) { sockets.delete(guest.id);if(guest.accountId)emitPresence(guest.id,false);voiceAudience.delete(guest.id); const room = roomOf(guest.id); if (room) {voicePeers(room);await broadcast(room);} }
  }));
});
async function boot() {
  if(connection && store) {
    await migrate(connection.database);
    const saved=await store.load();
    if(saved.rooms.length || saved.guests.length) { rooms.clear();guests.clear(); }
    for(const guest of saved.guests) guests.set(guest.id,guest);
    for(const entry of saved.rooms) rooms.set(entry.code,{...entry,actions:new Set(entry.actions.slice(-256)),receipts:entry.receipts?.slice(-256)});
  }
  for (const room of rooms.values()) {
    if (!room.state) continue;
    room.state = restoreLudoState(room.state);
    if (!room.matchId) room.matchId = newMatchId();
  }
  if (store) await persist();
  for(const room of rooms.values()) if(room.state && room.state.phase!=='finished') await schedule(room, undefined, true);
  server.listen(port,()=>console.log(`Bro Play game server listening on ${port}`));
}
void boot().catch(error=>{console.error('Startup failed',error);process.exit(1);});
process.on('SIGTERM',()=>{
  for(const room of rooms.values()) if(room.timer) clearTimeout(room.timer);
  for(const ws of sockets.values()) ws.close(1001,'Server restarting');
  wss.close();server.close();
  void queue.finally(()=>connection?.close());
});

}
void main().catch(error=>{console.error("Server initialization failed",error);process.exit(1);});
