'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Bot, Camera, Clock3, Globe2, Home, LockKeyhole, MessageCircle, Settings2, Users } from 'lucide-react';
import { Brand } from '@/components/ui';
import { request } from '@/lib/api-client';
import { FriendsPanel } from './FriendsPanel';
import { ChatsPanel } from './ChatsPanel';
import '@/app/account.css';

type Section='home'|'profile'|'friends'|'chats'|'history'|'settings'|'admin';
const descriptions:Record<Section,string>={home:'Your next game starts here.',profile:'Your place at the table.',friends:'Good company is a username away.',chats:'The conversations from your game nights.',history:'Every finished online match, kept here.',settings:'Make Bro Play feel like yours.',admin:'Player safety and platform activity.'};
const primaryNav=[['home','Home',Home],['friends','Friends',Users],['chats','Chats',MessageCircle],['history','History',Clock3],['settings','Settings',Settings2]] as const;
const playModes=[['online','Play online','Find a table with real players',Globe2],['private','Private room','Make a table for your people',LockKeyhole],['computer','Vs computer','Play at your own pace',Bot],['local','Pass & play','One screen, everyone in',Users]] as const;
const avatars:Record<string,string>={orbit:'◉',dice:'⚄',bolt:'ϟ',crown:'♛',leaf:'❧',star:'✦'};
function formData(event:React.FormEvent<HTMLFormElement>) {event.preventDefault();return Object.fromEntries(new FormData(event.currentTarget));}
function ProfileImage({user,small=false}:{user:any;small?:boolean}) { return user?.avatar?.startsWith('data:image/webp;')?<img src={user.avatar} alt="" width={small?40:80} height={small?40:80}/>:<span aria-hidden="true">{avatars[user?.avatar]??user?.display_name?.[0]?.toUpperCase()??'P'}</span>; }
async function profilePhoto(file:File) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 10_000_000) throw new Error('Choose a PNG, JPEG, or WebP photo under 10 MB.');
  const bitmap=await createImageBitmap(file);
  try {
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('2d');if(!context) throw new Error('Could not prepare that photo.');
    const edge=Math.min(bitmap.width,bitmap.height);
    for (const [size,quality] of [[512,.82],[384,.72],[256,.62]] as const) {
      canvas.width=size;canvas.height=size;
      context.drawImage(bitmap,(bitmap.width-edge)/2,(bitmap.height-edge)/2,edge,edge,0,0,size,size);
      const image=canvas.toDataURL('image/webp',quality);
      if (image.length<=340_000) return image;
    }
    throw new Error('This photo could not be compressed. Choose a different one.');
  } finally {bitmap.close();}
}

