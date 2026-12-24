'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Clock3, DoorOpen, MessageCircle, RotateCcw, Shield, Sticker, Trophy, Users } from 'lucide-react';
import { LudoBoard } from '@/components/LudoBoard';
import { Die3D } from '@/components/Die3D';
import { Button, ButtonLink, PlayerAvatar } from '@/components/ui';
import { DismissibleDialog } from '@/components/DismissibleDialog';
import { useDiceRollAnimation, type DiceRollVisual } from './useDiceRollAnimation';
import { useTokenAnimation } from './useTokenAnimation';
import { MatchRoomPanel } from './MatchRoomPanel';
import { VoicePanel } from './VoicePanel';
import { SeatSticker, StickerPicker } from './StickerPicker';
import type { RoomVoice } from './useRoomVoice';
import { COLORS, finishStep, globalSquare, isSafe, type LudoState, type Player } from '@/lib/ludo';
import { connectionLabel, memberPhoto, PLAYER_ACTION_MS, REACTIONS, type Mode, type Reaction, type Room, type RoomConnection, type RoomReaction } from '@/lib/game-types';
import { boardRotation, seatSlots, singleLegalMove } from '@/lib/ludo-presentation';
import { unlockGameAudio } from '@/lib/game-audio';
import type { ReceivedSticker, StickerId } from '@/lib/game-stickers';

type Panel='microphone'|'speaker'|'details'|null;

function PlayerSeat({player,state,active,canRoll,isYou,diceRoll,showDice,onRoll,slot,photo,offline,voiceLinked,reaction,stickerButton,incomingSticker}:{player:Player;state:LudoState;active:boolean;canRoll:boolean;isYou:boolean;diceRoll:DiceRollVisual|null;showDice:boolean;onRoll:()=>void;slot:number;photo?:string;offline:boolean;voiceLinked:boolean;reaction:RoomReaction|null;stickerButton?:React.ReactNode;incomingSticker:ReceivedSticker|null}) {
  const place=state.rankings.indexOf(player.id);
  const status=place>=0?`Finished #${place+1}`:player.resigned?'Left match':offline?'Disconnected':active?isYou?'Your turn':player.bot?'Computer is playing':'Their turn':player.bot?'Computer':'Waiting';
  const lastValue = state.lastRoll?.playerId === player.id ? state.lastRoll.value : 1;
  const value = diceRoll?.result ?? (active && state.dice ? state.dice : lastValue);
  const cube = <Die3D key={diceRoll?.result === null ? 'pending' : 'die'} value={value} rolling={diceRoll?.rolling} flatAtRest/>;
  return <div className={`arena-seat ${active?'is-active':''} ${isYou?'is-you':''}`} data-player-id={player.id} style={{'--seat-color':COLORS[player.seat],gridColumn:slot+1} as React.CSSProperties}>
    <PlayerAvatar name={player.name} color={COLORS[player.seat]} size="sm" photo={photo}/>
    <span className="arena-seat__identity"><strong>{player.name}{voiceLinked&&<span className="arena-seat__voice" title="Voice connected" aria-label="Voice connected"/>}</strong><small>{status}</small></span>
    {reaction&&<span key={reaction.sequence} className="arena-seat__reaction" role="status" aria-label={`${player.name} reacted`}>{REACTIONS[reaction.reaction]}</span>}
    {stickerButton}
    {incomingSticker&&<SeatSticker key={incomingSticker.sequence} stickerId={incomingSticker.sticker} sender={player.name}/>}
    {showDice && <div className="arena-seat__dice" data-roll={diceRoll?.result === null ? 'pending' : diceRoll?.rolling ? 'rolling' : 'resting'}>
      {canRoll
        ? <button type="button" className="arena-seat__roll" onClick={onRoll} aria-label="Roll dice" title="Roll dice">{cube}</button>
        : <div className="arena-seat__die" role="img" aria-label={diceRoll?.rolling ? 'Rolling the dice' : `Dice shows ${value}`}>{cube}</div>}
    </div>}
  </div>;
}

