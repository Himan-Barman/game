import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { Accounts, tokenHash } from './accounts';
import { migrate, type Database, type Sql } from './database';
import { createServer, type Server } from 'node:http';
import { api } from './api';
import { GameStore } from './game-store';
import { createGame, roll, resign } from '../lib/ludo';
import { randomUUID } from 'node:crypto';

let pg: PGlite;
let db: Database;
let accounts: Accounts;
let http:Server;
let base:string;
const mail: {email:string;purpose:string;token:string}[]=[];
beforeAll(async()=>{
  pg=new PGlite();
  const query: Sql['query']=async (sql,values)=> {
    if(!values && sql.includes('CREATE TABLE users')) { await pg.exec(sql); return {rows:[]}; }
    return pg.query(sql,values);
  };
  db={query,transaction:work=>pg.transaction(tx=>work({query:async(sql,values)=>{
    if(!values && sql.includes('CREATE TABLE users')) { await tx.exec(sql);return {rows:[]}; }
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
  it('hashes credentials, rejects duplicate identities, verifies one-use tokens and revokes reset sessions',async()=>{
    const registered=await accounts.register('ada@example.com','ada_lovelace','a strong password 123','Ada');
    const user=await accounts.session(registered.session);
    expect(user?.username).toBe('ada_lovelace');
    expect(user?.verified_at).toBeNull();
    const saved=(await db.query('SELECT password_hash FROM users WHERE id=$1',[user!.id])).rows[0];
    expect(saved.password_hash).toMatch(/^\$argon2id\$/);
    expect((await db.query('SELECT token_hash FROM sessions')).rows[0].token_hash).toBe(tokenHash(registered.session));
    await expect(accounts.register('ada@example.com','different','a strong password 123','Ada')).rejects.toThrow('unavailable');
    await expect(accounts.login('ada@example.com','wrong')).rejects.toThrow('incorrect');
    await accounts.verifyOtp(user!.id,mail[0].token);
    expect((await accounts.session(registered.session))?.verified_at).toBeTruthy();
    await expect(accounts.verifyOtp(user!.id,mail[0].token)).rejects.toThrow('expired');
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
  it('limits wrong email codes and replaces them on resend',async()=>{
    const created=await accounts.register('otp@example.com','otp_player','a strong password 123','OTP Player');
    const user=(await accounts.session(created.session))!;
    const first=mail.at(-1)!.token;
    expect(first).toMatch(/^\d{6}$/);
    for(let attempt=0;attempt<5;attempt++) await expect(accounts.verifyOtp(user.id,first==='000000'?'000001':'000000')).rejects.toThrow('incorrect');
    await expect(accounts.verifyOtp(user.id,first)).rejects.toThrow('expired');
    await accounts.sendOtp(user.id,user.email);
    const response=await fetch(base+'verify-email',{method:'POST',headers:{Cookie:`broplay_session=${created.session}`,Origin:'http://localhost:3000','X-Broplay-Request':'1','Content-Type':'application/json'},body:JSON.stringify({code:mail.at(-1)!.token})});
    expect(response.status).toBe(200);
    expect((await accounts.session(created.session))?.verified_at).toBeTruthy();
  });
  it('rolls back transactions and enforces a persistent request limit',async()=>{
    await expect(db.transaction(async sql=>{await sql.query("INSERT INTO games VALUES('test','Test')");throw new Error('rollback');})).rejects.toThrow('rollback');
    expect((await db.query("SELECT * FROM games WHERE id='test'")).rows).toHaveLength(0);
    await accounts.rate('test',2,60);await accounts.rate('test',2,60);
    await expect(accounts.rate('test',2,60)).rejects.toThrow('Too many');
    await migrate(db);
    expect((await db.query('SELECT * FROM migrations')).rows).toHaveLength(2);
  });
  it('rejects CSRF and protects administrative routes using the server role',async()=>{
    const rejected=await fetch(base+'register',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://attacker.example'},body:'{}'});
    expect(rejected.status).toBe(403);
    expect((await fetch(base+'admin')).status).toBe(401);
    const registration=await fetch(base+'register',{method:'POST',headers:{'Content-Type':'application/json',Origin:'http://localhost:3000','X-Broplay-Request':'1'},body:JSON.stringify({email:'ben@example.com',username:'ben_player',name:'Ben',password:'a secure phrase 123',role:'admin'})});
    expect(registration.status).toBe(201);
    const cookie=registration.headers.get('set-cookie')!;
    expect(cookie).toContain('HttpOnly');expect(cookie).toContain('SameSite=Lax');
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
  it('persists friend requests, blocking, reports, and audited administrator actions',async()=>{
    const claire=await accounts.register('claire@example.com','claire','a long test password','Claire');
    await accounts.verifyOtp((await accounts.session(claire.session))!.id,mail.at(-1)!.token);
    const dan=await accounts.register('dan@example.com','dan_player','a long test password','Dan');
    await accounts.verifyOtp((await accounts.session(dan.session))!.id,mail.at(-1)!.token);
    const c=(await accounts.session(claire.session))!,d=(await accounts.session(dan.session))!;
    const post=(path:string,session:string,data:unknown)=>fetch(base+path,{method:'POST',headers:{Cookie:`broplay_session=${session}`,Origin:'http://localhost:3000','X-Broplay-Request':'1','Content-Type':'application/json'},body:JSON.stringify(data)});
    expect((await post('friends/request',claire.session,{username:d.username})).status).toBe(200);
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