export default function AccountPage({section}:{section:Section}) {
  const [data,setData]=useState<any>(null);
  const [user,setUser]=useState<any>(null);
  const [error,setError]=useState('');
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [setup,setSetup]=useState(false);
  const [profileTab,setProfileTab]=useState<'overview'|'details'|'avatar'|'verify'>('overview');
  const [settingsTab,setSettingsTab]=useState<'preferences'|'password'|'account'>('preferences');
  const [emailAvailable,setEmailAvailable]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [roomId,setRoomId]=useState('');
  const [realtimeEvent,setRealtimeEvent]=useState<any>(null);
  const load=useCallback(async()=>{
    try { const me=await request('me');setUser(me.user);if(me.user) setData(await request(section==='home'?'profile':section==='chats'?'direct-chats':section)); }
    catch(error) {setError((error as Error).message);} finally {setLoaded(true);}
  },[section]);
  useEffect(()=>{void load();void request<{email:boolean}>('config').then(config=>setEmailAvailable(config.email)).catch(()=>{});const isSetup=new URLSearchParams(window.location.search).has('setup');setSetup(isSetup);if(isSetup)setProfileTab('details');},[load]);
  useEffect(()=>{if(!user)return;const stream=new EventSource('/api/direct-chats/events');stream.onopen=()=>setRealtimeEvent({type:'sync',at:Date.now()});stream.onmessage=message=>{try{setRealtimeEvent(JSON.parse(message.data));}catch{}};return()=>stream.close();},[user?.id]);
  const act=async(path:string,payload:unknown,message='Saved.')=>{
    setBusy(true);setError('');setStatus('');
    try { await request(path,payload);setStatus(message);await load();return true; }
    catch(error) {setError((error as Error).message);return false;} finally {setBusy(false);}
  };
  const headerTitle=section==='home'?null:section[0].toUpperCase()+section.slice(1);
  return <div className="account-page"><header className="account-top container"><div className={headerTitle?'account-top__section':'account-top__brand'}>{headerTitle?<><h1 className="account-top__section-name">{headerTitle}</h1>{user&&<small>@{user.username}</small>}</>:<><Brand/>{user&&<span>@{user.username}</span>}</>}</div><Link className="account-top__profile" href="/profile" aria-label="Open profile" aria-current={section==='profile'?'page':undefined}><ProfileImage user={user} small/></Link></header>
    <main className="account-layout container"><nav className="account-nav" aria-label="Account navigation">{primaryNav.map(([item,label,Icon])=><Link href={'/'+item} key={item} aria-current={item===section?'page':undefined}><Icon size={17}/><span>{label}</span></Link>)}<Link href="/profile" aria-current={section==='profile'?'page':undefined}><span className="account-nav__avatar"><ProfileImage user={user} small/></span><span>Profile</span></Link>{user?.role==='admin' && <Link href="/admin" aria-current={section==='admin'?'page':undefined}>Admin</Link>}{user && <button onClick={async()=>{if(await act('logout',{})) window.location.assign('/');}} disabled={busy}>Sign out</button>}</nav>
    <section className={`account-content ${section==='profile'||section==='settings'?'account-content--single':''} ${section==='home'?'account-content--home':''} ${section==='chats'?'account-content--chats':''} ${section==='friends'?'account-content--friends':''}`}>{!headerTitle&&<><span className="account-kicker">BRO PLAY / YOUR ACCOUNT</span><h1>Home</h1><p className="account-description">{descriptions.home}</p></>}
      {error && <p className="ui-error" role="alert">{error}</p>}{status && <p className="account-status" role="status">{status}</p>}
      {!loaded ? <p role="status">Loading your account…</p> : !user ? <div className="account-panel"><h2>Save your seat.</h2><p>Sign in to see your profile, friends, and online match history.</p><Link className="ui-button ui-button--primary" href="/login">Sign in</Link> <Link className="ui-button ui-button--quiet" href="/register">Create account</Link></div> : data && <>
      {section==='home' && <div className="player-home">
        <form className="player-home__join" onSubmit={event=>{event.preventDefault();if(/^\d{6}$/.test(roomId))window.location.assign('/play/ludo?mode=private&room='+roomId);}}><label htmlFor="home-room-id"><strong>Have a room ID?</strong><small>Join your friends before the match begins.</small></label><input id="home-room-id" className="ui-input" value={roomId} onChange={event=>setRoomId(event.target.value.replace(/\D/g,'').slice(0,6))} inputMode="numeric" autoComplete="off" maxLength={6} pattern="[0-9]{6}" placeholder="6-digit ID" aria-label="Six-digit room ID" required/><button className="ui-button ui-button--secondary" disabled={!/^\d{6}$/.test(roomId)}>Join match <ArrowUpRight size={16}/></button></form>
        <div className="player-home__heading"><h2>Choose your table</h2><Link href="/profile">Your profile <ArrowUpRight size={15}/></Link></div>
        <div className="player-home__modes">{playModes.map(([mode,title,note,Icon])=><Link key={mode} href={'/play/ludo?mode='+mode} className="player-home__mode"><span className="player-home__mode-icon"><Icon size={21}/></span><span><strong>{title}</strong><small>{note}</small></span><ArrowUpRight size={18}/></Link>)}</div>
        <div className="player-home__foot"><span>{data.statistics.played} matches played <i/> {data.statistics.won} wins</span><Link href="/history">View history <ArrowUpRight size={14}/></Link></div>
      </div>}
      {section==='profile' && <div className="profile-panels">
        <div className="account-tabs" role="tablist" aria-label="Profile sections">{([['overview','Overview'],['details','Details'],['avatar','Avatar'],...(!user.verified_at?[['verify','Verify']]:[])] as [typeof profileTab,string][]).map(([tab,label])=><button key={tab} type="button" role="tab" aria-label={tab==='verify'?'Verify email':undefined} aria-selected={profileTab===tab} onClick={()=>{setProfileTab(tab);setError('');setStatus('');}}>{label}</button>)}</div>
        {profileTab==='overview' && <div className="account-panel profile-summary"><div className="profile-summary__identity"><button type="button" className="profile-summary__photo" onClick={()=>setProfileTab('avatar')} aria-label="Change profile photo"><span className="account-avatar"><ProfileImage user={user}/></span><span className="profile-summary__camera"><Camera size={15}/></span></button><div className="profile-summary__heading"><span className="account-kicker">YOUR PROFILE</span><h2>{user.display_name}</h2><p>@{user.username}</p></div><button type="button" className="profile-summary__edit" onClick={()=>setProfileTab('details')}>Edit profile</button></div><div className="profile-detail-grid"><div><span>Username</span><strong>@{user.username}</strong></div><div><span>Player ID</span><strong>{user.public_id}</strong></div><div><span>Email</span><strong>{user.email}</strong></div><div><span>Joined</span><strong>{new Date(user.created_at).toLocaleDateString(undefined,{month:'short',year:'numeric'})}</strong></div><div className="profile-detail-grid__bio"><span>Bio</span><strong>{user.bio || 'Add a little about yourself.'}</strong></div></div><div className="account-stats"><div><strong>{data.statistics.played}</strong><span>Matches</span></div><div><strong>{data.statistics.won}</strong><span>Wins</span></div><div><strong>{data.statistics.played?Math.round(data.statistics.won/data.statistics.played*100):0}%</strong><span>Win rate</span></div></div></div>}
        {profileTab==='verify' && !user.verified_at && <div className="account-panel profile-verification"><h2>Verify your email</h2><p>Confirm {user.email} to send friend requests.</p>{emailAvailable?<button disabled={busy} className="ui-button ui-button--secondary" onClick={async()=>{if(await act('verification',{},'A six-digit code was sent to your email.'))window.location.assign('/verify-email');}}>Send verification code</button>:<p>Email delivery is being set up. Verification will be available soon.</p>}</div>}
        {profileTab==='details' && <div className="account-panel profile-editor"><h2>{setup?'Finish your profile':'Edit profile'}</h2><form className="account-form" onSubmit={event=>{void act('profile',formData(event));}}><label>Display name<input className="ui-input" name="name" defaultValue={user.display_name} required maxLength={24}/></label><label>About you<textarea className="ui-input" name="bio" defaultValue={user.bio} maxLength={160}/></label><button className="ui-button ui-button--primary" disabled={busy}>Save details</button></form></div>}
        {profileTab==='avatar' && <div className="account-panel profile-editor profile-photo-editor"><h2>Profile photo</h2><div className="profile-photo-editor__preview"><span className="account-avatar"><ProfileImage user={user}/></span><span>{user.avatar.startsWith('data:image/webp;')?'Your current photo':'Your current icon'}</span></div><label className="avatar-upload"><Camera size={18}/> Choose a photo<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async event=>{
          const file=event.target.files?.[0];if(!file)return;
          try { const image=await profilePhoto(file);await act('avatar',{image},'Photo updated.'); }
          catch(error) {setError((error as Error).message);}
          event.target.value='';
        }}/><small>PNG, JPEG, or WebP · up to 10 MB</small></label><form className="account-form" onSubmit={event=>{void act('profile',{name:user.display_name,bio:user.bio,...formData(event)},'Avatar updated.');}}><fieldset className="avatar-options"><legend>Or pick a game icon</legend>{Object.entries(avatars).map(([name,symbol])=><label key={name}><input type="radio" name="avatar" value={name} defaultChecked={user.avatar===name} aria-label={name}/><span aria-hidden="true">{symbol}</span></label>)}</fieldset><button className="ui-button ui-button--primary" disabled={busy}>Save avatar</button></form></div>}
      </div>}
      {section==='friends' && <FriendsPanel initial={data} event={realtimeEvent}/>}
      {section==='history' && <div className="account-panel"><h2>Recent matches</h2>{data.matches.length?<table className="account-table"><thead><tr><th>Game</th><th>Date</th><th>Players</th><th>Result</th></tr></thead><tbody>{data.matches.map((match:any)=><tr key={match.id}><td>{match.game}</td><td>{new Date(match.started_at).toLocaleDateString()}</td><td>{match.players}</td><td>{match.place?`#${match.place}`:match.finished_at?'Left match':'In progress'}</td></tr>)}</tbody></table>:<p className="account-empty">Your next online match starts this story. Local practice games stay on your device.</p>}</div>}
      {section==='chats' && <ChatsPanel currentUser={user} initial={data} event={realtimeEvent}/> }
      {section==='settings' && <>
        <div className="account-tabs" role="tablist" aria-label="Settings sections">{([['preferences','Preferences'],['password','Password'],['account','Account']] as [typeof settingsTab,string][]).map(([tab,label])=><button key={tab} type="button" role="tab" aria-selected={settingsTab===tab} onClick={()=>{setSettingsTab(tab);setError('');setStatus('');}}>{label}</button>)}</div>
        {settingsTab==='preferences' && <div className="account-panel"><h2>Play your way</h2><form className="account-form" onSubmit={event=>{const form=formData(event);void act('settings',{sound:form.sound==='on',invitations:form.invitations==='on'});localStorage.setItem('broplay-sound',String(form.sound==='on'));}}><label className="account-toggle"><input type="checkbox" name="sound" defaultChecked={data.sound}/>Game sounds</label><label className="account-toggle"><input type="checkbox" name="invitations" defaultChecked={data.invitations}/>Allow invitations from friends</label><button className="ui-button ui-button--secondary" disabled={busy}>Save preferences</button></form></div>}
        {settingsTab==='password' && <div className="account-panel"><h2>Change password</h2><form className="account-form" onSubmit={event=>{const form=formData(event);if(form.password!==form.confirmation){setError('The passwords do not match.');return;}void act('password',form,'Password changed. Other sessions have been signed out.');}}><label>Current password<input className="ui-input" name="current" type="password" autoComplete="current-password" required maxLength={128}/></label><label>New password<input className="ui-input" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label><label>Confirm new password<input className="ui-input" name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label><button className="ui-button ui-button--secondary" disabled={busy}>Update password</button></form></div>}
        {settingsTab==='account' && <div className="account-panel"><h2>Your account</h2><button className="ui-button ui-button--secondary" disabled={busy} onClick={async()=>{if(await act('logout',{}))window.location.assign('/');}}>Sign out</button><details className="account-danger account-delete"><summary>Delete your account</summary><p>This permanently removes your profile, friends, and sessions. Match results remain anonymized. This cannot be undone.</p><form className="account-form" onSubmit={async event=>{const form=formData(event);if(window.confirm('Permanently delete your Bro Play account?') && await act('delete-account',form)) window.location.assign('/');}}><label>Current password<input className="ui-input" name="password" type="password" autoComplete="current-password" required/></label><label>Type DELETE to confirm<input className="ui-input" name="confirmation" pattern="DELETE" required/></label><button className="ui-button" disabled={busy}>Delete account permanently</button></form></details></div>}
      </>}
      {section==='admin' && user.role==='admin' && <>
        <div className="account-panel"><h2>Server activity</h2><p>Database connected · Uptime {Math.floor(data.health.uptime/60)} minutes · {data.rooms.length} active rooms</p>{data.rooms.map((room:any)=><div className="account-row" key={room.code}><strong>{room.code}</strong><small>{room.players} players · {room.phase}</small></div>)}</div>
        <div className="account-panel"><h2>Players</h2><form className="account-form account-inline-form" onSubmit={async event=>{const form=formData(event);try{setData(await request('admin?search='+encodeURIComponent(String(form.search))));}catch(error){setError((error as Error).message);}}}><label>Find a username<input className="ui-input" name="search" maxLength={100}/></label><button className="ui-button ui-button--secondary">Search</button></form>{data.users.map((player:any)=><div className="account-row" key={player.id}><div><strong>@{player.username}</strong><small>{player.email} · {player.suspended?'Suspended':'Active'}</small></div><div className="account-actions"><button disabled={busy} onClick={()=>{const reason=window.prompt('Reason for this action (at least 5 characters)');if(reason) void act('admin/moderate',{id:player.id,action:player.suspended?'restore':'suspend',reason});}}>{player.suspended?'Restore':'Suspend'}</button></div></div>)}</div>
        <div className="account-panel"><h2>Open reports</h2>{data.reports.length?data.reports.map((report:any)=><div className="account-row" key={report.id}><div><strong>{report.reason}</strong><small>{new Date(report.created_at).toLocaleString()}</small></div><div className="account-actions">{report.message_id && <button disabled={busy} onClick={()=>act('admin/moderate',{id:report.message_id,action:'hide',reason:'Message hidden after report review'})}>Hide message</button>}<button disabled={busy} onClick={()=>act('admin/moderate',{id:report.id,action:'resolve',reason:'Report reviewed by administrator'})}>Resolve</button></div></div>):<p>No open reports.</p>}</div>
        <div className="account-panel"><h2>Recent matches</h2>{data.matches.length?data.matches.map((match:any)=><div className="account-row" key={match.id}><strong>{match.room_code}</strong><small>{new Date(match.started_at).toLocaleString()} · {match.finished_at?'Finished':'In progress'}</small></div>):<p>No online matches yet.</p>}</div>
        <div className="account-panel"><h2>Audit log</h2>{data.audit.length?data.audit.map((entry:any)=><div className="account-row" key={entry.id}><div><strong>{entry.action}</strong><small>{entry.detail.reason}</small></div><small>{new Date(entry.created_at).toLocaleString()}</small></div>):<p>No administrative changes yet.</p>}</div>
      </>}
      </>}
    </section></main>{user && <nav className="account-bottom-nav" aria-label="Mobile navigation">{primaryNav.map(([item,label,Icon])=><Link href={'/'+item} key={item} aria-current={item===section?'page':undefined}><Icon size={21} strokeWidth={item===section?2.4:1.8}/><span>{label}</span></Link>)}</nav>}</div>;
}
