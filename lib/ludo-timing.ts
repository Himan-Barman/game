import type { LudoState } from './ludo';
import { BOT_ACTION_MS, PLAYER_ACTION_MS } from './game-types';
import { AUTO_MOVE_MS, singleLegalMove, tokenFrames } from './ludo-presentation';

export function turnActionDelay(state: LudoState, previous?: LudoState | null): number {
  if (singleLegalMove(state) !== null) return AUTO_MOVE_MS;
  if (!state.players[state.turn].bot) return PLAYER_ACTION_MS;
  const movement = previous ? tokenFrames(previous.tokens, state.tokens).reduce((total, frame) => total + frame.duration, 0) : 0;
  return Math.max(BOT_ACTION_MS, movement + 180);
}
