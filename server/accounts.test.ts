import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { Accounts, passwordHash, tokenHash } from './accounts';
import { migrate, type Database, type Sql } from './database';
import { createServer, type Server } from 'node:http';
import { api } from './api';
import { GameStore } from './game-store';
import { cancelMatch, createGame, roll, resign } from '../lib/ludo';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

let pg: PGlite;
let db: Database;
let accounts: Accounts;
let http:Server;
let base:string;
const mail: {email:string;purpose:string;token:string}[]=[];
async function createAccount(email:string,username:string,password:string,name:string) {
  const pending=await accounts.startSignup(username,email);
  await accounts.verifySignup(pending,mail.at(-1)!.token);
  return accounts.finishSignup(pending,name,password);
}
beforeAll(async()=>{
  pg=new PGlite();
  const query: Sql['query']=async (sql,values)=> {
    if(!values && (sql.includes('CREATE TABLE users') || sql.includes('CREATE TABLE signup_challenges') || sql.includes('CREATE SEQUENCE broplay_public_id_seq') || sql.includes('CREATE TABLE direct_messages') || sql.includes('ALTER TABLE chat_messages'))) { await pg.exec(sql); return {rows:[]}; }
    return pg.query(sql,values);
  };
  db={query,transaction:work=>pg.transaction(tx=>work({query:async(sql,values)=>{
    if(!values && (sql.includes('CREATE TABLE users') || sql.includes('CREATE TABLE signup_challenges') || sql.includes('CREATE SEQUENCE broplay_public_id_seq') || sql.includes('CREATE TABLE direct_messages') || sql.includes('ALTER TABLE chat_messages'))) { await tx.exec(sql);return {rows:[]}; }
    return tx.query(sql,values);
  }}))};
  await migrate(db);
  accounts=new Accounts(db,async(email,purpose,token)=>{mail.push({email,purpose,token});},true);
  http=createServer(api(accounts,'http://localhost:3000',{rooms:()=>[],online:()=>false,revoke:()=>{}}));
  await new Promise<void>(resolve=>http.listen(0,'127.0.0.1',resolve));
  base=`http://127.0.0.1:${(http.address() as {port:number}).port}/api/`;
},30000);
afterAll(async()=>{http.close();await pg.close();});

