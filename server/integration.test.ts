import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomInt } from 'node:crypto';
import WebSocket from 'ws';
import { legalMoves, move as applyMove, type LudoState } from '../lib/ludo';
import { AUTO_MOVE_MS } from '../lib/ludo-presentation';

const port=randomInt(31000,45000);
const endpoint=`ws://127.0.0.1:${port}`;
let server: ChildProcess;
const clients: WebSocket[]=[];
const waitMessage=(ws:WebSocket,predicate:(data:any)=>boolean,timeout=3000)=>new Promise<any>((resolve,reject)=>{
  const timer=setTimeout(()=>{ws.off('message',onMessage);reject(new Error('Timed out waiting for server message'));},timeout);
  const onMessage=(raw:WebSocket.RawData)=>{let data:any;try{data=JSON.parse(raw.toString());}catch{return;}if(predicate(data)){clearTimeout(timer);ws.off('message',onMessage);resolve(data);}};
  ws.on('message',onMessage);
});
const send=(ws:WebSocket,data:object)=>ws.send(JSON.stringify(data));
async function connect(name:string){
  const ws=new WebSocket(endpoint,{headers:{Origin:'http://localhost:3000'}});
  clients.push(ws);
  await new Promise<void>((resolve,reject)=>{ws.once('open',()=>resolve());ws.once('error',reject);});
  const welcome=waitMessage(ws,(d)=>d.type==='welcome');
  send(ws,{type:'hello',name});
  return {ws,guest:await welcome};
}
beforeAll(async()=>{
  server=spawn(process.execPath,['node_modules/tsx/dist/cli.mjs','server/index.ts'],{cwd:process.cwd(),env:{...process.env,GAME_SERVER_PORT:String(port),ALLOWED_ORIGIN:'http://localhost:3000'},stdio:'ignore'});
  for(let i=0;i<40;i++){
    try{const res=await fetch(`http://127.0.0.1:${port}/health`);if(res.ok)return;}catch{}
    await new Promise(r=>setTimeout(r,100));
  }
  throw new Error('Server did not start');
},10000);
afterAll(()=>{for(const ws of clients)ws.close();server?.kill();});

