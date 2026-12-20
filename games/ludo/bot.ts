import { assertLudoState, finishStep, globalSquare, isSafe, legalMoves, move, roll, trackLength, FIRST_HOME_STEP4, type Difficulty, type LudoState } from './engine';
import { randomIndex } from '../../lib/game-random';

/** One-roll exposure estimate. Safe squares, home lanes and retired players cannot capture. */
export function captureRisk(state: LudoState, playerId: string, token: number): number {
  const owner = state.players.find(player => player.id === playerId)!;
  const square = globalSquare(state, owner.seat, state.tokens[playerId][token]);
  if (square === null || isSafe(state, square)) return 0;
  const shared = state.board === 4 ? FIRST_HOME_STEP4 : trackLength(state);
  let survival = 1;
  for (const opponent of state.players) {
    if (opponent.id === playerId || opponent.resigned || state.rankings.includes(opponent.id)) continue;
    const rolls = new Set<number>();
    for (const step of state.tokens[opponent.id]) {
      const enemy = globalSquare(state, opponent.seat, step);
      if (enemy === null) continue;
      const distance = (square - enemy + trackLength(state)) % trackLength(state);
      if (distance >= 1 && distance <= 6 && step + distance < shared) rolls.add(distance);
    }
    survival *= 1 - rolls.size / 6;
  }
  return 1 - survival;
}

function positionValue(state: LudoState, id: string): number {
  const rank = state.rankings.indexOf(id);
  if (rank >= 0) return 1000 - rank * 150;
  const player = state.players.find(player => player.id === id)!;
  const finish = finishStep(state);
  let value = 0;
  state.tokens[id].forEach((step, index) => {
    if (step === -1) return;
    if (step === finish) { value += 55; return; }
    const progress = (step + 1) / (finish + 1);
    value += 3 + progress * 20;
    const square = globalSquare(state, player.seat, step);
    if (square === null) value += 10;
    else if (isSafe(state, square)) value += 2;
    value -= captureRisk(state, id, index) * (7 + progress * 24);
  });
  for (const other of state.players) if (other.id !== id && !other.resigned) {
    value -= state.tokens[other.id].reduce((sum, step) => sum + (step === finish ? 8 : Math.max(0, step + 1) / finish * 3), 0);
  }
  return value;
}

function moveValue(after: LudoState, id: string): number {
  const captures = after.lastEvent?.captures ?? [];
  return positionValue(after, id) + captures.reduce((sum, capture) => sum + 2 + capture.from / 10, 0)
    + (after.lastEvent?.bonus ? 1.5 : 0);
}

/** Bounded one-ply chance search: inspect all six next rolls, never the future RNG. */
export function chooseBotMove(state: LudoState, difficulty: Difficulty, pick: (size: number) => number = randomIndex): number {
  assertLudoState(state);
  const choices = legalMoves(state);
  if (!choices.length) throw new Error('No legal moves');
  if (!['easy','medium','hard'].includes(difficulty)) throw new Error('Invalid computer difficulty');
  if (choices.length === 1) return choices[0];
  if (difficulty === 'easy') {
    const index = pick(choices.length);
    if (!Number.isInteger(index) || index < 0 || index >= choices.length) throw new Error('Invalid bot choice');
    return choices[index];
  }
  const id = state.players[state.turn].id;
  let best = choices[0], bestScore = -Infinity;
  for (const token of choices) {
    const after = move(state, token);
    let score = moveValue(after, id);
    if (difficulty === 'hard' && after.phase !== 'finished' && !after.rankings.includes(id)) {
      let expected = 0;
      const responder = after.players[after.turn].id;
      for (let die = 1; die <= 6; die++) {
        const next = roll(after, die);
        let reply = next, replyScore = -Infinity;
        for (const option of legalMoves(next)) {
          const outcome = move(next, option);
          const rating = moveValue(outcome, responder);
          if (rating > replyScore) { reply = outcome; replyScore = rating; }
        }
        expected += positionValue(reply, id) / 6;
      }
      score = score * .65 + expected * .35;
    }
    if (score > bestScore) { best = token; bestScore = score; }
  }
  return best;
}
