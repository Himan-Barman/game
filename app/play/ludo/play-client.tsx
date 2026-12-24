'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Wifi, WifiOff } from 'lucide-react';
import { useRoomVoice } from '@/components/game/useRoomVoice';
import { EmailDialog } from '@/components/game/EmailDialog';
import { GameSetup } from '@/components/game/GameSetup';
import { ArenaView } from '@/components/game/ArenaView';
import { RoomLobby } from '@/components/game/RoomLobby';
import { Brand } from '@/components/ui';
import { applyCommand, createGame, type Difficulty, type LudoState } from '@/lib/ludo';
import { automaticCommand } from '@/games/ludo/controller';
import { rollDie } from '@/lib/game-random';
import { clearLocalGame, loadLocalGame, saveLocalGame } from '@/lib/local-game';
import { actionDeadline, turnActionDelay } from '@/lib/ludo-timing';
import { unlockGameAudio } from '@/lib/game-audio';
import { connectionLabel, REACTIONS, type Guest, type Mode, type PlayProfile, type Reaction, type Room, type RoomConnection, type RoomReaction } from '@/lib/game-types';
import { STICKERS, type ReceivedSticker, type StickerId } from '@/lib/game-stickers';

export default function PlayClient({mode, inviteCode, profile}: {mode: Mode; inviteCode: string; profile: PlayProfile | null}) {
  const online = mode === 'online' || mode === 'private';
  const [count, setCount] = useState(4);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [name, setName] = useState('You');
  const [roomCode, setRoomCode] = useState(inviteCode.length === 6 ? inviteCode : '');
  const [game, setGame] = useState<LudoState | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [guest, setGuest] = useState<Guest | null>(null);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [connection, setConnection] = useState<RoomConnection>(online?'connecting':'connected');
  const connected=connection==='connected';
  const [error, setError] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [panel, setPanel] = useState<'microphone'|'speaker'|'details'|null>(null);
  const [reaction,setReaction]=useState<RoomReaction|null>(null);
  const [receivedSticker,setReceivedSticker]=useState<ReceivedSticker|null>(null);
  const [stickerStatus,setStickerStatus]=useState<{matchId:string;to?:string;reason?:string}|null>(null);
  const [tick, setTick] = useState(Date.now());
  const [serverOffset, setServerOffset] = useState(0);
  const [localDeadline, setLocalDeadline] = useState<number | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const inviteJoined = useRef(false);
  const rejoinCode = useRef<string | null>(null);
  const previousGame = useRef<LudoState | null>(null);
  const localClock = useRef<{version:number;deadline:number|null}|null>(null);

  useEffect(() => {
    const viewport=window.visualViewport;
    const shell=shellRef.current;
    if(!viewport||!shell)return;
    const fit=()=>{
      // Follow the keyboard and browser chrome without resizing the board during pinch zoom.
      if(Math.abs(viewport.scale-1)>.01)return;
      shell.style.setProperty('--play-viewport-top',`${viewport.offsetTop}px`);
      shell.style.setProperty('--play-viewport-height',`${viewport.height}px`);
    };
    fit();
    viewport.addEventListener('resize',fit);
    viewport.addEventListener('scroll',fit);
    return ()=>{
      viewport.removeEventListener('resize',fit);
      viewport.removeEventListener('scroll',fit);
    };
  }, []);

  useEffect(() => {
    if (mode !== 'local' && mode !== 'computer') return;
    try {
      const saved = loadLocalGame(mode, sessionStorage);
      if (saved) {
        localClock.current = {version:saved.state.version,deadline:saved.deadline};
        setGame(saved.state);
        setCount(saved.state.players.length);
        setName(saved.state.players[0].name);
      }
    } catch { setError('Your saved game could not be restored. You can start a new match.'); }
  }, [mode]);

  useEffect(() => {
    // Starting/joining a game also unlocks sounds for the opponent's first roll.
    window.addEventListener('pointerdown', unlockGameAudio);
    window.addEventListener('keydown', unlockGameAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockGameAudio);
      window.removeEventListener('keydown', unlockGameAudio);
    };
  }, []);

  const send = useCallback((message: object) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify(message));
  }, []);

  const voice=useRoomVoice(room?.code,guest?.id,send);
  const voiceRef=useRef(voice);voiceRef.current=voice;

  useEffect(() => {
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (mode !== 'online' && mode !== 'private') return;
    let disposed = false;
    let blocked = false;
    let attempted = false;
    let awaitingRoom = false;
    let joiningInvite = false;
    let retries = 0;
    let retryTimer: ReturnType<typeof setTimeout>;
    let heartbeatTimer: ReturnType<typeof setTimeout>;
    let reactionTimer: ReturnType<typeof setTimeout>;
    let stickerTimer: ReturnType<typeof setTimeout>;
    let stickerStatusTimer: ReturnType<typeof setTimeout>;

    const connect = () => {
      if (disposed || blocked || socketRef.current) return;
      if (!navigator.onLine) {setConnection('offline');return;}
      setConnection(attempted?'reconnecting':'connecting');
      attempted=true;
      const socket = new WebSocket(process.env.NEXT_PUBLIC_GAME_SERVER_URL || 'ws://localhost:2567');
      socketRef.current = socket;
      awaitingRoom=false;
      joiningInvite=false;
      const watchHeartbeat = () => {
        clearTimeout(heartbeatTimer);
        heartbeatTimer=setTimeout(()=>{if(socketRef.current===socket)socket.close(4000,'Heartbeat timeout');},32_000);
      };
      const ready=()=>{awaitingRoom=false;retries=0;setConnection('connected');};
      watchHeartbeat();
      socket.onopen = () => {
        if(disposed||socketRef.current!==socket)return;
        let remembered: Guest | null = null;
        try { remembered = JSON.parse(localStorage.getItem('broplay-guest') || 'null') as Guest | null; } catch { /* Create a new guest. */ }
        socket.send(JSON.stringify({ type: 'hello', id: remembered?.id, secret: remembered?.secret, name: 'Guest Player' }));
      };
      socket.onmessage = event => {
        if(disposed||socketRef.current!==socket)return;
        watchHeartbeat();
        let message: Record<string, any>;
        try { message = JSON.parse(event.data); } catch { return; }
        if(message.type==='voicePeers' && Array.isArray(message.links)) void voiceRef.current.receive({ type: 'voicePeers', links: message.links });
        if(message.type==='voiceSignal') void voiceRef.current.receive({ type: 'voiceSignal', from: message.from, signal: message.signal });
        if (message.type === 'welcome') {
          if(profile&&!message.accountId){socket.close(4003,'Session expired');return;}
          const identity: Guest = { id: message.id, secret: message.secret, name: message.name };
          setEmailEnabled(message.emailEnabled === true);
          setVerifiedEmail(message.verifiedEmail || '');
          setGuest(identity);
          setName(identity.name);
          setError('');
          if(!message.accountId) try{localStorage.setItem('broplay-guest',JSON.stringify(identity));}catch{ /* Storage can be restricted. */ }
          if(message.roomCode){awaitingRoom=true;inviteJoined.current=true;return;}
          if(rejoinCode.current){
            setRoom(null);
            setPanel(null);
            rejoinCode.current=null;
            setError('Your previous room has ended. Choose a new match to continue.');
          }
          if (inviteCode && !inviteJoined.current) {
            joiningInvite=true;
            awaitingRoom=true;
            socket.send(JSON.stringify({ type: 'join', code: inviteCode }));
          } else ready();
        }
        if (message.type === 'emailSent') { setEmailSent(true); setError(''); }
        if (message.type === 'emailVerified') { setVerifiedEmail(message.email); setError(''); }
        if (message.type === 'room') {
          if(joiningInvite)inviteJoined.current=true;
          if (typeof message.serverTime === 'number') setServerOffset(message.serverTime - Date.now());
          setRoom(message as Room);
          rejoinCode.current = message.code;
          ready();
          setError('');
        }
        if (message.type === 'left') {
          rejoinCode.current = null;
          ready();
          voiceRef.current.stop();
          if (message.matchEnded) { window.location.replace('/home'); return; }
          setRoom(null);
          setError('');
          setPanel(null);
        }
        if (message.type==='reaction' && Object.hasOwn(REACTIONS,message.reaction)) {
          clearTimeout(reactionTimer);
          setReaction({playerId:message.playerId,reaction:message.reaction as Reaction,sequence:message.sequence});
          reactionTimer=setTimeout(()=>setReaction(null),2100);
        }
        if (message.type==='sticker'&&STICKERS.some(item=>item.id===message.sticker)) {
          clearTimeout(stickerTimer);
          setReceivedSticker({matchId:message.matchId,sequence:message.sequence,from:message.from,sticker:message.sticker});
          stickerTimer=setTimeout(()=>setReceivedSticker(null),2800);
        }
        if (message.type==='stickerSent'||message.type==='stickerError') {
          clearTimeout(stickerStatusTimer);
          setStickerStatus({matchId:message.matchId,to:message.to,reason:message.reason});
          stickerStatusTimer=setTimeout(()=>setStickerStatus(null),2500);
        }
        if (message.type === 'error') {if(joiningInvite)inviteJoined.current=true;if(awaitingRoom)ready();setError(message.message);}
      };
      socket.onclose = event => {
        if(disposed||socketRef.current!==socket)return;
        socketRef.current=null;
        clearTimeout(heartbeatTimer);
        voiceRef.current.stop();
        if(event.code===4001||event.code===4003){blocked=true;setConnection('offline');setError(event.code===4001?'This game is open in another tab.':'Your session has ended. Sign in again to reconnect.');return;}
        setConnection(navigator.onLine?'reconnecting':'offline');
        if(navigator.onLine) retryTimer=setTimeout(connect,Math.min(1000 * 2 ** retries++,10000));
      };
    };
    const goOffline=()=>{
      if(blocked)return;
      setConnection('offline');
      clearTimeout(retryTimer);
      socketRef.current?.close(4000,'Network disconnected');
    };
    const goOnline=()=>{clearTimeout(retryTimer);connect();};
    window.addEventListener('offline',goOffline);
    window.addEventListener('online',goOnline);
    connect();
    return () => {
      disposed=true;
      clearTimeout(retryTimer);clearTimeout(heartbeatTimer);clearTimeout(reactionTimer);
      clearTimeout(stickerTimer);clearTimeout(stickerStatusTimer);
      window.removeEventListener('offline',goOffline);window.removeEventListener('online',goOnline);
      socketRef.current?.close();socketRef.current=null;
    };
  }, [mode, inviteCode, profile]);

  useEffect(() => {
    if (!profile && guest && connected && !room?.state && (mode === 'online' || mode === 'private') && name.trim() && name.trim() !== guest.name) {
      send({ type: 'rename', name: name.trim() });
      setGuest({ ...guest, name: name.trim() });
    }
  }, [profile, name, guest, connected, room?.state, mode, send]);

  useEffect(() => {
    if (mode !== 'local' && mode !== 'computer') return;
    if (!game) {
      setLocalDeadline(null);
      return;
    }
    if (game.phase === 'finished') {
      setLocalDeadline(null);
      try { saveLocalGame(mode,game,null,sessionStorage); } catch { /* Playing still works without browser storage. */ }
      return;
    }
    const actionTime = turnActionDelay(game, previousGame.current);
    previousGame.current = game;
    const deadline = actionDeadline(Date.now(), actionTime, localClock.current?.version===game.version ? localClock.current.deadline : undefined);
    localClock.current = {version:game.version,deadline};
    setLocalDeadline(deadline);
    try { saveLocalGame(mode,game,deadline,sessionStorage); } catch { /* Playing still works without browser storage. */ }
    const timer = setTimeout(() => {
      // Draw once outside React's updater, which may be replayed in strict mode.
      const command = automaticCommand(game);
      setGame(previous => previous === game ? applyCommand(previous,command) : previous);
    }, Math.max(0,deadline-Date.now()));
    return () => clearTimeout(timer);
  }, [game,mode]);

  const state = online ? room?.state : game;
  const stickerRecipient=room?.members.find(member=>member.id===stickerStatus?.to);
  const stickerFeedback=stickerStatus&&stickerStatus.matchId===room?.matchId?(stickerStatus.reason??(stickerRecipient?`Sticker sent to ${stickerRecipient.name}.`:'Sticker sent.')):'';
  const playerId = online ? guest?.id : state?.players[state.turn]?.bot ? undefined : state?.players[state.turn]?.id;
  const canAct = (!online || connected) && state?.phase !== 'finished' && state?.players[state.turn]?.id === playerId;

  const startLocal = () => {
    const players = Array.from({ length: count }, (_, index) => ({
      id: `local-${index}`,
      name: index === 0 ? profile?.name ?? (name.trim() || 'You') : mode === 'computer' ? `Computer ${index}` : `Player ${index + 1}`,
      bot: index > 0 && mode === 'computer' ? difficulty : undefined,
    }));
    localClock.current = null;
    previousGame.current = null;
    setError('');
    setGame(createGame(players));
  };
  const doRoll = () => {
    if (!state || !canAct) return;
    if (online) send({ type: 'roll', actionId: crypto.randomUUID(), version: state.version });
    else {
      const command = {type:'roll' as const,playerId:playerId!,version:state.version,dice:rollDie()};
      setGame(previous => previous === state ? applyCommand(previous,command) : previous);
    }
  };
  const doMove = (token: number) => {
    if (!state || !canAct) return;
    if (online) send({ type: 'move', actionId: crypto.randomUUID(), version: state.version, token });
    else setGame(previous => previous === state ? applyCommand(previous,{type:'move',playerId:playerId!,version:state.version,token}) : previous);
  };
  const sendChat = (text: string, recipients?:string[]) => { if (connected&&text.trim()) { send({ type: 'chat', text: text.trim().slice(0, 160), ...(recipients?{recipients}:{}) }); setChatInput(''); } };
  const sendSticker=(to:string,sticker:StickerId)=>{if(connected&&room?.matchId)send({type:'sendSticker',matchId:room.matchId,to,sticker});};
  const clearLocal = () => {
    if (mode === 'local' || mode === 'computer') try { clearLocalGame(mode,sessionStorage); } catch { /* Storage may be unavailable. */ }
    localClock.current = null;
    previousGame.current = null;
  };
  const newGame = () => { clearLocal(); setGame(null); };
  const leaveMatch = () => {
    if (!online) { clearLocal(); window.location.replace('/home'); return; }
    if (socketRef.current?.readyState !== WebSocket.OPEN) {
      setError('Reconnecting. Try leaving again when you’re connected.');
      return;
    }
    send({ type: 'leave' });
  };

  return <div className="play-shell" ref={shellRef}>
    {!state && <header className="play-header"><div className="play-header__inner container"><Link href={profile ? '/home' : '/'} className="play-header__back" aria-label="Back to home"><ArrowLeft size={19} /></Link><Brand compact /><div className="play-header__game"><span>Classic Ludo</span></div>{online && <span className={`connection-pill ${connected ? 'is-online' : ''}`} role="status">{connected?<Wifi size={15} aria-hidden="true"/>:<WifiOff size={15} aria-hidden="true"/>}{connectionLabel[connection]}</span>}{online && connected && emailEnabled && <button className="email-trigger" onClick={() => { setEmailOpen(true); setEmailSent(false); setError(''); }}>{verifiedEmail ? 'Verified email' : 'Verify email'}</button>}</div></header>}
    {emailOpen && online && <EmailDialog sent={emailSent} verified={verifiedEmail} error={error}
      onRequest={email => send({ type: 'emailRequest', email })}
      onConfirm={code => send({ type: 'emailConfirm', code })}
      onClose={() => setEmailOpen(false)} />}
    {!state && !room && <GameSetup mode={mode} profile={profile} count={count} difficulty={difficulty} name={name} roomCode={roomCode} onlineReady={connected && Boolean(guest)} error={error} onCount={setCount} onDifficulty={setDifficulty} onName={setName} onRoomCode={setRoomCode} onStartLocal={startLocal} onOnlineAction={() => send({ type: mode === 'online' ? 'find' : 'create', capacity: count })} onJoin={() => send({ type: 'join', code: roomCode })} />}
    {!state && room && <RoomLobby room={room} guestId={guest?.id} connected={connected} error={error} onReady={ready => send({ type: 'ready', value: ready })} onAddBot={() => send({ type: 'addBot' })} onStart={() => send({ type: 'start' })} onLeave={() => send({ type: 'leave' })} />}
    {state && <ArenaView key={room?.matchId??mode} voice={voice} state={state} room={room} mode={mode} playerId={playerId} ownAvatar={profile?.avatar} connection={connection} tick={online?tick+serverOffset:tick} deadline={online ? room?.deadline ?? null : localDeadline} error={error} chatInput={chatInput} panel={panel} reaction={reaction} receivedSticker={receivedSticker} stickerFeedback={stickerFeedback} onSendSticker={sendSticker} onRoll={doRoll} onMove={doMove} onNew={newGame} onLeave={leaveMatch} onChatInput={setChatInput} onChatSend={sendChat} onPanelChange={setPanel} onReact={value=>send({type:'reaction',reaction:value})} onRematch={ready=>send({type:'rematch',ready})} />}
  </div>;
}
