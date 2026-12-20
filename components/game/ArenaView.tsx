'use client';

import { ArrowLeft, Clock3, DoorOpen, MessageCircle, RotateCcw, Trophy, Users, Mic } from 'lucide-react';
import { LudoBoard } from '@/components/LudoBoard';
import { Die3D } from '@/components/Die3D';
import { PlayerAvatar } from '@/components/ui';
import { useDiceRollAnimation, type DiceRollVisual } from './useDiceRollAnimation';
import { useTokenAnimation } from './useTokenAnimation';
import { MatchRoomPanel } from './MatchRoomPanel';
import type { RoomVoice } from './useRoomVoice';
import { COLORS, finishStep, type LudoState, type Player } from '@/lib/ludo';
import type { Mode, Room } from '@/lib/game-types';

type Panel='chat'|'voice'|'details'|null;

function PlayerSeat({player,state,active,canRoll,isYou,diceRoll,showDice,onRoll}:{player:Player;state:LudoState;active:boolean;canRoll:boolean;isYou:boolean;diceRoll:DiceRollVisual|null;showDice:boolean;onRoll:()=>void}) {
  const place=state.rankings.indexOf(player.id);
  const status=place>=0?`Finished #${place+1}`:player.resigned?'Left match':active?isYou?'Your turn':player.bot?'Computer is playing':'Their turn':player.bot?'Computer':'Waiting';
  const lastValue = state.lastRoll?.playerId === player.id ? state.lastRoll.value : 1;
  const value = diceRoll?.result ?? (active && state.dice ? state.dice : lastValue);
  const cube = <Die3D key={diceRoll?.result === null ? 'pending' : 'die'} value={value} rolling={diceRoll?.rolling}/>;
  return <div className={`arena-seat ${active?'is-active':''}`} style={{'--seat-color':COLORS[player.seat]} as React.CSSProperties}>
    <PlayerAvatar name={player.name} color={COLORS[player.seat]} size="sm"/>
    <span className="arena-seat__identity"><strong>{player.name}</strong><small>{status}</small></span>
    {showDice && <div className="arena-seat__dice" data-roll={diceRoll?.result === null ? 'pending' : diceRoll?.rolling ? 'rolling' : 'resting'}>
      {canRoll
        ? <button type="button" className="arena-seat__roll" onClick={onRoll} aria-label="Roll dice">{cube}</button>
        : <div className="arena-seat__die" role="img" aria-label={diceRoll?.rolling ? 'Rolling the dice' : `Dice shows ${value}`}>{cube}</div>}
    </div>}
  </div>;
}

