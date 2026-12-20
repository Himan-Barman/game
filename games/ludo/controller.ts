import { legalMoves, type LudoCommand, type LudoState } from './engine';
import { chooseBotMove } from './bot';
import { rollDie } from '../../lib/game-random';

/** Timers and computers issue the same validated commands as human players. */
export function automaticCommand(state: LudoState, dice: () => number = rollDie): LudoCommand {
  const player = state.players[state.turn];
  const base = { playerId:player.id, version:state.version };
  if (state.phase === 'roll') return { ...base, type:'roll', dice:dice() };
  if (state.phase !== 'move') throw new Error('This match is finished');
  const choices = legalMoves(state);
  if (!choices.length) throw new Error('No legal moves');
  return { ...base, type:'move', token:player.bot ? chooseBotMove(state, player.bot) : choices[0] };
}
