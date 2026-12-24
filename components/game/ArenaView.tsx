'use client';

import { useState } from 'react';
import { Clock3, DoorOpen, MessageCircle, RotateCcw, Trophy, Users } from 'lucide-react';
import { LudoBoard } from '@/components/LudoBoard';
import { Die3D } from '@/components/Die3D';
import { Button, PlayerAvatar } from '@/components/ui';
import { DismissibleDialog } from '@/components/DismissibleDialog';
import { useDiceRollAnimation, type DiceRollVisual } from './useDiceRollAnimation';
import { useTokenAnimation } from './useTokenAnimation';
import { MatchRoomPanel } from './MatchRoomPanel';
import { VoicePanel } from './VoicePanel';
import type { RoomVoice } from './useRoomVoice';
import { COLORS, finishStep, type LudoState, type Player } from '@/lib/ludo';
import { memberPhoto, PLAYER_ACTION_MS, type Mode, type Room } from '@/lib/game-types';
import { boardRotation, seatSlots, singleLegalMove } from '@/lib/ludo-presentation';
import { unlockGameAudio } from '@/lib/game-audio';

type Panel='chat'|'microphone'|'speaker'|'details'|null;

function PlayerSeat({player,state,active,canRoll,isYou,diceRoll,showDice,onRoll,slot,photo}:{player:Player;state:LudoState;active:boolean;canRoll:boolean;isYou:boolean;diceRoll:DiceRollVisual|null;showDice:boolean;onRoll:()=>void;slot:number;photo?:string}) {
  const place=state.rankings.indexOf(player.id);
  const status=place>=0?`Finished #${place+1}`:player.resigned?'Left match':active?isYou?'Your turn':player.bot?'Computer is playing':'Their turn':player.bot?'Computer':'Waiting';
  const lastValue = state.lastRoll?.playerId === player.id ? state.lastRoll.value : 1;
  const value = diceRoll?.result ?? (active && state.dice ? state.dice : lastValue);
  const cube = <Die3D key={diceRoll?.result === null ? 'pending' : 'die'} value={value} rolling={diceRoll?.rolling} flatAtRest/>;
  return <div className={`arena-seat ${active?'is-active':''} ${isYou?'is-you':''}`} data-player-id={player.id} style={{'--seat-color':COLORS[player.seat],gridColumn:slot+1} as React.CSSProperties}>
    <PlayerAvatar name={player.name} color={COLORS[player.seat]} size="sm" photo={photo}/>
    <span className="arena-seat__identity"><strong>{player.name}</strong><small>{status}</small></span>
    {showDice && <div className="arena-seat__dice" data-roll={diceRoll?.result === null ? 'pending' : diceRoll?.rolling ? 'rolling' : 'resting'}>
      {canRoll
        ? <button type="button" className="arena-seat__roll" onClick={onRoll} aria-label="Roll dice">{cube}</button>
        : <div className="arena-seat__die" role="img" aria-label={diceRoll?.rolling ? 'Rolling the dice' : `Dice shows ${value}`}>{cube}</div>}
    </div>}
  </div>;
}

