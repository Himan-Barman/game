import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import sharp from 'sharp';
import { Accounts, HttpError, tokenHash } from './accounts';

const email = z.string().trim().toLowerCase().email().max(254);
const password = z.string().min(12).max(128);
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/);
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const id = z.string().uuid();
function readCookie(req:IncomingMessage,name:string) {
  return req.headers.cookie?.split(';').map(part=>part.trim()).find(part=>part.startsWith(`${name}=`))?.slice(name.length+1);
}
export const sessionCookie=(req:IncomingMessage)=>readCookie(req,'broplay_session');
async function body(req: IncomingMessage) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415,'JSON is required.');
  let text = '';
  for await (const chunk of req) {
    text += chunk.toString();
    if (text.length>400_000) throw new HttpError(413,'Request is too large.');
  }
  try { return JSON.parse(text); } catch { throw new HttpError(400,'Invalid JSON.'); }
}

export function api(accounts: Accounts, origin: string, live: { rooms: () => unknown[]; online: (id: string) => boolean; revoke: (id: string) => void; onPresence?: (listener:(id:string,online:boolean)=>void)=>void }) {
  const db = accounts.db;
  const directStreams=new Map<string,Set<ServerResponse>>();
  const closeDirect=(userId:string)=>{for(const stream of directStreams.get(userId) ?? []) stream.end();directStreams.delete(userId);if(!live.online(userId))notifyPresence(userId,false);};
  const notifyDirect=(userId:string,peerId:string)=>{for(const stream of directStreams.get(userId) ?? []) stream.write(`data: ${JSON.stringify({type:'message',peerId})}\n\n`);};
  const notifyFriends=(userId:string)=>{for(const stream of directStreams.get(userId) ?? []) stream.write(`data: ${JSON.stringify({type:'friends'})}\n\n`);};
  const notifyPresence=(userId:string,online:boolean)=>{for(const streams of directStreams.values())for(const stream of streams)stream.write(`data: ${JSON.stringify({type:'presence',userId,online})}\n\n`);};
  live.onPresence?.((userId,online)=>notifyPresence(userId,online||Boolean(directStreams.get(userId)?.size)));
  return async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/',origin);
    const route = url.pathname.replace(/^\/api\//,'');
    const write = req.method === 'POST';
    const json = (data: unknown, status = 200) => { res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}); res.end(JSON.stringify(data)); };
    const setCookie=(name:string,value:string,maxAge:number,path:string)=>{
      const existing=res.getHeader('Set-Cookie');
      const values=existing===undefined?[]:Array.isArray(existing)?existing:[String(existing)];
      res.setHeader('Set-Cookie',[...values,`${name}=${value}; HttpOnly; SameSite=Lax; Path=${path}; Max-Age=${value?maxAge:0}${origin.startsWith('https:')?'; Secure':''}`]);
    };
    const cookie=(value:string)=>setCookie('broplay_session',value,2592000,'/');
    const signupCookie=(value:string)=>setCookie('broplay_signup',value,1800,'/api/signup');
    try {
      if (!['GET','POST'].includes(req.method ?? '')) throw new HttpError(405,'Method not allowed.');
      // Every mutation requires an exact trusted Origin and a non-simple header.
      if (write && (req.headers.origin !== origin || req.headers['x-broplay-request'] !== '1')) throw new HttpError(403,'Request origin is not trusted.');
      const address = process.env.TRUST_PROXY === '1' ? String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',').at(-1)!.trim() : req.socket.remoteAddress ?? 'unknown';
      await accounts.rate(`http:${address}`,180,60);
      const data = write ? await body(req) : {};
      const session = sessionCookie(req);
      if (route === 'config' && !write) return json({accounts:true,email:accounts.mailEnabled});
      if (route==='signup/username' && !write) {
        await accounts.rate(`username:${address}`,30,60);
        return json({available:await accounts.usernameAvailable(username.parse(url.searchParams.get('username')))});
      }
      if (route==='signup/status' && !write) return json(await accounts.signupStatus(readCookie(req,'broplay_signup')));
      if (route.startsWith('signup/') && write) {
        await accounts.rate(`auth:${address}`,20,900);
        const pending=readCookie(req,'broplay_signup');
        if (route==='signup/start') {
          const input=z.object({username,email}).parse(data);
          await accounts.cancelSignup(pending);
          signupCookie(await accounts.startSignup(input.username,input.email));
          return json({ok:true},201);
        }
        if (route==='signup/resend') {await accounts.resendSignup(pending);return json({ok:true});}
        if (route==='signup/verify') {await accounts.verifySignup(pending,z.object({code:z.string().regex(/^\d{6}$/)}).parse(data).code);return json({ok:true});}
        if (route==='signup/complete') {
          const input=z.object({name:z.string().trim().min(1).max(24),password}).parse(data);
          const result=await accounts.finishSignup(pending,input.name,input.password);
          signupCookie('');cookie(result.session);
          return json({ok:true,welcomeSent:result.welcomeSent},201);
        }
        if (route==='signup/cancel') {await accounts.cancelSignup(pending);signupCookie('');return json({ok:true});}
      }
      if (route==='register' && write) throw new HttpError(410,'Use the verified sign up flow.');
      if (['login','forgot-password','reset-password','verify-email'].includes(route) && write) {
        await accounts.rate(`auth:${address}`,15,900);
        if (route === 'login') {
          const input=z.object({email,password:z.string().min(1).max(128)}).parse(data);
          await accounts.rate(`login:${tokenHash(input.email)}`,10,900);
          cookie(await accounts.login(input.email,input.password)); return json({ok:true});
        }
        if (route === 'forgot-password') { await accounts.forgot(z.object({email}).parse(data).email); return json({ok:true}); }
        if (route === 'reset-password') { const input=z.object({token,password}).parse(data); await accounts.consumeToken(input.token,'reset',input.password); cookie(''); return json({ok:true}); }
        const input=z.union([z.object({code:z.string().regex(/^\d{6}$/)}),z.object({token})]).parse(data);
        if ('code' in input) {
          const current=await accounts.session(sessionCookie(req));
          if(!current) throw new HttpError(401,'Sign in to verify your email.');
          await accounts.verifyOtp(current.id,input.code);
        } else await accounts.consumeToken(input.token,'verify');
        return json({ok:true});
      }
      const user = await accounts.session(session);
      if (route === 'me' && !write) return json({user});
      if (!user) throw new HttpError(401,'Sign in to continue.');
      if (route === 'players/avatar' && !write) {
        const playerId=id.parse(url.searchParams.get('user'));
        const row=(await db.query<{avatar:string}>(`SELECT p.avatar FROM profiles p JOIN users u ON u.id=p.user_id
          WHERE u.id=$1 AND NOT u.suspended AND NOT EXISTS (
            SELECT 1 FROM blocks b WHERE (b.owner=$1 AND b.target=$2) OR (b.owner=$2 AND b.target=$1)
          )`,[playerId,user.id])).rows[0];
        const prefix='data:image/webp;base64,';
        if(!row?.avatar.startsWith(prefix)) throw new HttpError(404,'Photo not found.');
        const image=Buffer.from(row.avatar.slice(prefix.length),'base64');
        res.writeHead(200,{'Content-Type':'image/webp','Content-Length':image.length,'Cache-Control':'private, max-age=60','X-Content-Type-Options':'nosniff'});
        res.end(image);
        return;
      }
      if (route === 'logout' && write) { await db.query('DELETE FROM sessions WHERE token_hash=$1',[tokenHash(session!)]); cookie(''); live.revoke(user.id); closeDirect(user.id); return json({ok:true}); }
      if (route === 'verification' && write) { if(user.verified_at) return json({ok:true,alreadyVerified:true});await accounts.sendOtp(user.id,user.email); return json({ok:true}); }
      if (route === 'password' && write) {
        const input=z.object({current:z.string().max(128),password}).parse(data);
        cookie(await accounts.changePassword(user.id,input.current,input.password)); live.revoke(user.id); closeDirect(user.id); return json({ok:true});
      }
      if (route === 'delete-account' && write) {
        const input=z.object({password:z.string().max(128),confirmation:z.literal('DELETE')}).parse(data);
        await db.transaction(async sql=>{
          await sql.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[user.id]);
          await accounts.checkPassword(user.id,input.password,sql);
          await sql.query("UPDATE match_participants SET name='Deleted player' WHERE user_id=$1",[user.id]);
          await sql.query("UPDATE chat_messages SET body='[deleted]',hidden=true WHERE user_id=$1",[user.id]);
          await sql.query('DELETE FROM users WHERE id=$1',[user.id]);
        });
        cookie(''); live.revoke(user.id); closeDirect(user.id); return json({ok:true});
      }
      if (route === 'profile') {
        if(write) {
          const input=z.object({name:z.string().trim().min(1).max(24),bio:z.string().trim().max(160),avatar:z.enum(['orbit','dice','bolt','crown','leaf','star']).optional()}).parse(data);
          await db.query('UPDATE profiles SET display_name=$1,bio=$2,avatar=COALESCE($3,avatar) WHERE user_id=$4',[input.name,input.bio,input.avatar ?? null,user.id]);
          return json({ok:true});
        }
        const {rows}=await db.query('SELECT played,won FROM player_statistics WHERE user_id=$1',[user.id]);
        return json({user,statistics:rows[0] ?? {played:0,won:0}});
      }
      if(route==='avatar' && write) {
        await accounts.rate(`avatar:${user.id}`,10,3600);
        const input=z.object({image:z.string().max(350_000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/)}).parse(data);
        try {
          const image=await sharp(Buffer.from(input.image.split(',')[1],'base64'),{limitInputPixels:16_000_000,animated:false})
            .rotate().resize(128,128,{fit:'cover'}).webp({quality:80}).toBuffer();
          await db.query('UPDATE profiles SET avatar=$1 WHERE user_id=$2',[`data:image/webp;base64,${image.toString('base64')}`,user.id]);
        } catch {throw new HttpError(400,'Choose a valid PNG, JPEG, or WebP image under 250 KB.');}
        return json({ok:true});
      }
      if (route === 'settings') {
        if (write) {
          const input=z.object({sound:z.boolean(),invitations:z.boolean()}).parse(data);
          await db.query('UPDATE preferences SET sound=$1,invitations=$2 WHERE user_id=$3',[input.sound,input.invitations,user.id]);
        }
        return json((await db.query('SELECT sound,invitations FROM preferences WHERE user_id=$1',[user.id])).rows[0]);
      }
      if (route === 'direct-chats/events' && !write) {
        res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Content-Type-Options':'nosniff'});
        res.write(': connected\n\n');
        const streams=directStreams.get(user.id) ?? new Set<ServerResponse>();
        streams.add(res);directStreams.set(user.id,streams);
        notifyPresence(user.id,true);
        const heartbeat=setInterval(()=>res.write(': ping\n\n'),25000);
        res.on('close',()=>{clearInterval(heartbeat);streams.delete(res);if(!streams.size && directStreams.get(user.id)===streams){directStreams.delete(user.id);if(!live.online(user.id))notifyPresence(user.id,false);}});
        return;
      }
      if (route === 'direct-chats' && !write) {
        const conversations=(await db.query(`WITH latest AS (
            SELECT DISTINCT ON (peer_id) peer_id,body,created_at,sender
            FROM (SELECT CASE WHEN sender=$1 THEN recipient ELSE sender END AS peer_id,body,created_at,sender
              FROM direct_messages WHERE sender=$1 OR recipient=$1) messages
            ORDER BY peer_id,created_at DESC
          ) SELECT u.id,u.public_id,u.username,p.display_name,p.avatar,
            l.body AS preview,l.created_at AS last_at,l.sender=$1 AS mine,
            EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=$1 AND b.target=u.id) OR (b.owner=u.id AND b.target=$1)) AS blocked
          FROM latest l JOIN users u ON u.id=l.peer_id JOIN profiles p ON p.user_id=u.id
          ORDER BY l.created_at DESC LIMIT 100`,[user.id])).rows;
        return json({conversations});
      }
      if (route === 'direct-chats/thread' && !write) {
        const peerId=id.parse(url.searchParams.get('user'));
        if(peerId===user.id) throw new HttpError(400,'Choose another player.');
        const peer=(await db.query(`SELECT u.id,u.public_id,u.username,u.suspended,p.display_name,p.avatar,
          EXISTS(SELECT 1 FROM blocks b WHERE b.owner=$1 AND b.target=u.id) AS blocked_by_me,
          EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=$1 AND b.target=u.id) OR (b.owner=u.id AND b.target=$1)) AS blocked
          FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.id=$2`,[user.id,peerId])).rows[0];
        if(!peer) throw new HttpError(404,'Player not found.');
        const messages=(await db.query(`SELECT id,sender,recipient,body,created_at FROM direct_messages
          WHERE (sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1)
          ORDER BY created_at DESC,id DESC LIMIT 100`,[user.id,peerId])).rows.reverse();
        return json({peer,messages});
      }
      if (route === 'direct-chats/send' && write) {
        if(!user.verified_at) throw new HttpError(403,'Verify your email before messaging players.');
        await accounts.rate(`direct-chat:${user.id}`,60,60);
        const input=z.object({to:id,text:z.string().trim().min(1).max(500)}).parse(data);
        if(input.to===user.id) throw new HttpError(400,'Choose another player.');
        const inserted=await db.query(`INSERT INTO direct_messages(id,sender,recipient,body)
          SELECT $1,$2,u.id,$4 FROM users u WHERE u.id=$3 AND NOT u.suspended
            AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=$2 AND b.target=u.id) OR (b.owner=u.id AND b.target=$2))
          RETURNING id,sender,recipient,body,created_at`,[randomUUID(),user.id,input.to,input.text]);
        if(!inserted.rows.length) throw new HttpError(403,'This player cannot receive messages.');
        notifyDirect(input.to,user.id);notifyDirect(user.id,input.to);
        return json({message:inserted.rows[0]},201);
      }
      if (route === 'history' && !write) {
        return json({matches:(await db.query(`SELECT m.id,m.started_at,m.finished_at,g.name AS game,r.place,
          COALESCE(gs.state->>'cancelled'='true',false) AS cancelled,
          results.players,results.winner,results.standings
          FROM match_participants p JOIN matches m ON m.id=p.match_id JOIN games g ON g.id=m.game_id
          LEFT JOIN game_states gs ON gs.match_id=m.id
          LEFT JOIN match_results r ON r.match_id=p.match_id AND r.player_id=p.player_id
          CROSS JOIN LATERAL (
            SELECT count(*)::integer AS players,
              max(mp.name) FILTER (WHERE mr.place=1) AS winner,
              json_agg(json_build_object('name',mp.name,'bot',mp.bot,'place',mr.place,'you',mp.player_id=p.player_id)
                ORDER BY mr.place NULLS LAST,mp.name,mp.player_id) AS standings
            FROM match_participants mp LEFT JOIN match_results mr USING(match_id,player_id)
            WHERE mp.match_id=m.id
          ) results
          WHERE p.user_id=$1 ORDER BY m.started_at DESC,m.id LIMIT 100`,[user.id])).rows});
      }
      if (route === 'chats' && !write) {
        const rooms = (await db.query(`SELECT c.room_code, max(c.created_at) AS last_message_at,
            (array_agg(c.body ORDER BY c.created_at DESC))[1] AS preview,
            count(*)::integer AS message_count
          FROM chat_messages c WHERE NOT c.hidden AND (c.recipients IS NULL OR $1::text=ANY(c.recipients) OR c.player_id=$1::text) AND (
            EXISTS (SELECT 1 FROM room_players rp WHERE rp.room_code=c.room_code AND rp.user_id=$1::uuid)
            OR EXISTS (SELECT 1 FROM matches m JOIN match_participants mp ON mp.match_id=m.id
              WHERE m.room_code=c.room_code AND mp.user_id=$1::uuid))
          GROUP BY c.room_code ORDER BY last_message_at DESC LIMIT 20`,[user.id])).rows;
        const selected = url.searchParams.get('room') ?? rooms[0]?.room_code;
        if (selected && !rooms.some(room=>room.room_code===selected)) throw new HttpError(403,'This conversation is not available.');
        const messages = selected ? (await db.query(`SELECT c.id,c.body,c.created_at,c.user_id=$2::uuid AS mine,
          COALESCE(p.display_name,mp.name,'Player') AS sender
          FROM chat_messages c LEFT JOIN profiles p ON p.user_id=c.user_id
          LEFT JOIN LATERAL (SELECT mp.name FROM matches m JOIN match_participants mp ON mp.match_id=m.id
            WHERE m.room_code=c.room_code AND mp.player_id=c.player_id LIMIT 1) mp ON true
          WHERE c.room_code=$1 AND NOT c.hidden AND (c.recipients IS NULL OR $2::text=ANY(c.recipients) OR c.player_id=$2::text) ORDER BY c.created_at DESC LIMIT 100`,[selected,user.id])).rows.reverse() : [];
        return json({rooms,messages,selected: selected ?? null});
      }
      if (route === 'friends' && !write) {
        const {rows}=await db.query(`SELECT u.id,u.public_id,u.username,p.display_name,p.avatar,f.accepted,(f.recipient=$1) AS incoming
          FROM friendships f JOIN users u ON u.id=CASE WHEN f.sender=$1 THEN f.recipient ELSE f.sender END
          JOIN profiles p ON p.user_id=u.id WHERE f.sender=$1 OR f.recipient=$1`,[user.id]);
        const invites=await db.query(`SELECT i.id,i.sender,i.room_code,p.display_name FROM invitations i JOIN profiles p ON p.user_id=i.sender
          WHERE i.recipient=$1 AND i.expires_at>now()`,[user.id]);
        const blocks=await db.query('SELECT u.id,u.username FROM blocks b JOIN users u ON u.id=b.target WHERE b.owner=$1',[user.id]);
        return json({friends:rows.map(friend=>({...friend,online:friend.accepted && (live.online(friend.id)||Boolean(directStreams.get(friend.id)?.size))})),invitations:invites.rows,blocks:blocks.rows});
      }
      if (route === 'players/search' && !write) {
        await accounts.rate(`player-search:${user.id}`,30,60);
        const term=(url.searchParams.get('q') ?? '').trim().toLowerCase().replace(/^@/,'');
        if(!/^[a-z0-9_]{2,24}$/.test(term)) return json({players:[]});
        const players=(await db.query(`SELECT u.id,u.public_id,u.username,p.display_name,p.avatar,
          f.accepted,f.sender=$1 AS outgoing,f.recipient=$1 AS incoming
          FROM users u JOIN profiles p ON p.user_id=u.id
          LEFT JOIN LATERAL (SELECT accepted,sender,recipient FROM friendships
            WHERE (sender=u.id AND recipient=$1) OR (sender=$1 AND recipient=u.id)
            ORDER BY accepted DESC LIMIT 1) f ON true
          WHERE u.id<>$1 AND NOT u.suspended
            AND (u.public_id::text=$2 OR left(u.username,length($2))=$2)
            AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=$1 AND b.target=u.id) OR (b.owner=u.id AND b.target=$1))
          ORDER BY (u.public_id::text=$2) DESC,u.username LIMIT 10`,[user.id,term])).rows;
        return json({players:players.map(player=>({...player,online:live.online(player.id)||Boolean(directStreams.get(player.id)?.size)}))});
      }
      if (route === 'friends/request' && write) {
        if (!user.verified_at) throw new HttpError(403,'Verify your email before sending friend requests.');
        await accounts.rate(`friend:${user.id}`,20,3600);
        const lookup=z.string().trim().toLowerCase().regex(/^(?:@?[a-z0-9_]{3,24}|\d{8})$/).parse(data.player ?? data.username).replace(/^@/,'');
        const target=(await db.query('SELECT id FROM users WHERE (username=$1 OR public_id::text=$1) AND NOT suspended',[lookup])).rows[0];
        if (!target || target.id===user.id) throw new HttpError(400,'Player is unavailable.');
        await db.transaction(async sql=>{
          const blocked=await sql.query('SELECT 1 FROM blocks WHERE (owner=$1 AND target=$2) OR (owner=$2 AND target=$1)',[user.id,target.id]);
          if(blocked.rows.length) throw new HttpError(400,'Player is unavailable.');
          await sql.query('INSERT INTO friendships(sender,recipient) VALUES($1,$2) ON CONFLICT DO NOTHING',[user.id,target.id]);
        });
        notifyFriends(user.id);notifyFriends(target.id);
        return json({ok:true});
      }
      if (route === 'friends/respond' && write) {
        const input=z.object({id,accept:z.boolean()}).parse(data);
        if(input.accept) await db.query('UPDATE friendships SET accepted=true WHERE sender=$1 AND recipient=$2',[input.id,user.id]);
        else await db.query('DELETE FROM friendships WHERE (sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1)',[input.id,user.id]);
        notifyFriends(user.id);notifyFriends(input.id);
        return json({ok:true});
      }
      if (route === 'block' && write) {
        const input=z.object({id,blocked:z.boolean()}).parse(data);
        if(input.id===user.id) throw new HttpError(400,'Choose another player.');
        await db.transaction(async sql=>{
          if(input.blocked) {
            await sql.query('INSERT INTO blocks(owner,target) VALUES($1,$2) ON CONFLICT DO NOTHING',[user.id,input.id]);
            await sql.query('DELETE FROM friendships WHERE (sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1)',[user.id,input.id]);
            await sql.query('DELETE FROM invitations WHERE (sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1)',[user.id,input.id]);
          } else await sql.query('DELETE FROM blocks WHERE owner=$1 AND target=$2',[user.id,input.id]);
        });
        notifyFriends(user.id);notifyFriends(input.id);
        return json({ok:true});
      }
      if (route === 'invite' && write) {
        const input=z.object({id,code:z.string().regex(/^(?:\d{6}|[A-F0-9]{10})$/)}).parse(data);
        await accounts.rate(`invite:${user.id}`,20,600);
        const result=await db.query(`INSERT INTO invitations(id,sender,recipient,room_code)
          SELECT $1,$2,$3,$4 WHERE EXISTS(SELECT 1 FROM friendships WHERE accepted AND ((sender=$2 AND recipient=$3) OR (sender=$3 AND recipient=$2)))
          AND EXISTS(SELECT 1 FROM room_players WHERE room_code=$4 AND user_id=$2)
          AND EXISTS(SELECT 1 FROM preferences WHERE user_id=$3 AND invitations)
          ON CONFLICT(sender,recipient,room_code) DO UPDATE SET expires_at=now()+interval '15 minutes' RETURNING id`,[randomUUID(),user.id,input.id,input.code]);
        if (!result.rows.length) throw new HttpError(400,'Invitation could not be sent.');
        return json({ok:true});
      }
      if (route === 'report' && write) {
        const input=z.object({target:id.optional(),messageId:id.optional(),reason:z.string().trim().min(5).max(500)}).parse(data);
        await accounts.rate(`report:${user.id}`,5,3600);
        await db.query('INSERT INTO reports(id,reporter,target,message_id,reason) VALUES($1,$2,$3,$4,$5)',[randomUUID(),user.id,input.target ?? null,input.messageId ?? null,input.reason]);
        return json({ok:true});
      }
      if (route.startsWith('admin')) {
        if(user.role!=='admin') throw new HttpError(403,'Administrator access is required.');
        if(route==='admin' && !write) {
          const search=(url.searchParams.get('search') ?? '').slice(0,100);
          const users=await db.query('SELECT id,username,email,verified_at,suspended,created_at FROM users WHERE username ILIKE $1 ORDER BY created_at DESC LIMIT 50',[`%${search}%`]);
          const reports=await db.query('SELECT * FROM reports WHERE NOT resolved ORDER BY created_at DESC LIMIT 50');
          const audit=await db.query('SELECT * FROM admin_audit ORDER BY created_at DESC LIMIT 50');
          const matches=await db.query('SELECT * FROM matches ORDER BY started_at DESC LIMIT 50');
          return json({users:users.rows,reports:reports.rows,audit:audit.rows,matches:matches.rows,rooms:live.rooms(),health:{ok:true,uptime:Math.floor(process.uptime())}});
        }
        if(route==='admin/moderate' && write) {
          const input=z.object({id,action:z.enum(['suspend','restore','resolve','hide']),reason:z.string().trim().min(5).max(500)}).parse(data);
          if(input.id===user.id) throw new HttpError(400,'You cannot moderate your own account.');
          await db.transaction(async sql=>{
            if(['suspend','restore'].includes(input.action)) {
              const changed=await sql.query("UPDATE users SET suspended=$1 WHERE id=$2 AND role<>'admin' RETURNING id",[input.action==='suspend',input.id]);
              if(!changed.rows.length) throw new HttpError(400,'Player cannot be moderated.');
              if(input.action==='suspend') await sql.query('DELETE FROM sessions WHERE user_id=$1',[input.id]);
              await sql.query('INSERT INTO moderation_actions(id,actor,target,action,reason) VALUES($1,$2,$3,$4,$5)',[randomUUID(),user.id,input.id,input.action,input.reason]);
            } else if(input.action==='resolve') await sql.query('UPDATE reports SET resolved=true WHERE id=$1',[input.id]);
            else await sql.query('UPDATE chat_messages SET hidden=true WHERE id=$1',[input.id]);
            await sql.query('INSERT INTO admin_audit(id,actor,action,detail) VALUES($1,$2,$3,$4)',[randomUUID(),user.id,input.action,JSON.stringify({target:input.id,reason:input.reason})]);
          });
          if(input.action==='suspend') live.revoke(input.id);
          return json({ok:true});
        }
      }
      throw new HttpError(404,'Endpoint not found.');
    } catch(error) {
      if(error instanceof z.ZodError) return json({error:'Check the fields and try again.'},400);
      if(error instanceof HttpError) return json({error:error.message},error.status);
      console.error('API request failed', {route,code:(error as {code?:string}).code});
      return json({error:'Something went wrong. Please try again.'},500);
    }
  };
}