describe('persistent account security',()=>{
  it('hashes credentials, rejects duplicate identities and revokes reset sessions',async()=>{
    const registered=await createAccount('ada@example.com','ada_lovelace','a strong password 123','Ada');
    const user=await accounts.session(registered.session);
    expect(user?.username).toBe('ada_lovelace');
    expect(String(user?.public_id)).toMatch(/^\d{8}$/);
    expect(user?.verified_at).toBeTruthy();
    const saved=(await db.query('SELECT password_hash FROM users WHERE id=$1',[user!.id])).rows[0];
    expect(saved.password_hash).toMatch(/^\$argon2id\$/);
    expect((await db.query('SELECT token_hash FROM sessions')).rows[0].token_hash).toBe(tokenHash(registered.session));
    await expect(accounts.startSignup('different','ada@example.com')).rejects.toThrow('already in use');
    await expect(accounts.login('ada@example.com','wrong')).rejects.toThrow('incorrect');
    await accounts.forgot('ada@example.com');
    const reset=mail.at(-1)!;
    await accounts.consumeToken(reset.token,'reset','another strong password 123');
    expect(await accounts.session(registered.session)).toBeNull();
    await expect(accounts.login('ada@example.com','a strong password 123')).rejects.toThrow('incorrect');
    const session=await accounts.login('ada@example.com','another strong password 123');
    expect((await accounts.session(session))?.id).toBe(user!.id);
    await expect(accounts.consumeToken(reset.token,'reset','another strong password 123')).rejects.toThrow('expired');
  });
  it('invalidates old sessions after a password change and enforces suspension',async()=>{
    const session=await accounts.login('ada@example.com','another strong password 123');
    const user=(await accounts.session(session))!;
    const replacement=await accounts.changePassword(user.id,'another strong password 123','third strong password 123');
    expect(await accounts.session(session)).toBeNull();
    expect((await accounts.session(replacement))?.id).toBe(user.id);
    await db.query('UPDATE users SET suspended=true WHERE id=$1',[user.id]);
    expect(await accounts.session(replacement)).toBeNull();
    await expect(accounts.login('ada@example.com','third strong password 123')).rejects.toThrow('unavailable');
  });
  it('supports verification for a legacy unverified account with limited code attempts',async()=>{
    const id=randomUUID();
    await db.query('INSERT INTO users(id,username,email,password_hash) VALUES($1,$2,$3,$4)',[id,'otp_player','otp@example.com',await passwordHash('a strong password 123')]);
    await db.query('INSERT INTO profiles(user_id,display_name) VALUES($1,$2)',[id,'OTP Player']);
    await db.query('INSERT INTO preferences(user_id) VALUES($1)',[id]);
    const session=await accounts.newSession(id);
    const user=(await accounts.session(session))!;
    await accounts.sendOtp(user.id,user.email);
    const first=mail.at(-1)!.token;
    expect(first).toMatch(/^\d{6}$/);
    for(let attempt=0;attempt<5;attempt++) await expect(accounts.verifyOtp(user.id,first==='000000'?'000001':'000000')).rejects.toThrow('incorrect');
    await expect(accounts.verifyOtp(user.id,first)).rejects.toThrow('expired');
    await accounts.sendOtp(user.id,user.email);
    const response=await fetch(base+'verify-email',{method:'POST',headers:{Cookie:`broplay_session=${session}`,Origin:'http://localhost:3000','X-Broplay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({code:mail.at(-1)!.token})});
    expect(response.status).toBe(200);
    expect((await accounts.session(session))?.verified_at).toBeTruthy();
  });
  it('rolls back transactions and enforces a persistent request limit',async()=>{
    await expect(db.transaction(async sql=>{await sql.query("INSERT INTO games VALUES('test','Test')");throw new Error('rollback');})).rejects.toThrow('rollback');
    expect((await db.query("SELECT * FROM games WHERE id='test'")).rows).toHaveLength(0);
    await accounts.rate('test',2,60);await accounts.rate('test',2,60);
    await expect(accounts.rate('test',2,60)).rejects.toThrow('Too many');
    await migrate(db);
    expect((await db.query('SELECT * FROM migrations')).rows).toHaveLength(7);
  });
  it('requires a verified email before creating an account and checks usernames twice',async()=>{
    const headers={'Content-Type':'application/json',Origin:'http://localhost:3000','X-Broplay-Request':'1'};
    const post=(path:string,data:unknown,cookie='')=>fetch(base+path,{method:'POST',headers:{...headers,Cookie:cookie},body:JSON.stringify(data)});
    const username='new_player';
    expect((await fetch(base+'signup/username?username='+username).then(r=>r.json())).available).toBe(true);
    const start=await post('signup/start',{username,email:'new@example.com'});
    expect(start.status).toBe(201);
    const pending=start.headers.getSetCookie()[0].split(';')[0];
    expect(start.headers.getSetCookie()[0]).toContain('HttpOnly');
    expect((await db.query('SELECT 1 FROM users WHERE username=$1',[username])).rows).toHaveLength(0);
    expect((await post('signup/complete',{name:'New Player',password:'a strong password 123'},pending)).status).toBe(400);
    const code=mail.at(-1)!.token;
    expect(mail.at(-1)!.purpose).toBe('signup');
    expect(code).toMatch(/^\d{6}$/);
    expect((await post('signup/verify',{code:code==='000000'?'000001':'000000'},pending)).status).toBe(400);
    expect((await post('signup/verify',{code},pending)).status).toBe(200);
    const complete=await post('signup/complete',{name:'New Player',password:'a strong password 123'},pending);
    expect(complete.status).toBe(201);
    expect((await complete.json()).welcomeSent).toBe(true);
    expect(mail.at(-1)!.purpose).toBe('welcome');
    const session=complete.headers.getSetCookie().find(value=>value.startsWith('broplay_session='))!.split(';')[0];
    const me=await fetch(base+'me',{headers:{Cookie:session}}).then(r=>r.json());
    expect(me.user.username).toBe(username);
    expect(me.user.verified_at).toBeTruthy();
    expect(String(me.user.public_id)).toMatch(/^\d{8}$/);
    expect(me.user.public_id).not.toBe((await db.query('SELECT public_id FROM users WHERE username=$1',['ada_lovelace'])).rows[0].public_id);
    expect((await fetch(base+'signup/username?username='+username).then(r=>r.json())).available).toBe(false);
    expect((await post('signup/complete',{name:'Another',password:'a strong password 123'},pending)).status).toBe(400);
    expect((await post('signup/start',{username,email:'another@example.com'})).status).toBe(409);
    expect((await post('register',{email:'bypass@example.com',username:'bypass',name:'Bypass',password:'a strong password 123'})).status).toBe(410);
  });
  it('locks a pending sign up after five wrong codes and accepts a new code',async()=>{
    const pending=await accounts.startSignup('locked_player','locked@example.com');
    const first=mail.at(-1)!.token;
    const wrong=first==='000000'?'000001':'000000';
    for(let attempt=0;attempt<5;attempt++) await expect(accounts.verifySignup(pending,wrong)).rejects.toThrow('incorrect');
    await expect(accounts.verifySignup(pending,first)).rejects.toThrow('expired');
    await accounts.resendSignup(pending);
    await accounts.verifySignup(pending,mail.at(-1)!.token);
    expect((await accounts.signupStatus(pending)).stage).toBe(2);
    await accounts.cancelSignup(pending);
    expect((await accounts.signupStatus(pending)).stage).toBe(0);
  });
  it('does not reserve usernames or emails for abandoned sign ups',async()=>{
    const first=await accounts.startSignup('free_name','free@example.com');
    const second=await accounts.startSignup('free_name','another-free@example.com');
    const third=await accounts.startSignup('another_name','free@example.com');
    expect(await accounts.usernameAvailable('free_name')).toBe(true);
    expect((await db.query('SELECT id FROM users WHERE username=$1 OR email=$2',['free_name','free@example.com'])).rows).toHaveLength(0);
    await accounts.cancelSignup(second);
    await accounts.cancelSignup(third);
    const final=await accounts.startSignup('free_name','free@example.com');
    await accounts.verifySignup(final,mail.at(-1)!.token);
    await accounts.finishSignup(final,'Free Player','a strong password 123');
    expect((await accounts.signupStatus(first)).stage).toBe(0);
    expect((await db.query('SELECT 1 FROM signup_challenges WHERE username=$1 OR email=$2',['free_name','free@example.com'])).rows).toHaveLength(0);
  });
  it('rejects a username claimed while the email code was being verified',async()=>{
    const pending=await accounts.startSignup('race_player','race@example.com');
    await accounts.verifySignup(pending,mail.at(-1)!.token);
    await createAccount('winner@example.com','race_player','a strong password 123','Winner');
    await expect(accounts.finishSignup(pending,'Late Player','a strong password 123')).rejects.toThrow('now in use');
    expect((await db.query('SELECT username,email FROM users WHERE username=$1',['race_player'])).rows[0].email).toBe('winner@example.com');
    await accounts.cancelSignup(pending);
  });
  it('rejects CSRF and protects administrative routes using the server role',async()=>{
    const rejected=await fetch(base+'signup/start',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://attacker.example'},body:'{}'});
    expect(rejected.status).toBe(403);
    expect((await fetch(base+'admin')).status).toBe(401);
    const created=await createAccount('ben@example.com','ben_player','a secure phrase 123','Ben');
    const cookie=`broplay_session=${created.session}`;
    expect((await fetch(base+'admin',{headers:{Cookie:cookie}})).status).toBe(403);
    const me=await fetch(base+'me',{headers:{Cookie:cookie}}).then(response=>response.json());
    expect(me.user.role).toBe('player');
    const saved=await fetch(base+'profile',{method:'POST',headers:{Cookie:cookie,Origin:'http://localhost:3000','X-Broplay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({name:'Ben Updated',bio:'A real profile',avatar:'dice'})});
    expect(saved.status).toBe(200);
    expect((await fetch(base+'profile',{headers:{Cookie:cookie}}).then(response=>response.json())).user.display_name).toBe('Ben Updated');
    const logout=await fetch(base+'logout',{method:'POST',headers:{Cookie:cookie,Origin:'http://localhost:3000','X-Broplay-Request':'1','Content-Type':'application/json'},body:'{}'});
    expect(logout.status).toBe(200);
    expect((await fetch(base+'me',{headers:{Cookie:cookie}}).then(response=>response.json())).user).toBeNull();
  });
  it('serves an uploaded player photo to signed-in players',async()=>{
    const owner=await createAccount('photo-owner@example.com','photo_owner','a strong password 123','Photo owner');
    const viewer=await createAccount('photo-viewer@example.com','photo_viewer','a strong password 123','Photo viewer');
    const account=(await accounts.session(owner.session))!;
    const png=await sharp({create:{width:128,height:128,channels:3,background:'#244050'}}).png().toBuffer();
    const upload=await fetch(base+'avatar',{
      method:'POST',
      headers:{Cookie:`broplay_session=${owner.session}`,Origin:'http://localhost:3000','X-Broplay-Request':'1','Content-Type':'application/json'},
      body:JSON.stringify({image:`data:image/png;base64,${png.toString('base64')}`}),
    });
    expect(upload.status).toBe(200);
    const url=base+`players/avatar?user=${account.id}`;
    expect((await fetch(url)).status).toBe(401);
    const photo=await fetch(url,{headers:{Cookie:`broplay_session=${viewer.session}`}});
    expect(photo.status).toBe(200);
    expect(photo.headers.get('Content-Type')).toBe('image/webp');
    expect((await sharp(Buffer.from(await photo.arrayBuffer())).metadata()).width).toBe(128);
  });
  it('recovers committed rooms and keeps match results and statistics idempotent',async()=>{
    const user=(await db.query("SELECT id FROM users WHERE username='ben_player'")).rows[0];
    const game=createGame([{id:user.id,name:'Ben'},{id:'bot-test',name:'Computer',bot:'medium'}]);
    const room={code:'ABCD123456',capacity:2,private:true,host:user.id,members:game.players.map(player=>({id:player.id,name:player.name,bot:Boolean(player.bot),ready:true})),state:game,matchId:randomUUID(),chat:[],actions:[] as string[]};
    const store=new GameStore(db);
    await store.save([], [room]);
    room.state=roll(game,6);await store.save([], [room]);
    const restored=await new GameStore(db).load();
    expect(restored.rooms[0].state).toEqual(room.state);
    room.state=resign(room.state,'bot-test');
    await store.save([], [room]);await store.save([], [room]);
    const results=await db.query('SELECT * FROM match_results WHERE match_id=$1',[room.matchId]);
    expect(results.rows).toHaveLength(2);
    const stats=await db.query('SELECT played,won FROM player_statistics WHERE user_id=$1',[user.id]);
    expect(stats.rows[0]).toEqual({played:1,won:1});
    expect((await db.query('SELECT * FROM game_events WHERE match_id=$1',[room.matchId])).rows).toHaveLength(3);
    await store.save([],[]);
    expect((await new GameStore(db).load()).rooms).toHaveLength(0);
    expect((await db.query('SELECT * FROM matches WHERE id=$1',[room.matchId])).rows).toHaveLength(1);
  });
  it('deletes a closed room and records the cancellation without placements', async () => {
    const game = createGame([{ id: 'leaver', name: 'First' }, { id: 'other', name: 'Second' }]);
    const room = {
      code: '987654', capacity: 2, private: true, host: 'leaver',
      members: game.players.map(({ id, name }) => ({ id, name, ready: true })),
      state: game, matchId: randomUUID(), chat: [], actions: [],
    };
    const store = new GameStore(db);
    await store.save([], [room]);
    room.state = { ...game, phase: 'finished', cancelled: true, version: 1 };
    await store.save([], [], room);
    expect((await store.load()).rooms).toHaveLength(0);
    expect((await db.query('SELECT finished_at FROM matches WHERE id=$1', [room.matchId])).rows[0].finished_at).toBeTruthy();
    expect((await db.query('SELECT * FROM match_results WHERE match_id=$1', [room.matchId])).rows).toHaveLength(0);
    expect((await db.query('SELECT state FROM game_states WHERE match_id=$1', [room.matchId])).rows[0].state.cancelled).toBe(true);
  });
  it('shows match winners and standings only to participants, with cancelled matches left unranked',async()=>{
    const first=await createAccount('history-first@example.com','history_first','a long test password','Ari');
    const second=await createAccount('history-second@example.com','history_second','a long test password','Bea');
    const outsider=await createAccount('history-other@example.com','history_other','a long test password','Cam');
    const a=(await accounts.session(first.session))!, b=(await accounts.session(second.session))!;
    const game=createGame([{id:a.id,name:'Ari'},{id:b.id,name:'Bea'}]);
    const makeRoom=(code:string,state:typeof game)=>({
      code,capacity:2,private:true,host:a.id,members:game.players.map(({id,name})=>({id,name,ready:true})),
      state,matchId:randomUUID(),chat:[],actions:[],
    });
    const completed=makeRoom('149501',resign(game,b.id));
    const cancelled=makeRoom('149502',cancelMatch(game,a.id));
    await new GameStore(db).save([], [completed,cancelled]);
    const history=async(session:string)=>{
      const response=await fetch(base+'history',{headers:{Cookie:`broplay_session=${session}`}});
      expect(response.status).toBe(200);
      return (await response.json()).matches;
    };
    const matches=await history(second.session);
    expect(matches.find((match:any)=>match.id===completed.matchId)).toMatchObject({
      winner:'Ari', place:2, players:2, standings:[{name:'Ari',place:1,you:false},{name:'Bea',place:2,you:true}],
    });
    expect(matches.find((match:any)=>match.id===cancelled.matchId)).toMatchObject({
      winner:null, place:null, cancelled:true, standings:[{name:'Ari',place:null},{name:'Bea',place:null}],
    });
    expect(await history(outsider.session)).toEqual([]);
  });
  it('stores direct messages and streams live updates',async()=>{
    const first=await createAccount('direct-a@example.com','direct_a','a long test password','Ari');
    const second=await createAccount('direct-b@example.com','direct_b','a long test password','Bea');
    const a=(await accounts.session(first.session))!,b=(await accounts.session(second.session))!;
    const streamAbort=new AbortController();
    const stream=await fetch(base+'direct-chats/events',{headers:{Cookie:`broplay_session=${second.session}`},signal:streamAbort.signal});
    expect(stream.status).toBe(200);
    const reader=stream.body!.getReader();
    expect(new TextDecoder().decode((await reader.read()).value)).toContain('connected');
    const sent=await fetch(base+'direct-chats/send',{method:'POST',headers:{Cookie:`broplay_session=${first.session}`,Origin:'http://localhost:3000','X-Broplay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({to:b.id,text:'Want to play tonight?'})});
    expect(sent.status).toBe(201);
    expect(new TextDecoder().decode((await reader.read()).value)).toContain(a.id);
    const list=await fetch(base+'direct-chats',{headers:{Cookie:`broplay_session=${second.session}`}});
    expect((await list.json()).conversations[0].preview).toBe('Want to play tonight?');
    const thread=await fetch(base+`direct-chats/thread?user=${a.id}`,{headers:{Cookie:`broplay_session=${second.session}`}});
    const threadData=await thread.json();
    expect(threadData.messages[0].body).toBe('Want to play tonight?');
    expect(threadData.peer.blocked_by_me).toBe(false);
    streamAbort.abort();
    await db.query('INSERT INTO blocks(owner,target) VALUES($1,$2)',[b.id,a.id]);
    const blockedThread=await fetch(base+`direct-chats/thread?user=${a.id}`,{headers:{Cookie:`broplay_session=${second.session}`}});
    expect((await blockedThread.json()).peer.blocked_by_me).toBe(true);
    const blocked=await fetch(base+'direct-chats/send',{method:'POST',headers:{Cookie:`broplay_session=${first.session}`,Origin:'http://localhost:3000','X-Broplay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({to:b.id,text:'Blocked message'})});
    expect(blocked.status).toBe(403);
  });
  it('keeps targeted match chat out of other players history',async()=>{
    const first=await createAccount('room-a@example.com','room_a','a long test password','Ari');
    const second=await createAccount('room-b@example.com','room_b','a long test password','Bea');
    const third=await createAccount('room-c@example.com','room_c','a long test password','Cal');
    const a=(await accounts.session(first.session))!,b=(await accounts.session(second.session))!,c=(await accounts.session(third.session))!;
    await db.query("INSERT INTO rooms(code,game_id,snapshot) VALUES('654321','ludo','{}')");
    for(const user of [a,b,c]) await db.query('INSERT INTO room_players(room_code,player_id,user_id) VALUES($1,$2,$3)',['654321',user.id,user.id]);
    await db.query('INSERT INTO chat_messages(id,room_code,user_id,player_id,body,recipients,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[randomUUID(),'654321',a.id,a.id,'For Bea only',[b.id],new Date('2026-01-01T12:00:00Z')]);
    await db.query('INSERT INTO chat_messages(id,room_code,user_id,player_id,body,created_at) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),'654321',a.id,a.id,'For everyone',new Date('2026-01-01T12:00:01Z')]);
    const history=async(session:string)=>{const response=await fetch(base+'chats',{headers:{Cookie:`broplay_session=${session}`}});expect(response.status).toBe(200);return response.json();};
    expect((await history(first.session)).messages.map((item:any)=>item.body)).toEqual(['For Bea only','For everyone']);
    expect((await history(second.session)).messages.map((item:any)=>item.body)).toEqual(['For Bea only','For everyone']);
    expect((await history(third.session)).messages.map((item:any)=>item.body)).toEqual(['For everyone']);
  });
  it('persists friend requests, blocking, reports, and audited administrator actions',async()=>{
    const claire=await createAccount('claire@example.com','claire','a long test password','Claire');
    const dan=await createAccount('dan@example.com','dan_player','a long test password','Dan');
    const c=(await accounts.session(claire.session))!,d=(await accounts.session(dan.session))!;
    const post=(path:string,session:string,data:unknown)=>fetch(base+path,{method:'POST',headers:{Cookie:`broplay_session=${session}`,Origin:'http://localhost:3000','X-Broplay-Request':'1','Content-Type':'application/json'},body:JSON.stringify(data)});
    const byId=await fetch(base+`players/search?q=${d.public_id}`,{headers:{Cookie:`broplay_session=${claire.session}`}});
    expect((await byId.json()).players[0].username).toBe(d.username);
    const byName=await fetch(base+'players/search?q=dan_',{headers:{Cookie:`broplay_session=${claire.session}`}});
    expect((await byName.json()).players[0].public_id).toBe(d.public_id);
    expect((await post('friends/request',claire.session,{player:String(d.public_id)})).status).toBe(200);
    expect((await post('friends/respond',dan.session,{id:c.id,accept:true})).status).toBe(200);
    expect((await db.query('SELECT accepted FROM friendships WHERE sender=$1',[c.id])).rows[0].accepted).toBe(true);
    expect((await post('block',claire.session,{id:d.id,blocked:true})).status).toBe(200);
    expect((await db.query('SELECT * FROM friendships WHERE sender=$1',[c.id])).rows).toHaveLength(0);
    expect((await post('friends/request',dan.session,{username:c.username})).status).toBe(400);
    expect((await post('report',claire.session,{target:d.id,reason:'Repeated abusive messages'})).status).toBe(200);
    expect((await post('admin/moderate',claire.session,{id:d.id,action:'suspend',reason:'Report reviewed'})).status).toBe(403);
    await db.query("UPDATE users SET role='admin' WHERE id=$1",[c.id]);
    expect((await post('admin/moderate',claire.session,{id:d.id,action:'suspend',reason:'Report reviewed'})).status).toBe(200);
    expect(await accounts.session(dan.session)).toBeNull();
    expect((await db.query('SELECT action FROM admin_audit WHERE actor=$1',[c.id])).rows[0].action).toBe('suspend');
    expect((await post('delete-account',claire.session,{password:'a long test password',confirmation:'DELETE'})).status).toBe(200);
    expect(await accounts.session(claire.session)).toBeNull();
    expect((await db.query('SELECT * FROM profiles WHERE user_id=$1',[c.id])).rows).toHaveLength(0);
  });
});
