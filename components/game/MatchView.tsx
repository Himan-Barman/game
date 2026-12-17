'use client';

import { ArrowRight, Clock3, DoorOpen, MessageCircle, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { LudoBoard } from '@/components/LudoBoard';
import { Die3D } from '@/components/Die3D';
import { DiceFace } from '@/components/DiceFace';
import { useDiceRollAnimation } from '@/components/game/useDiceRollAnimation';
import { Badge, Button, Eyebrow, PlayerAvatar } from '@/components/ui';
import { COLORS, finishStep, legalMoves, type LudoState, type Player } from '@/lib/ludo';
import type { Mode, Room } from '@/lib/game-types';

const quickMessages = ['Good luck!', 'Nice move!', 'Well played!', 'Your turn!'];

function PlayerCard({ player, active, isYou, state }: { player: Player; active: boolean; isYou: boolean; state: LudoState }) {
  const place = state.rankings.indexOf(player.id);
  return <div className={`match-player ${active ? 'is-active' : ''}`}><PlayerAvatar name={player.name} color={COLORS[player.seat]} size="sm" /><div className="match-player__details"><strong>{player.name}{isYou && player.name.toLowerCase() !== 'you' ? ' · You' : ''}</strong><small>{place >= 0 ? `Finished #${place + 1}` : player.resigned ? 'Left the match' : active ? isYou ? 'Your turn' : 'Their turn' : player.bot ? 'Computer' : 'Waiting'}</small></div>{active && <span className="match-player__pulse" aria-label="Current turn" />}</div>;
}

function ChatPanel({ room, event, open, input, error, onClose, onInput, onSend }: { room: Room | null; event: string; open: boolean; input: string; error: string; onClose: () => void; onInput: (text: string) => void; onSend: (text: string) => void }) {
  return <><button className={`chat-scrim ${open ? 'is-open' : ''}`} onClick={onClose} aria-label="Close match room" /><aside className={`match-side ${open ? 'is-open' : ''}`} aria-label="Match room"><div className="match-side__heading"><div><Eyebrow>THE SIDELINES</Eyebrow><h2>Match room</h2></div><button className="match-side__close" type="button" onClick={onClose} aria-label="Close chat"><X size={21} /></button></div><div className="match-event"><Sparkles size={18} /><span>{event}</span></div><div className="match-side__tab"><span>Chat</span>{room && <span>{room.members.length} players</span>}</div><div className="chat-list" aria-live="polite">{room ? room.chat.length ? room.chat.map(message => <div key={message.id} className="chat-message"><PlayerAvatar name={message.name} color="#b9a0f8" size="sm" /><div><span><strong>{message.name}</strong><time>{new Date(message.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></span><p>{message.text}</p></div></div>) : <div className="chat-empty"><MessageCircle size={24} /><strong>No messages yet</strong><p>Say hello to start the conversation.</p></div> : <div className="chat-empty"><MessageCircle size={24} /><strong>A game around one screen</strong><p>Chat is available in online rooms.</p></div>}</div>{room && <><div className="quick-chat">{quickMessages.map(message => <button type="button" key={message} onClick={() => onSend(message)}>{message}</button>)}</div><form className="chat-entry" onSubmit={event => { event.preventDefault(); onSend(input); }}><input value={input} onChange={event => onInput(event.target.value)} maxLength={160} aria-label="Chat message" placeholder="Say something…" /><button type="submit" aria-label="Send message"><Send size={18} /></button></form></>}{error && <p className="ui-error" role="alert">{error}</p>}</aside></>;
}

function Scorecard({ state, open, onClose }: { state: LudoState; open: boolean; onClose: () => void }) {
  const home = finishStep(state);
  return <>
    <button className={`chat-scrim ${open ? 'is-open' : ''}`} onClick={onClose} aria-label="Close scorecard" />
    <aside className={`match-side scorecard ${open ? 'is-open' : ''}`} aria-label="Scorecard">
      <div className="match-side__heading"><h2>Scorecard</h2><button className="match-side__close" onClick={onClose} aria-label="Close scorecard"><X size={21} /></button></div>
      <table><thead><tr><th scope="col">Player</th><th scope="col">In play</th><th scope="col">Home</th></tr></thead>
        <tbody>{state.players.map(player => {
          const tokens = state.tokens[player.id];
          return <tr key={player.id}>
            <th scope="row"><i style={{ background: COLORS[player.seat] }} />{player.name}</th>
            <td>{tokens.filter(step => step >= 0 && step < home).length}</td>
            <td>{tokens.filter(step => step === home).length} / 4</td>
          </tr>;
        })}</tbody>
      </table>
      <p className="scorecard__event" aria-live="polite">{state.event}</p>
    </aside>
  </>;
}

export function MatchView({ state, room, mode, playerId, tick, error, chatInput, chatOpen, onRoll, onMove, onNew, onLeave, onChatInput, onChatSend, onChatOpen }: {
  state: LudoState;
  room: Room | null;
  mode: Mode;
  playerId?: string;
  tick: number;
  error: string;
  chatInput: string;
  chatOpen: boolean;
  onRoll: () => void;
  onMove: (token: number) => void;
  onNew: () => void;
  onLeave: () => void;
  onChatInput: (text: string) => void;
  onChatSend: (text: string) => void;
  onChatOpen: (open: boolean) => void;
}) {
  const current = state.players[state.turn];
  const canAct = state.phase !== 'finished' && current?.id === playerId;
  const moves = canAct ? legalMoves(state) : [];
  const seconds = room?.deadline && state.phase !== 'finished' ? Math.max(0, Math.ceil((room.deadline - tick) / 1000)) : null;
  const local = mode === 'local' || mode === 'computer';
  const { visual: diceRoll, roll: animateRoll, busy: diceBusy } = useDiceRollAnimation(state.lastRoll, onRoll, error);
  const leave = () => {
    if (window.confirm(state.phase === 'finished' ? 'Leave this match?' : 'Leave this match? This counts as a resignation.')) onLeave();
  };
  return <main className="game-layout"><section className="game-main"><div className="game-status"><div><Eyebrow dot>{state.phase === 'finished' ? 'MATCH COMPLETE' : 'CLASSIC LUDO'}</Eyebrow><h1>{state.phase === 'finished' ? 'Well played, everyone.' : current.name.toLowerCase() === 'you' ? 'Your turn' : `${current.name}’s turn`}</h1></div><div className="game-status__meta"><Badge tone="violet">{state.players.length} PLAYERS</Badge>{seconds !== null && <span className="turn-clock"><Clock3 size={17} /> {seconds}s left</span>}<button className="mobile-chat-button" type="button" onClick={() => onChatOpen(true)} aria-label={room ? 'Open match chat' : 'Open match details'}><MessageCircle size={19} /><span>{room ? 'Chat' : 'Details'}</span></button></div></div>
    <div className="match-players">{state.players.map(player => <PlayerCard key={player.id} player={player} active={state.phase !== 'finished' && current.id === player.id} isYou={mode !== 'local' && player.id === playerId} state={state} />)}</div>
    <div className="board-stage"><div className="board-stage__label"><span>THE BOARD</span><span>{state.board === 4 ? 'CLASSIC FOUR-SEAT' : 'SIX-SEAT ARENA'}</span></div><div className="board-stage__board"><LudoBoard state={state} activePlayerId={diceBusy ? undefined : playerId} onToken={onMove} /></div>{diceRoll && <div className={`dice-roll-overlay dice-roll-overlay--${diceRoll.stage}`} role="status" aria-live="polite"><div className="dice-roll-overlay__surface"><Die3D value={diceRoll.result ?? 1} rolling={diceRoll.stage === 'rolling'} /></div><span>{diceRoll.stage === 'rolling' ? 'Rolling the dice…' : `Rolled ${diceRoll.result}!`}</span></div>}{state.phase === 'finished' && <div className="match-results"><div className="match-results__card"><Eyebrow>FINAL PLACES</Eyebrow><h2>Good game.</h2><div>{state.rankings.map((id, index) => { const player = state.players.find(item => item.id === id)!; return <span key={id}><b>{String(index + 1).padStart(2, '0')}</b>{player.name}</span>; })}</div></div></div>}</div>
    <div className="game-control-bar"><DiceFace value={diceRoll?.result ?? state.lastRoll?.value ?? state.dice} className={diceRoll?.stage === 'rolling' ? 'game-control-bar__dice--rolling' : ''} ariaHidden={Boolean(diceRoll)} /><div className="game-control-bar__message"><strong>{diceRoll?.stage === 'rolling' ? 'Rolling the dice…' : diceRoll?.stage === 'landed' ? `Rolled ${diceRoll.result}!` : state.phase === 'finished' ? 'That was a good game.' : state.phase === 'move' && canAct ? 'Choose a token to move' : canAct ? 'Your move, bro.' : 'Waiting for the next move'}</strong><span aria-live="polite">{diceRoll?.stage === 'rolling' ? 'Watch it land.' : state.event}</span></div>{state.phase === 'roll' && canAct && <Button onClick={animateRoll} disabled={diceBusy}>{diceBusy ? 'Rolling…' : 'Roll dice'} <ArrowRight size={18} /></Button>}{state.phase === 'move' && canAct && !diceBusy && <div className="token-actions" aria-label="Legal token moves">{moves.map(token => <button key={token} type="button" onClick={() => onMove(token)}>Token {token + 1}</button>)}</div>}{state.phase === 'finished' && local && <Button onClick={onNew}><RotateCcw size={17} /> New game</Button>}{room && <button className="game-control-bar__leave" onClick={leave}><DoorOpen size={15} /> Leave match</button>}</div>
  </section>{room ? <ChatPanel room={room} event={diceRoll?.stage === 'rolling' ? 'The dice are rolling…' : state.event} open={chatOpen} input={chatInput} error={error} onClose={() => onChatOpen(false)} onInput={onChatInput} onSend={onChatSend} /> : <Scorecard state={state} open={chatOpen} onClose={() => onChatOpen(false)} />}</main>;
}