describe('authoritative room server',()=>{
  it('runs computer turns through the engine in a private room',async()=>{
    const host=await connect('Private bot host');
    const created=waitMessage(host.ws,data=>data.type==='room');
    send(host.ws,{type:'create',capacity:2});await created;
    const added=waitMessage(host.ws,data=>data.type==='room'&&data.members.length===2);
    send(host.ws,{type:'addBot'});const lobby=await added;
    const botId=lobby.members.find((member:any)=>member.bot).id;
    const started=waitMessage(host.ws,data=>data.type==='room'&&data.state);
    send(host.ws,{type:'start'});let state:LudoState=(await started).state;
    while(state.players[state.turn].id===host.guest.id) {
      const update=waitMessage(host.ws,data=>data.type==='room'&&data.state?.version>state.version);
      send(host.ws,{type:state.phase==='roll'?'roll':'move',token:legalMoves(state)[0],actionId:crypto.randomUUID(),version:state.version});
      state=(await update).state;
    }
    const botRoll=await waitMessage(host.ws,data=>data.type==='room'&&data.state?.lastEvent?.playerId===botId&&data.state.lastEvent.kind==='roll',6000);
    expect(botRoll.state.lastRoll.playerId).toBe(botId);
    expect(botRoll.state.ruleset).toBe('broplay-classic-v1');
    if(botRoll.state.phase==='move') {
      const botMove=await waitMessage(host.ws,data=>data.type==='room'&&data.state?.lastEvent?.playerId===botId&&data.state.lastEvent.kind==='move',6000);
      expect(botMove.state.tokens[botId].some((step:number)=>step===0)).toBe(true);
    }
    const left=waitMessage(host.ws,data=>data.type==='left');send(host.ws,{type:'leave'});await left;
  });
  it('automatically moves a single legal piece and synchronizes both clients', async () => {
    const players = [await connect('Auto Ada'), await connect('Auto Ben')];
    const started = players.map(player => waitMessage(player.ws, data => data.type === 'room' && data.state));
    players.forEach(player => send(player.ws, { type:'find', capacity:2 }));
    let state: LudoState = (await Promise.all(started))[0].state;
    for (let attempt = 0; attempt < 80; attempt++) {
      const actor = players.find(player => player.guest.id === state.players[state.turn].id)!;
      const choices = legalMoves(state);
      if (choices.length === 1) {
        const expected = applyMove(state, choices[0]);
        const automatic = players.map(player => waitMessage(player.ws, data => data.type === 'room' && data.state?.version > state.version));
        const views = await Promise.all(automatic);
        expect(views[0].state.tokens).toEqual(expected.tokens);
        expect(views[1].state).toEqual(views[0].state);
        const survivor=players.find(player=>player!==actor)!;
        const result=waitMessage(survivor.ws,data=>data.type==='room'&&data.state?.phase==='finished');
        const left=waitMessage(actor.ws,data=>data.type==='left');
        send(actor.ws, { type:'leave' });
        expect((await result).state.rankings).toEqual([survivor.guest.id]);
        await left;
        return;
      }
      const updated = waitMessage(players[0].ws, data => data.type === 'room' && data.state?.version > state.version);
      send(actor.ws, { type: state.phase === 'roll' ? 'roll' : 'move', token:choices[0], actionId:crypto.randomUUID(), version:state.version });
      const room = await updated;
      state = room.state;
      if (legalMoves(state).length === 1) expect(room.deadline-room.serverTime).toBeLessThanOrEqual(AUTO_MOVE_MS);
    }
    throw new Error('No single-piece roll was reached');
  });
  for(const count of [2,3,4,5,6]) it(`matches ${count} independent clients into one public game`,async()=>{
    const players: Awaited<ReturnType<typeof connect>>[]=[];
    for(let index=0;index<count;index++) players.push(await connect(`Public ${count}-${index}`));
    const started=players.map(player=>waitMessage(player.ws,data=>data.type==='room' && data.state?.phase==='roll'));
    for(const player of players) send(player.ws,{type:'find',capacity:count});
    const views=await Promise.all(started);
    expect(new Set(views.map(view=>view.code)).size).toBe(1);
    expect(views.every(view=>view.state.players.length===count)).toBe(true);
    const actor=players.find(player=>player.guest.id===views[0].state.players[0].id)!;
    const actionId=crypto.randomUUID();
    const ack=waitMessage(actor.ws,data=>data.type==='ack' && data.actionId===actionId);
    send(actor.ws,{type:'roll',actionId,version:0});
    const first=await ack;
    const duplicate=waitMessage(actor.ws,data=>data.type==='ack' && data.actionId===actionId);
    send(actor.ws,{type:'roll',actionId,version:0});
    expect((await duplicate).version).toBe(first.version);
    if (count === 6) {
      const sender=players[0],recipient=players[1];
      const delivered=waitMessage(recipient.ws,data=>data.type==='sticker');
      const confirmed=waitMessage(sender.ws,data=>data.type==='stickerSent');
      const observers=players.filter(player=>player!==recipient);
      const leaked: any[]=[];
      const watch=(raw:WebSocket.RawData)=>{const event=JSON.parse(raw.toString());if(event.type==='sticker')leaked.push(event);};
      observers.forEach(({ws})=>ws.on('message',watch));
      send(sender.ws,{type:'sendSticker',matchId:views[0].matchId,to:recipient.guest.id,sticker:'victory'});
      expect(await delivered).toMatchObject({from:sender.guest.id,sticker:'victory',matchId:views[0].matchId});
      expect(await confirmed).toMatchObject({to:recipient.guest.id,matchId:views[0].matchId});
      const rejected=waitMessage(recipient.ws,data=>data.type==='stickerError');
      send(recipient.ws,{type:'sendSticker',matchId:views[0].matchId,to:recipient.guest.id,sticker:'clap'});
      expect((await rejected).reason).toContain('unavailable');
      const watching=players.filter((_,index)=>index!==3);
      const continued=watching.map(({ws})=>waitMessage(ws,data=>data.type==='room'&&data.state?.lastEvent?.kind==='resign'));
      const exit=waitMessage(players[3].ws,data=>data.type==='left');
      send(players[3].ws, { type: 'leave' });
      expect((await exit).matchEnded).toBe(true);
      const ongoing=await Promise.all(continued);
      observers.forEach(({ws})=>ws.off('message',watch));
      expect(leaked).toEqual([]);
      expect(ongoing.every(view=>view.members.length===5&&view.state.phase!=='finished')).toBe(true);
      expect(ongoing[0].state.players.find((player:any)=>player.id===players[3].guest.id).resigned).toBe(true);
    }
  });
  it('creates a room, synchronizes two players, and rejects the wrong turn',async()=>{
    const a=await connect('Ada');const b=await connect('Ben');
    const created=waitMessage(a.ws,d=>d.type==='room'&&d.members.length===1);
    send(a.ws,{type:'create',capacity:2});
    const first=await created;
    expect(first.code).toMatch(/^\d{6}$/);
    const joined=waitMessage(b.ws,d=>d.type==='room'&&d.members.length===2);
    send(b.ws,{type:'join',code:first.code});
    await joined;
    const ready=waitMessage(a.ws,d=>d.type==='room'&&d.members[1].ready);
    send(b.ws,{type:'ready',value:true});await ready;
    const started=waitMessage(a.ws,d=>d.type==='room'&&d.state?.phase==='roll');
    send(a.ws,{type:'start'});const room=await started;
    expect(room.state.players).toHaveLength(2);
    expect(room.deadline - Date.now()).toBeGreaterThan(59_000);
    expect(room.deadline - Date.now()).toBeLessThanOrEqual(60_000);
    const reacted=waitMessage(b.ws,d=>d.type==='reaction');
    send(a.ws,{type:'reaction',reaction:'nice'});
    expect(await reacted).toMatchObject({playerId:a.guest.id,reaction:'nice'});
    const invalidReaction=waitMessage(b.ws,d=>d.type==='error');
    send(b.ws,{type:'reaction',reaction:'not-allowed'});
    expect((await invalidReaction).message).toBe('Invalid message');
    const onlyOneEnabled = waitMessage(a.ws, d => d.type === 'voicePeers');
    send(a.ws, { type: 'voiceJoin', microphone: [b.guest.id], speaker: [] });
    expect((await onlyOneEnabled).links).toEqual([]);
    const mutual = waitMessage(a.ws, d => d.type === 'voicePeers');
    const listener = waitMessage(b.ws, d => d.type === 'voicePeers' && d.links.length > 0);
    send(b.ws, { type: 'voiceJoin', microphone: [], speaker: [a.guest.id] });
    expect((await mutual).links).toEqual([{ id: b.guest.id, sendAudio: true, receiveAudio: false }]);
    expect((await listener).links).toEqual([{ id: a.guest.id, sendAudio: false, receiveAudio: true }]);
    const muted = waitMessage(b.ws, d => d.type === 'voicePeers' && d.links.length === 0);
    send(a.ws, { type: 'voiceLeave' });
    expect((await muted).links).toEqual([]);
    const denied=waitMessage(b.ws,d=>d.type==='error');
    send(b.ws,{type:'roll',actionId:crypto.randomUUID(),version:room.state.version});
    expect((await denied).message).toBe('It is not your turn');
    const updated=waitMessage(a.ws,d=>d.type==='room'&&d.state?.version>room.state.version);
    const observed=waitMessage(b.ws,d=>d.type==='room'&&d.state?.version>room.state.version);
    send(a.ws,{type:'roll',actionId:crypto.randomUUID(),version:room.state.version});
    const rolled=await updated;
    expect(rolled.state.lastRoll.value).toBeGreaterThanOrEqual(1);
    expect(rolled.state.lastRoll.value).toBeLessThanOrEqual(6);
    expect((await observed).state.lastRoll).toEqual(rolled.state.lastRoll);
    expect(rolled.state.event).toMatch(/rolled [1-6]/);
    b.ws.close();
    const reconnected=new WebSocket(endpoint,{headers:{Origin:'http://localhost:3000'}});
    clients.push(reconnected);
    await new Promise<void>((resolve,reject)=>{reconnected.once('open',()=>resolve());reconnected.once('error',reject);});
    const welcome=waitMessage(reconnected,d=>d.type==='welcome');
    const restored=waitMessage(reconnected,d=>d.type==='room'&&d.code===first.code);
    send(reconnected,{type:'hello',id:b.guest.id,secret:b.guest.secret});
    expect((await welcome).roomCode).toBe(first.code);
    const snapshot=await restored;
    expect(snapshot.state).toEqual(rolled.state);
    expect(snapshot.deadline).toBe(rolled.deadline);
    const result=waitMessage(a.ws,d=>d.type==='room'&&d.state?.phase==='finished');
    const confirmed=waitMessage(reconnected,d=>d.type==='left');
    send(reconnected,{type:'leave'});
    expect((await confirmed).matchEnded).toBe(true);
    const finished=await result;
    expect(finished.state.rankings).toEqual([a.guest.id]);
    expect(finished.members).toHaveLength(1);
    const rejected=waitMessage(reconnected,d=>d.type==='error');
    send(reconnected,{type:'join',code:first.code,resume:true});
    expect((await rejected).message).toBe('Room is full or already started');
  });
});
