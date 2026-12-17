import { createServer } from 'node:http';
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import { chooseBotMove, createGame, legalMoves, move, resign, roll, type LudoState } from '../lib/ludo';

import { EmailVerification, sendVerification } from './email-verification';
const verification = new EmailVerification(sendVerification);
const emailEnabled = Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM);
type Guest = { id: string; secret: string; name: string; verifiedEmail?: string };
type Member = { id: string; name: string; ready: boolean; bot?: boolean };
type Room = { code: string; capacity: number; private: boolean; host: string; members: Member[]; state?: LudoState; chat: { id: string; name: string; text: string; time: number }[]; deadline?: number; timer?: NodeJS.Timeout; actions: Set<string> };
const rooms = new Map<string, Room>();
const guests = new Map<string, Guest>();
const sockets = new Map<string, WebSocket>();
const socketGuests = new WeakMap<WebSocket, Guest>();
const allowedOrigin = process.env.ALLOWED_ORIGIN ?? 'http://localhost:3000';
const port = Number(process.env.GAME_SERVER_PORT ?? 2567);
const dataFile = process.env.DATA_FILE;
if (dataFile && existsSync(dataFile)) {
  const saved = JSON.parse(readFileSync(dataFile,'utf8')) as {guests:Guest[];rooms:(Omit<Room,'actions'|'timer'>&{actions:string[]})[]};
  for (const guest of saved.guests) guests.set(guest.id,guest);
  for (const entry of saved.rooms) rooms.set(entry.code,{...entry,actions:new Set(entry.actions)});
}
function persist() {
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
  z.object({ type: z.literal('join'), code: z.string().length(10) }),
  z.object({ type: z.literal('ready'), value: z.boolean() }),
  z.object({ type: z.literal('addBot') }),
  z.object({ type: z.literal('start') }),
  z.object({ type: z.literal('roll'), actionId: z.string().uuid(), version: z.number().int().nonnegative() }),
  z.object({ type: z.literal('move'), actionId: z.string().uuid(), version: z.number().int().nonnegative(), token: z.number().int().min(0).max(3) }),
  z.object({ type: z.literal('chat'), text: z.string().trim().min(1).max(160) }),
  z.object({ type: z.literal('rename'), name: z.string().trim().min(1).max(24) }),
  z.object({ type: z.literal('leave') }),
]);
const send = (ws: WebSocket, payload: unknown) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload)); };
const error = (ws: WebSocket, message: string) => send(ws, { type: 'error', message });
const roomOf = (id: string) => [...rooms.values()].find(r => r.members.some(m => m.id === id));
function broadcast(room: Room) {
  persist();
  const payload = { type: 'room', code: room.code, capacity: room.capacity, private: room.private, host: room.host, members: room.members.map(m => ({ ...m, connected: m.bot || sockets.has(m.id) })), state: room.state, chat: room.chat, deadline: room.deadline ?? null };
  for (const m of room.members) if (!m.bot) { const socket = sockets.get(m.id); if (socket) send(socket, payload); }
}
function code(): string { let c: string; do { c = randomBytes(5).toString('hex').toUpperCase(); } while (rooms.has(c)); return c; }
function schedule(room: Room) {
  if (room.timer) clearTimeout(room.timer);
  const state = room.state;
  if (!state || state.phase === 'finished') { room.deadline = undefined; broadcast(room); return; }
  const current = state.players[state.turn];
  const isBot = Boolean(current.bot);
  room.deadline = Date.now() + (isBot ? 1150 : 25_000);
  broadcast(room);
  room.timer = setTimeout(() => {
    if (!room.state || room.state.version !== state.version) return;
    try {
      if (room.state.phase === 'roll') room.state = roll(room.state, randomInt(1,7));
      else if (room.state.phase === 'move') room.state = move(room.state, isBot ? chooseBotMove(room.state, current.bot!) : legalMoves(room.state)[0]);
      schedule(room);
    } catch (e) { console.error('Turn timer failed', e); }
  }, isBot ? 1150 : 25_000);
}
function start(room: Room) {
  room.state = createGame(room.members.map(m => ({ id: m.id, name: m.name, bot: m.bot ? 'medium' as const : undefined })));
  schedule(room);
}
const server = createServer((req,res) => {
  if (req.url === '/health') { res.writeHead(200, {'content-type':'application/json'}); res.end(JSON.stringify({ok:true,rooms:rooms.size})); return; }
  res.writeHead(404); res.end();
});
const wss = new WebSocketServer({ server, maxPayload: 2048, verifyClient: ({origin}: {origin: string}) => origin === allowedOrigin });
wss.on('connection', ws => {
  let lastChat = 0;
  let lastRoomRequest = 0;
  ws.on('message', data => {
    let message: z.infer<typeof input>;
    try { message = input.parse(JSON.parse(data.toString())); } catch { error(ws,'Invalid message'); return; }
    if (message.type === 'hello') {
      let guest = message.id && message.secret ? guests.get(message.id) : undefined;
      if (!guest || guest.secret !== message.secret) {
        guest = { id: randomUUID(), secret: randomBytes(24).toString('hex'), name: message.name?.trim() || 'Guest Player' };
        guests.set(guest.id, guest);
        persist();
      }
      const prior = sockets.get(guest.id);
      if (prior && prior !== ws) prior.close(4001, 'Session moved');
      socketGuests.set(ws, guest); sockets.set(guest.id, ws);
      send(ws, { type: 'welcome', ...guest, emailEnabled });
      const existing = roomOf(guest.id); if (existing) broadcast(existing);
      return;
    }
    const guest = socketGuests.get(ws);
    if (!guest) { error(ws,'Connect first'); return; }
    if (message.type === 'emailRequest' || message.type === 'emailConfirm') {
      if (!emailEnabled) { error(ws, 'Email verification is unavailable.'); return; }
      if (message.type === 'emailRequest') {
        void verification.request(guest.id, message.email)
          .then(() => send(ws, { type: 'emailSent' }))
          .catch(() => error(ws, 'Could not send a code. Check the address and try again later.'));
      } else {
        try {
          guest.verifiedEmail = verification.confirm(guest.id, message.code);
          persist();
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
      let room = message.type === 'find' ? [...rooms.values()].find(r => !r.private && !r.state && r.capacity === message.capacity && r.members.length < r.capacity) : undefined;
      if (!room) { room = { code: code(), capacity: message.capacity, private: message.type === 'create', host: guest.id, members: [], chat: [], actions: new Set() }; rooms.set(room.code, room); }
      room.members.push({ id: guest.id, name: guest.name, ready: true });
      if (!room.private && room.members.length === room.capacity) start(room); else broadcast(room);
      return;
    }
    if (message.type === 'join') {
      const room = rooms.get(message.code.toUpperCase());
      if (!room) { error(ws,'Room not found'); return; }
      if (!room.members.some(m => m.id === guest.id)) {
        if (room.state || room.members.length >= room.capacity || roomOf(guest.id)) { error(ws,'Room is full or already started'); return; }
        room.members.push({ id: guest.id, name: guest.name, ready: false });
      }
      broadcast(room); return;
    }
    const room = roomOf(guest.id);
    if (message.type === 'rename') {
      if (room?.state) { error(ws,'Names cannot change during a match'); return; }
      guest.name=message.name;
      if (room) { const member=room.members.find(m=>m.id===guest.id); if(member) member.name=message.name; broadcast(room); }
      else persist();
      return;
    }
    if (!room) { error(ws,'Join a room first'); return; }
    const member = room.members.find(m => m.id === guest.id)!;
    if (message.type === 'leave') {
      if (room.state && room.state.phase !== 'finished' && !room.state.rankings.includes(guest.id)) room.state = resign(room.state,guest.id);
      room.members = room.members.filter(m=>m.id!==guest.id);
      if (room.host===guest.id) room.host=room.members.find(m=>!m.bot)?.id ?? '';
      send(ws,{type:'left'});
      if (!room.members.some(m=>!m.bot)) { if(room.timer) clearTimeout(room.timer); rooms.delete(room.code); persist(); }
      else if(room.state) schedule(room);
      else broadcast(room);
      return;
    }
    if (message.type === 'ready') { if (room.state) return; member.ready = message.value; broadcast(room); return; }
    if (message.type === 'addBot') {
      if (room.state || room.host !== guest.id || !room.private || room.members.length >= room.capacity) { error(ws,'Cannot add a computer player'); return; }
      const n = room.members.filter(m => m.bot).length+1;
      room.members.push({ id: `bot-${room.code}-${n}`, name: `Computer ${n}`, bot: true, ready: true }); broadcast(room); return;
    }
    if (message.type === 'start') {
      if (room.state || room.host !== guest.id || room.members.length < 2 || !room.members.every(m=>m.ready)) { error(ws,'All players must be ready'); return; }
      start(room); return;
    }
    if (message.type === 'chat') {
      if (Date.now()-lastChat < 1500) { error(ws,'Please wait before sending another message'); return; }
      lastChat = Date.now();
      room.chat.push({ id: randomUUID(), name: guest.name, text: message.text, time: Date.now() });
      room.chat = room.chat.slice(-40); broadcast(room); return;
    }
    if (message.type === 'roll' || message.type === 'move') {
      const state = room.state;
      if (!state || state.players[state.turn].id !== guest.id) { error(ws,'It is not your turn'); return; }
      if (room.actions.has(message.actionId)) return;
      if (state.version !== message.version) { broadcast(room); return; }
      try {
        room.state = message.type === 'roll' ? roll(state,randomInt(1,7)) : move(state,message.token);
        room.actions.add(message.actionId);
        if (room.actions.size > 1000) room.actions.clear();
        schedule(room);
      } catch(e) { error(ws,e instanceof Error?e.message:'Invalid action'); }
    }
  });
  ws.on('close', () => {
    const guest = socketGuests.get(ws);
    if (guest && sockets.get(guest.id) === ws) { sockets.delete(guest.id); const room = roomOf(guest.id); if (room) broadcast(room); }
  });
});
server.listen(port, () => console.log(`Bro Play game server listening on ${port}`));
for (const room of rooms.values()) if (room.state && room.state.phase !== 'finished') schedule(room);
process.on('SIGTERM', () => { for (const room of rooms.values()) if (room.timer) clearTimeout(room.timer); wss.close(); server.close(); });