export function ArenaView({voice,state,room,mode,playerId,ownAvatar,connection,deadline,tick,error,chatInput,panel,reaction,receivedSticker,stickerFeedback,onSendSticker,onRoll,onMove,onNew,onLeave,onChatInput,onChatSend,onPanelChange,onReact,onRematch}:{voice:RoomVoice;state:LudoState;room:Room|null;mode:Mode;playerId?:string;ownAvatar?:string;connection:RoomConnection;deadline:number|null;tick:number;error:string;chatInput:string;panel:Panel;reaction:RoomReaction|null;receivedSticker:ReceivedSticker|null;stickerFeedback:string;onSendSticker:(to:string,sticker:StickerId)=>void;onRoll:()=>void;onMove:(token:number)=>void;onNew:()=>void;onLeave:()=>void;onChatInput:(text:string)=>void;onChatSend:(text:string,recipients?:string[])=>void;onPanelChange:(panel:Panel)=>void;onReact:(value:Reaction)=>void;onRematch:(ready:boolean)=>void}) {
  const [leaveOpen,setLeaveOpen]=useState(false);
  const [resultsDismissed,setResultsDismissed]=useState(false);
  const [chatOpen,setChatOpen]=useState(false);
  const [stickerTarget,setStickerTarget]=useState<string|null>(null);
  const stickerTrigger=useRef<HTMLButtonElement|null>(null);
  const closeStickers=useCallback((restoreFocus:boolean)=>{
    setStickerTarget(null);
    if(restoreFocus)stickerTrigger.current?.focus({preventScroll:true});
  },[]);
  const connected=connection==='connected';
  const stickerRecipient=connected&&state.phase!=='finished'?room?.members.find(member=>member.id===stickerTarget&&member.connected):undefined;
  const matchSticker=receivedSticker?.matchId===room?.matchId?receivedSticker:null;
  useEffect(()=>{if(stickerTarget&&!stickerRecipient)closeStickers(false);},[stickerTarget,stickerRecipient,closeStickers]);
  const openStickers=(event:MouseEvent<HTMLButtonElement>,id:string)=>{
    if(stickerTarget===id){closeStickers(true);return;}
    stickerTrigger.current=event.currentTarget;
    setStickerTarget(id);
  };
  const current=state.players[state.turn];
  const canAct=connected && state.phase!=='finished' && current?.id===playerId;
  const seconds=deadline && !current.bot && state.phase!=='finished'
    ? Math.max(0, Math.min(PLAYER_ACTION_MS / 1000, Math.ceil((deadline - tick) / 1000)))
    : null;
  const clock = seconds === null ? null : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const {visual:diceRoll,roll:animateRoll,busy:diceBusy}=useDiceRollAnimation(state.lastRoll,current.id,onRoll,error||(!connected?'Connection interrupted':''));
  const {positions,moving,returning,duration}=useTokenAnimation(state.tokens,diceBusy);
  const busy = diceBusy || moving || !connected;
  const local=mode==='local'||mode==='computer';
  const viewer = state.players.find(player=>player.id===(local?state.players[0].id:playerId)) ?? state.players[0];
  const rotation = boardRotation(state.board, viewer.seat);
  const {upper,lower} = seatSlots(state,viewer.seat);
  const automatic = singleLegalMove(state) !== null;
  const resultsReady=state.phase==='finished' && !moving && !diceBusy;
  useEffect(()=>{if(resultsReady)onPanelChange(null);},[resultsReady,onPanelChange]);
  const winner=state.players.find(player=>player.id===state.rankings[0]);
  const turnLabel=state.phase==='finished'?'Match complete':current.id===viewer.id?'Your turn':`Turn: ${current.name}`;
  const moveEvent=state.lastEvent?.kind==='move'?state.lastEvent:null;
  const movePlayer=state.players.find(player=>player.id===moveEvent?.playerId);
  const landed=moveEvent?.to!==undefined&&movePlayer?globalSquare(state,movePlayer.seat,moveEvent.to):null;
  const safeLanding=!moving&&!diceBusy&&landed!==null&&isSafe(state,landed);
  const feedback=returning.length?'Captured token returning to base.':state.phase==='move'&&canAct&&!busy?(automatic?'Moving your only legal token…':'Choose a highlighted token.'):state.event;
  const rematchVotes=room?.rematchVotes??[];
  const humans=room?.members.filter(member=>!member.bot).length??0;
  const voted=Boolean(playerId&&rematchVotes.includes(playerId));
  const canRematch=Boolean(connected&&room&&room.members.length>=2&&room.members.every(member=>member.connected));
  const seat=(player:Player|undefined,slot:number)=> {
    if(!player)return null;
    const member=room?.members.find(member=>member.id===player.id);
    const stickerButton=room?.matchId&&state.phase!=='finished'&&member&&!member.bot&&member.id!==playerId?
      <button type="button" className="arena-seat__sticker" aria-label={`Send sticker to ${player.name}`} title={`Send sticker to ${player.name}`} aria-expanded={stickerTarget===member.id} aria-controls={stickerTarget===member.id?'match-sticker-picker':undefined} disabled={!connected||!member.connected} onClick={event=>openStickers(event,member.id)}><Sticker size={15} aria-hidden="true"/></button>:undefined;
    return <PlayerSeat key={player.id} player={player} slot={slot} state={state} active={state.phase!=='finished'&&current.id===player.id} canRoll={!busy&&canAct&&state.phase==='roll'&&current.id===player.id} isYou={player.id===viewer.id} photo={player.id===viewer.id&&ownAvatar?ownAvatar:memberPhoto(member)} diceRoll={diceRoll?.playerId===player.id?diceRoll:null} showDice={diceRoll?diceRoll.playerId===player.id:state.phase!=='finished'&&current.id===player.id} onRoll={animateRoll} offline={member?.connected===false} voiceLinked={voice.connected.includes(player.id)} reaction={reaction?.playerId===player.id?reaction:null} stickerButton={stickerButton} incomingSticker={matchSticker?.from===player.id?matchSticker:null}/>;
  };
  return <main className="play-arena" onPointerDown={unlockGameAudio} onKeyDown={unlockGameAudio}>
    <header className="arena-toolbar">
      <button className="arena-toolbar__back" onClick={() => { onPanelChange(null); setLeaveOpen(true); }} aria-label="Leave match"><DoorOpen size={19}/></button>
      <div className="arena-toolbar__title"><strong>CLASSIC LUDO</strong><small>{room?`ROOM ${room.code}`:mode==='computer'?'VS COMPUTER':'PASS & PLAY'}</small></div>
      <div className="arena-toolbar__turn" data-current={current.id===viewer.id&&state.phase!=='finished'}>
        <span>{turnLabel}</span>
        {clock&&<time data-urgent={seconds!==null&&seconds<=10} aria-label={`${seconds} seconds remaining`}><Clock3 size={13} aria-hidden="true"/>{clock}</time>}
      </div>
      <div className="arena-toolbar__actions">{room ? <>
        <VoicePanel voice={voice} room={room} playerId={playerId} available={connected} control="microphone" open={panel==='microphone'} onOpenChange={open=>onPanelChange(open ? 'microphone' : null)}/>
        <VoicePanel voice={voice} room={room} playerId={playerId} available={connected} control="speaker" open={panel==='speaker'} onOpenChange={open=>onPanelChange(open ? 'speaker' : null)}/>
        <button type="button" onClick={()=>{setChatOpen(stickerRecipient?true:!chatOpen);closeStickers(false);}} aria-label="Open match chat" aria-controls="match-chat" aria-expanded={chatOpen&&!stickerRecipient}><MessageCircle size={19}/></button>
      </> : <button type="button" onClick={()=>onPanelChange('details')} aria-label="Open match details" aria-pressed={panel==='details'}><Users size={19}/></button>}</div>
    </header>
    <div className="arena-workspace" data-chat-open={chatOpen||Boolean(stickerRecipient)}>
    <div className="arena-table"><div className="arena-seats arena-seats--top" data-seat-count={upper.length} style={{'--seat-count':upper.length} as React.CSSProperties}>{upper.map(seat)}</div>
      <div className="board-stage"><div className="board-stage__board"><LudoBoard state={state} positions={positions} rotation={rotation} returning={returning} stepDuration={duration} activePlayerId={busy?undefined:playerId} onToken={onMove}/></div></div>
      <div className="arena-seats arena-seats--bottom" data-seat-count={lower.length} style={{'--seat-count':lower.length} as React.CSSProperties}>{lower.map(seat)}</div>
      </div>
      {room&&<MatchRoomPanel room={room} playerId={playerId} open={chatOpen&&!stickerRecipient} connected={connected} input={chatInput} error={error} onClose={()=>setChatOpen(false)} onInput={onChatInput} onSend={onChatSend} onReact={onReact}/>}
      {stickerRecipient&&<StickerPicker key={stickerRecipient.id} name={stickerRecipient.name} onClose={closeStickers} onPick={sticker=>{onSendSticker(stickerRecipient.id,sticker);closeStickers(true);}}/>}
    </div>
    <footer className="arena-footer">
      <div className="arena-footer__feedback"><span className="arena-footer__event" data-skipped={state.lastEvent?.skipped==='no-move'} aria-live="polite">{!connected?`${connectionLabel[connection]}. Play controls are paused on this device.`:feedback}</span>{safeLanding&&connected&&<span className="arena-safe"><Shield size={13} aria-hidden="true"/>Safe square</span>}{error&&<span className="arena-footer__error" role="alert">{error}</span>}<span className="arena-sticker-feedback" role="status">{stickerFeedback}</span></div>
      {resultsReady&&<button className="arena-footer__again" onClick={()=>{onPanelChange(null);setResultsDismissed(false);}}><Trophy size={15}/> Results</button>}{resultsReady&&local&&<button className="arena-footer__again" onClick={onNew}><RotateCcw size={15}/> Play again</button>}
    </footer>
    <DismissibleDialog open={leaveOpen} onClose={()=>setLeaveOpen(false)} className="arena-leave-dialog" aria-labelledby="arena-leave-title" aria-describedby="arena-leave-description">
      <h2 id="arena-leave-title">Leave this match?</h2>
      <p id="arena-leave-description">{!connected?'You can return to Home while disconnected. Your seat stays in the room and the turn timer keeps running.':room&&state.phase!=='finished'?'You’ll forfeit your seat. The remaining players can continue or see the final result.':'You’ll return to Home.'}</p>
      <form method="dialog">
        <Button type="submit" variant="secondary" autoFocus>Keep playing</Button>
        {connected?<Button type="button" onClick={()=>{setLeaveOpen(false);onLeave();}}>Leave match</Button>:<ButtonLink href="/home">Return to Home</ButtonLink>}
      </form>
    </DismissibleDialog>
    {resultsReady&&<DismissibleDialog open={!resultsDismissed&&!leaveOpen&&panel===null} onClose={()=>setResultsDismissed(true)} className="arena-leave-dialog arena-results-dialog" aria-labelledby="arena-results-title">
      <h2 id="arena-results-title">Match results</h2>
      {winner&&<div className="arena-results-winner"><Trophy size={25} aria-hidden="true"/><div><small>{winner.id===viewer.id?'You won':'Winner'}</small><strong>{winner.name}</strong></div></div>}
      {state.rankings.length>0 ? <ol>{state.rankings.map(id=><li key={id}>{state.players.find(player=>player.id===id)?.name}</li>)}</ol> : <p>No winner was recorded.</p>}
      {room&&<><p role="status">{canRematch?`${rematchVotes.length} of ${humans} players ready for a rematch.`:'A rematch needs at least two seats and everyone connected.'}</p><Button type="button" variant={voted?'secondary':'primary'} disabled={!canRematch&&!voted||!connected} onClick={()=>onRematch(!voted)}>{voted?'Cancel rematch vote':'Rematch'}</Button></>}
      <form method="dialog"><Button type="submit" variant="secondary" autoFocus>Close results</Button></form>
    </DismissibleDialog>}
    {!room&&<DismissibleDialog open={panel==='details'} onClose={()=>onPanelChange(null)} className="arena-details" aria-labelledby="arena-details-title">
      <h2 id="arena-details-title">Match details</h2>
      {state.players.map(player=><div key={player.id}><span style={{background:COLORS[player.seat]}}/>{player.name}<strong>{state.tokens[player.id].filter(step=>step===finishStep(state)).length} / 4 home</strong></div>)}
      <form method="dialog"><Button type="submit" variant="secondary" autoFocus>Close details</Button></form>
    </DismissibleDialog>}
  </main>;
}