export function ArenaView({voice,state,room,mode,playerId,ownAvatar,connected=true,deadline,tick,error,chatInput,panel,onRoll,onMove,onNew,onLeave,onChatInput,onChatSend,onPanelChange}:{voice:RoomVoice;state:LudoState;room:Room|null;mode:Mode;playerId?:string;ownAvatar?:string;connected?:boolean;deadline:number|null;tick:number;error:string;chatInput:string;panel:Panel;onRoll:()=>void;onMove:(token:number)=>void;onNew:()=>void;onLeave:()=>void;onChatInput:(text:string)=>void;onChatSend:(text:string,recipients?:string[])=>void;onPanelChange:(panel:Panel)=>void}) {
  const [leaveOpen,setLeaveOpen]=useState(false);
  const [resultsDismissed,setResultsDismissed]=useState(false);
  const current=state.players[state.turn];
  const canAct=connected && state.phase!=='finished' && current?.id===playerId;
  const seconds=deadline && !current.bot && state.phase!=='finished'
    ? Math.max(0, Math.min(PLAYER_ACTION_MS / 1000, Math.ceil((deadline - tick) / 1000)))
    : null;
  const clock = seconds === null ? null : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const {visual:diceRoll,roll:animateRoll,busy:diceBusy}=useDiceRollAnimation(state.lastRoll,current.id,onRoll,error);
  const {positions,moving,returning,duration}=useTokenAnimation(state.tokens,diceBusy);
  const busy = diceBusy || moving || !connected;
  const local=mode==='local'||mode==='computer';
  const viewer = state.players.find(player=>player.id===(local?state.players[0].id:playerId)) ?? state.players[0];
  const rotation = boardRotation(state.board, viewer.seat);
  const {upper,lower} = seatSlots(state,viewer.seat);
  const automatic = singleLegalMove(state) !== null;
  const resultsReady=state.phase==='finished' && !moving && !diceBusy;
  const seat=(player:Player|undefined,slot:number)=>player?<PlayerSeat key={player.id} player={player} slot={slot} state={state} active={state.phase!=='finished'&&current.id===player.id} canRoll={!busy&&canAct&&state.phase==='roll'&&current.id===player.id} isYou={player.id===viewer.id} photo={player.id===viewer.id&&ownAvatar?ownAvatar:memberPhoto(room?.members.find(member=>member.id===player.id))} diceRoll={diceRoll?.playerId===player.id?diceRoll:null} showDice={diceRoll?diceRoll.playerId===player.id:state.phase!=='finished'&&current.id===player.id} onRoll={animateRoll}/>:null;
  return <main className="play-arena" onPointerDown={unlockGameAudio} onKeyDown={unlockGameAudio}>
    <header className="arena-toolbar">
      <button className="arena-toolbar__back" onClick={() => { onPanelChange(null); setLeaveOpen(true); }} aria-label="Leave match"><DoorOpen size={19}/></button>
      <div className="arena-toolbar__title"><strong>CLASSIC LUDO</strong><small>{room?`ROOM ${room.code}`:mode==='computer'?'VS COMPUTER':'PASS & PLAY'}</small></div>
      <span className="arena-toolbar__turn" aria-label={clock ? `${current.name}'s turn, ${seconds} seconds remaining` : undefined}>
        {clock && <Clock3 size={14}/>} {state.phase==='finished'?'Match complete':clock??`${current.name}'s turn`}
      </span>
      <div className="arena-toolbar__actions">{room ? <>
        <VoicePanel voice={voice} room={room} playerId={playerId} control="microphone" open={panel==='microphone'} onOpenChange={open=>onPanelChange(open ? 'microphone' : null)}/>
        <VoicePanel voice={voice} room={room} playerId={playerId} control="speaker" open={panel==='speaker'} onOpenChange={open=>onPanelChange(open ? 'speaker' : null)}/>
        <button type="button" onClick={()=>onPanelChange(panel==='chat'?null:'chat')} aria-label="Open match chat" aria-pressed={panel==='chat'}><MessageCircle size={19}/></button>
      </> : <button type="button" onClick={()=>onPanelChange('details')} aria-label="Open match details" aria-pressed={panel==='details'}><Users size={19}/></button>}</div>
    </header>
    <div className="arena-table"><div className="arena-seats arena-seats--top" data-seat-count={upper.length} style={{'--seat-count':upper.length} as React.CSSProperties}>{upper.map(seat)}</div>
      <div className="board-stage"><div className="board-stage__board"><LudoBoard state={state} positions={positions} rotation={rotation} returning={returning} stepDuration={duration} activePlayerId={busy?undefined:playerId} onToken={onMove}/></div></div>
      <div className="arena-seats arena-seats--bottom" data-seat-count={lower.length} style={{'--seat-count':lower.length} as React.CSSProperties}>{lower.map(seat)}</div></div>
    <footer className="arena-footer"><span className="arena-footer__event" aria-live="polite">{returning.length?'Captured — heading back to base.':state.phase==='move'&&canAct&&!busy?`${state.event} ${automatic?'Moving your only playable piece…':'Tap a highlighted piece.'}`:state.event}</span>{error&&<span className="arena-footer__error" role="alert">{error}</span>}{resultsReady&&<button className="arena-footer__again" onClick={()=>{onPanelChange(null);setResultsDismissed(false);}}><Trophy size={15}/> Results</button>}{resultsReady&&local&&<button className="arena-footer__again" onClick={onNew}><RotateCcw size={15}/> Play again</button>}</footer>
    <DismissibleDialog open={leaveOpen} onClose={()=>setLeaveOpen(false)} className="arena-leave-dialog" aria-labelledby="arena-leave-title" aria-describedby="arena-leave-description">
      <h2 id="arena-leave-title">Leave this match?</h2>
      <p id="arena-leave-description">{room ? 'Everyone in this match will return to Home.' : 'You’ll return to Home.'}</p>
      <form method="dialog">
        <Button type="submit" variant="secondary" autoFocus>Keep playing</Button>
        <Button type="button" onClick={()=>{setLeaveOpen(false);onLeave();}}>Leave match</Button>
      </form>
    </DismissibleDialog>
    {resultsReady&&<DismissibleDialog open={!resultsDismissed&&!leaveOpen&&panel===null} onClose={()=>setResultsDismissed(true)} className="arena-leave-dialog arena-results-dialog" aria-labelledby="arena-results-title">
      <Trophy size={26}/><h2 id="arena-results-title">Match results</h2>
      {state.rankings.length>0 ? <ol>{state.rankings.map(id=><li key={id}>{state.players.find(player=>player.id===id)?.name}</li>)}</ol> : <p>No winner was recorded.</p>}
      <form method="dialog"><Button type="submit" variant="secondary" autoFocus>Close results</Button></form>
    </DismissibleDialog>}
    {room?<MatchRoomPanel room={room} playerId={playerId} open={panel==='chat'} input={chatInput} error={error} onClose={()=>onPanelChange(null)} onInput={onChatInput} onSend={onChatSend}/>:<DismissibleDialog open={panel==='details'} onClose={()=>onPanelChange(null)} className="arena-details" aria-labelledby="arena-details-title">
      <h2 id="arena-details-title">Match details</h2>
      {state.players.map(player=><div key={player.id}><span style={{background:COLORS[player.seat]}}/>{player.name}<strong>{state.tokens[player.id].filter(step=>step===finishStep(state)).length} / 4 home</strong></div>)}
      <form method="dialog"><Button type="submit" variant="secondary" autoFocus>Close details</Button></form>
    </DismissibleDialog>}
  </main>;
}
