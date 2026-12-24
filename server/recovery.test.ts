import { expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { randomInt, randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import { createGame, resign, roll, type LudoState } from '../lib/ludo';
import type { ActionReceipt } from './action-receipts';

const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const players=[{id:'p0',name:'Ada'},{id:'p1',name:'Ben'}];
function message(ws:WebSocket,predicate:(data:any)=>boolean) {
  return new Promise<any>((resolve,reject)=>{
    const timer=setTimeout(()=>{ws.off('message',receive);reject(new Error('Missing recovery message'));},5000);
    function receive(raw:WebSocket.RawData) {
      const data=JSON.parse(raw.toString());
      if(predicate(data)){clearTimeout(timer);ws.off('message',receive);resolve(data);}
    }
    ws.on('message',receive);
  });
}
async function fixture(state:LudoState,deadline:number,receipts:ActionReceipt[]=[]) {
  const directory=await mkdtemp(join(tmpdir(),'broplay-recovery-'));
  const file=join(directory,'rooms.json'),port=randomInt(31000,45000);
  await writeFile(file,JSON.stringify({guests:players.map(player=>({...player,secret:'test-only-secret'})),rooms:[{
    code:'123456',capacity:2,private:true,host:'p0',members:players.map(player=>({...player,ready:true})),state,chat:[],actions:Array.from({length:300},(_,i)=>`legacy-${i}`),deadline,receipts,
  }]}));
  let server:ChildProcess|undefined;
  const sockets:WebSocket[]=[];
  const stop=async()=>{
    sockets.splice(0).forEach(socket=>socket.terminate());
    if(server&&server.exitCode===null){const exited=new Promise<void>(resolve=>server!.once('exit',()=>resolve()));server.kill();await exited;}
  };
  const start=async()=>{
    server=spawn(process.execPath,['--import','tsx','server/index.ts'],{env:{...process.env,GAME_SERVER_PORT:String(port),ALLOWED_ORIGIN:'http://localhost:3000',DATA_FILE:file,DATABASE_URL:'',DEV_DATABASE_DIR:'',RESEND_API_KEY:''},stdio:'ignore'});
    for(let attempt=0;attempt<100;attempt++) {
      try{if((await fetch(`http://127.0.0.1:${port}/health`)).ok)return;}catch{}
      await pause(50);
    }
    throw new Error('Recovery server did not start');
  };
  const connect=async(id='p0')=>{
    const socket=new WebSocket(`ws://127.0.0.1:${port}`,{headers:{Origin:'http://localhost:3000'}});sockets.push(socket);
    await new Promise<void>((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
    const room=message(socket,data=>data.type==='room');
    socket.send(JSON.stringify({type:'hello',id,secret:'test-only-secret'}));
    return {socket,room:await room};
  };
  return {start,stop,connect,read:async()=>JSON.parse(await readFile(file,'utf8')),cleanup:async()=>{
    await stop();
    if(dirname(resolve(directory))!==resolve(tmpdir())||!basename(directory).startsWith('broplay-recovery-')) throw new Error('Unexpected test cleanup path');
    await rm(directory,{recursive:true,force:true});
  }};
}

it('retains the original deadline and committed action receipt across restarts',async()=>{
  const state=roll(roll(createGame(players),2),3);
  const actionId=randomUUID(),deadline=Date.now()+40000;
  const test=await fixture(state,deadline,[{playerId:'p0',request:{type:'roll',version:0,actionId},committedVersion:1}]);
  try {
    await test.start();
    expect((await test.connect()).room.deadline).toBe(deadline);
    expect((await test.read()).rooms[0].actions).toHaveLength(256);
    await test.stop();await test.start();
    const {socket,room}=await test.connect();
    expect(room.deadline).toBe(deadline);expect(Math.abs(room.serverTime-Date.now())).toBeLessThan(1500);
    const ack=message(socket,data=>data.type==='ack');
    socket.send(JSON.stringify({type:'roll',version:0,actionId}));
    expect((await ack).version).toBe(1);
    const rejected=message(socket,data=>data.type==='error');
    socket.send(JSON.stringify({type:'move',version:0,actionId,token:0}));
    expect((await rejected).message).toContain('different action');
    expect((await test.read()).rooms[0].state.version).toBe(state.version);
  } finally {await test.cleanup();}
},20000);

it('executes an expired automatic move once after recovery',async()=>{
  const initial=createGame(players);initial.tokens.p0[0]=5;
  const state=roll(initial,3),test=await fixture(state,Date.now()-1000);
  try {
    await test.start();const {socket,room}=await test.connect();
    const restored=room.state.version>state.version?room:await message(socket,data=>data.type==='room'&&data.state.version>state.version);
    expect(restored.state.tokens.p0[0]).toBe(8);expect(restored.state.version).toBe(state.version+1);
    expect(restored.state.lastEvent.kind).toBe('move');expect(restored.state.turn).toBe(1);
    await pause(200);
    expect((await test.read()).rooms[0].state.version).toBe(state.version+1);
  } finally {await test.cleanup();}
},15000);

it('starts a fresh match only after both returning players vote and rejects actions from the old round',async()=>{
  const state=resign(createGame(players),'p1');
  const test=await fixture(state,Date.now()+30_000);
  try {
    await test.start();
    const a=await test.connect(),b=await test.connect('p1');
    const firstVote=message(a.socket,data=>data.type==='room'&&data.rematchVotes?.length===1);
    a.socket.send(JSON.stringify({type:'rematch',ready:true}));
    expect((await firstVote).state.phase).toBe('finished');
    const restarted=message(a.socket,data=>data.type==='room'&&data.state?.version>state.version);
    const otherView=message(b.socket,data=>data.type==='room'&&data.state?.version>state.version);
    b.socket.send(JSON.stringify({type:'rematch',ready:true}));
    const [fresh,peer]=await Promise.all([restarted,otherView]);
    expect(fresh.matchId).not.toBe(a.room.matchId);
    expect(fresh.state.tokens).toEqual(createGame(players).tokens);
    expect(fresh.state).toEqual(peer.state);
    expect(fresh.rematchVotes).toEqual([]);
    const stale=message(a.socket,data=>data.type==='error');
    a.socket.send(JSON.stringify({type:'roll',version:0,actionId:randomUUID()}));
    expect((await stale).message).toContain('match changed');
  } finally {await test.cleanup();}
},15000);
