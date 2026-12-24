'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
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
import { MODE_LABEL, type Guest, type Mode, type Room } from '@/lib/game-types';
import { request } from '@/lib/api-client';

export default function PlayClient() {
  const search = useSearchParams();
  const queryMode = search.get('mode');
  const [mode, setMode] = useState<Mode>(queryMode === 'local' || queryMode === 'online' || queryMode === 'private' ? queryMode : 'computer');
  const [count, setCount] = useState(4);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [name, setName] = useState('You');
  const [ownAvatar, setOwnAvatar] = useState<string>();
  const [roomCode, setRoomCode] = useState(search.get('room')?.toUpperCase() ?? '');
  const [game, setGame] = useState<LudoState | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [guest, setGuest] = useState<Guest | null>(null);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [panel, setPanel] = useState<'chat'|'microphone'|'speaker'|'details'|null>(null);
  const [tick, setTick] = useState(Date.now());
  const [serverOffset, setServerOffset] = useState(0);
  const [localDeadline, setLocalDeadline] = useState<number | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const inviteJoined = useRef(false);
  const rejoinCode = useRef<string | null>(null);
  const resumeMatch = useRef(false);
  const previousGame = useRef<LudoState | null>(null);
  const localClock = useRef<{version:number;deadline:number|null}|null>(null);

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
    let active = true;
    void request<{user: {avatar: string} | null}>('me').then(({user}) => {
      if (active) setOwnAvatar(user?.avatar);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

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
    let closed = false;
    let retries = 0;
    let retryTimer: ReturnType<typeof setTimeout>;

    const connect = () => {
      const socket = new WebSocket(process.env.NEXT_PUBLIC_GAME_SERVER_URL || 'ws://localhost:2567');
      socketRef.current = socket;
      socket.onopen = () => {
        setConnected(true);
        retries = 0;
        let remembered: Guest | null = null;
        try { remembered = JSON.parse(localStorage.getItem('broplay-guest') || 'null') as Guest | null; } catch { /* Create a new guest. */ }
        socket.send(JSON.stringify({ type: 'hello', id: remembered?.id, secret: remembered?.secret, name: name.trim() || 'Guest Player' }));
      };
      socket.onmessage = event => {
        let message: Record<string, any>;
        try { message = JSON.parse(event.data); } catch { return; }
        if(message.type==='voicePeers' && Array.isArray(message.links)) void voiceRef.current.receive({ type: 'voicePeers', links: message.links });
        if(message.type==='voiceSignal') void voiceRef.current.receive({ type: 'voiceSignal', from: message.from, signal: message.signal });
        if (message.type === 'welcome') {
          const identity: Guest = { id: message.id, secret: message.secret, name: message.name };
          setEmailEnabled(message.emailEnabled === true);
          setVerifiedEmail(message.verifiedEmail || '');
          setGuest(identity);
          setName(identity.name);
          setError('');
          if(!message.accountId) localStorage.setItem('broplay-guest', JSON.stringify(identity));
          const invite = search.get('room');
          if (invite && !inviteJoined.current) {
            inviteJoined.current = true;
            socket.send(JSON.stringify({ type: 'join', code: invite.toUpperCase() }));
          } else if (rejoinCode.current) {
            socket.send(JSON.stringify({ type: 'join', code: rejoinCode.current, resume: resumeMatch.current }));
          }
        }
        if (message.type === 'emailSent') { setEmailSent(true); setError(''); }
        if (message.type === 'emailVerified') { setVerifiedEmail(message.email); setError(''); }
        if (message.type === 'room') {
          if (typeof message.serverTime === 'number') setServerOffset(message.serverTime - Date.now());
          setRoom(message as Room);
          rejoinCode.current = message.code;
          resumeMatch.current = Boolean(message.state);
          setError('');
        }
        if (message.type === 'left') {
          rejoinCode.current = null;
          resumeMatch.current = false;
          voiceRef.current.stop();
          if (message.matchEnded) { window.location.replace('/home'); return; }
          setRoom(null);
          setError('');
          setPanel(null);
        }
        if (message.type === 'error') setError(message.message);
      };
      socket.onclose = event => {
        setConnected(false);
        voiceRef.current.stop();
        if(event.code===4001 || event.code===4003) {setError(event.code===4001?'This game is open in another tab.':'Your session has ended. Sign in again to reconnect.');return;}
        if (!closed) retryTimer = setTimeout(connect, Math.min(1000 * 2 ** retries++, 10000));
      };
      socket.onerror = () => setError('The game server is unavailable. Please try again shortly.');
    };
    connect();
    return () => { closed = true; clearTimeout(retryTimer); socketRef.current?.close(); socketRef.current = null; };
  }, [mode]);

  useEffect(() => {
    if (guest && connected && !room?.state && (mode === 'online' || mode === 'private') && name.trim() && name.trim() !== guest.name) {
      send({ type: 'rename', name: name.trim() });
      setGuest({ ...guest, name: name.trim() });
    }
  }, [name, guest, connected, room?.state, mode, send]);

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

  const online = mode === 'online' || mode === 'private';
  const state = online ? room?.state : game;
  const playerId = online ? guest?.id : state?.players[state.turn]?.bot ? undefined : state?.players[state.turn]?.id;
  const canAct = (!online || connected) && state?.phase !== 'finished' && state?.players[state.turn]?.id === playerId;

  const startLocal = () => {
    const players = Array.from({ length: count }, (_, index) => ({
      id: `local-${index}`,
      name: index === 0 ? name.trim() || 'You' : mode === 'computer' ? `Computer ${index}` : `Player ${index + 1}`,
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
  const sendChat = (text: string, recipients?:string[]) => { if (text.trim()) { send({ type: 'chat', text: text.trim().slice(0, 160), ...(recipients?{recipients}:{}) }); setChatInput(''); } };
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

  return <div className="play-shell">
    {!state && <header className="play-header"><div className="play-header__inner container"><Link href="/" className="play-header__back" aria-label="Back to home"><ArrowLeft size={19} /></Link><Brand compact /><div className="play-header__game"><span>Classic Ludo</span><small>{MODE_LABEL[mode]}</small></div><span className={`connection-pill ${connected ? 'is-online' : ''}`}>{online ? connected ? <><Wifi size={15} /> Connected</> : <><WifiOff size={15} /> Reconnecting</> : <><WifiOff size={15} /> Offline ready</>}</span>{online && connected && emailEnabled && <button className="email-trigger" onClick={() => { setEmailOpen(true); setEmailSent(false); setError(''); }}>{verifiedEmail ? 'Verified email' : 'Verify email'}</button>}</div></header>}
    {emailOpen && online && <EmailDialog sent={emailSent} verified={verifiedEmail} error={error}
      onRequest={email => send({ type: 'emailRequest', email })}
      onConfirm={code => send({ type: 'emailConfirm', code })}
      onClose={() => setEmailOpen(false)} />}
    {!state && !room && <GameSetup mode={mode} count={count} difficulty={difficulty} name={name} roomCode={roomCode} connected={connected} guestReady={Boolean(guest)} error={error} onMode={next => { setMode(next); setError(''); }} onCount={setCount} onDifficulty={setDifficulty} onName={setName} onRoomCode={setRoomCode} onStartLocal={startLocal} onOnlineAction={() => send({ type: mode === 'online' ? 'find' : 'create', capacity: count })} onJoin={() => send({ type: 'join', code: roomCode })} />}
    {!state && room && <RoomLobby room={room} guestId={guest?.id} error={error} onReady={ready => send({ type: 'ready', value: ready })} onAddBot={() => send({ type: 'addBot' })} onStart={() => send({ type: 'start' })} onLeave={() => send({ type: 'leave' })} />}
    {state && <ArenaView voice={voice} state={state} room={room} mode={mode} playerId={playerId} ownAvatar={ownAvatar} connected={!online||connected} tick={online?tick+serverOffset:tick} deadline={online ? room?.deadline ?? null : localDeadline} error={error} chatInput={chatInput} panel={panel} onRoll={doRoll} onMove={doMove} onNew={newGame} onLeave={leaveMatch} onChatInput={setChatInput} onChatSend={sendChat} onPanelChange={setPanel} />}
  </div>;
}