export function ArenaView({voice,state,room,mode,playerId,tick,error,chatInput,panel,onRoll,onMove,onNew,onLeave,onChatInput,onChatSend,onPanelChange}:{voice:RoomVoice;state:LudoState;room:Room|null;mode:Mode;playerId?:string;tick:number;error:string;chatInput:string;panel:Panel;onRoll:()=>void;onMove:(token:number)=>void;onNew:()=>void;onLeave:()=>void;onChatInput:(text:string)=>void;onChatSend:(text:string,recipients?:string[])=>void;onPanelChange:(panel:Panel)=>void}) {
  const current=state.players[state.turn];
  const canAct=state.phase!=='finished' && current?.id===playerId;
  const seconds=room?.deadline && state.phase!=='finished'?Math.max(0,Math.ceil((room.deadline-tick)/1000)):null;
  const {visual:diceRoll,roll:animateRoll,busy:diceBusy}=useDiceRollAnimation(state.lastRoll,current.id,onRoll,error);
  const {positions,moving}=useTokenAnimation(state.tokens);
  const busy = diceBusy || moving;
  const split=Math.ceil(state.players.length/2);
  const upper = state.board === 4 ? [0,3].flatMap(seat => state.players.filter(player => player.seat === seat)) : state.players.slice(0,split);
  const lower = state.board === 4 ? [1,2].flatMap(seat => state.players.filter(player => player.seat === seat)) : state.players.slice(split);
  const local=mode==='local'||mode==='computer';
  const exit=()=>{if(window.confirm(state.phase==='finished'?'Leave this match?':'Leave this match? This counts as a resignation.')){onLeave();window.location.assign('/home');}};
  const seat=(player:Player)=><PlayerSeat key={player.id} player={player} state={state} active={state.phase!=='finished'&&current.id===player.id} canRoll={!busy&&canAct&&state.phase==='roll'&&current.id===player.id} isYou={player.id===playerId} diceRoll={diceRoll?.playerId===player.id?diceRoll:null} showDice={diceRoll?diceRoll.playerId===player.id:state.phase!=='finished'&&current.id===player.id} onRoll={animateRoll}/>;
  return <main className="play-arena">
    <header className="arena-toolbar"><button className="arena-toolbar__back" onClick={exit} aria-label="Leave match"><ArrowLeft size={19}/></button><div className="arena-toolbar__title"><strong>CLASSIC LUDO</strong><small>{room?`ROOM ${room.code}`:mode==='computer'?'VS COMPUTER':'PASS & PLAY'}</small></div><span className="arena-toolbar__turn">{seconds!==null&&<Clock3 size={14}/>} {state.phase==='finished'?'Match complete':seconds!==null?`${seconds}s`:`${current.name}'s turn`}</span><div className="arena-toolbar__actions">{room?<><button onClick={()=>onPanelChange('voice')} aria-label="Open voice controls" aria-pressed={panel==='voice'}><Mic size={19}/>{voice.joined&&<i/>}</button><button onClick={()=>onPanelChange('chat')} aria-label="Open match chat" aria-pressed={panel==='chat'}><MessageCircle size={19}/></button></>:<button onClick={()=>onPanelChange('details')} aria-label="Open match details" aria-pressed={panel==='details'}><Users size={19}/></button>}</div></header>
    <div className="arena-table"><div className="arena-seats arena-seats--top" style={{'--seat-count':upper.length} as React.CSSProperties}>{upper.map(seat)}</div>
      <div className="board-stage"><div className="board-stage__board"><LudoBoard state={state} positions={positions} activePlayerId={busy?undefined:playerId} onToken={onMove}/></div>{state.phase==='finished'&&!moving&&<div className="match-results"><div className="match-results__card"><Trophy size={28}/><h2>Good game.</h2>{state.rankings.map((id,index)=><span key={id}>{index+1}. {state.players.find(player=>player.id===id)?.name}</span>)}</div></div>}</div>
      <div className="arena-seats arena-seats--bottom" style={{'--seat-count':lower.length} as React.CSSProperties}>{lower.map(seat)}</div></div>
    <footer className="arena-footer"><span className="arena-footer__event" aria-live="polite">{state.phase==='move'&&canAct&&!busy?`${state.event} Select a highlighted piece.`:state.event}</span>{error&&<span className="arena-footer__error" role="alert">{error}</span>}{state.phase==='finished'&&local&&!moving&&<button className="arena-footer__again" onClick={onNew}><RotateCcw size={15}/> Play again</button>}{room&&<button className="arena-footer__leave" onClick={exit}><DoorOpen size={15}/> Leave</button>}</footer>
    {room?<MatchRoomPanel room={room} voice={voice} playerId={playerId} panel={panel==='details'?null:panel} input={chatInput} error={error} onClose={()=>onPanelChange(null)} onInput={onChatInput} onSend={onChatSend}/>:panel==='details'&&<div className="arena-details"><button onClick={()=>onPanelChange(null)} aria-label="Close details">Close</button><h2>Match details</h2>{state.players.map(player=><div key={player.id}><span style={{background:COLORS[player.seat]}}/>{player.name}<strong>{state.tokens[player.id].filter(step=>step===finishStep(state)).length} / 4 home</strong></div>)}</div>}
  </main>;
}
