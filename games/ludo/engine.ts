export type Seat = 0 | 1 | 2 | 3 | 4 | 5;
export type Phase = 'roll' | 'move' | 'finished';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Player = { id: string; name: string; seat: Seat; bot?: Difficulty; resigned?: boolean };
export type LudoState = {
  board: 4 | 6;
  players: Player[];
  tokens: Record<string, number[]>;
  turn: number;
  phase: Phase;
  dice: number | null;
  lastRoll?: { value: number; sequence: number; playerId?: string } | null;
  classicPath?: 'clockwise';
  cancelled?: true;
  sixes: number;
  rankings: string[];
  version: number;
  event: string;
};

export const COLORS = ['#0ba76d', '#ed4a55', '#278fd5', '#f5c83c', '#a779e4', '#f49b65'];
export const SEAT_NAMES = ['Green', 'Red', 'Blue', 'Yellow', 'Violet', 'Amber'];
type Cell = [number, number];
export const CLOCKWISE_SEATS4 = [0, 3, 2, 1] as const;
const quarter: Cell[] = [
  [1,6], [2,6], [3,6], [4,6], [5,6],
  [6,5], [6,4], [6,3], [6,2], [6,1], [6,0], [7,0], [8,0],
];
function rotateCell([x, y]: Cell, turns: number): Cell {
  for (let turn = 0; turn < turns; turn++) [x, y] = [14 - y, x];
  return [x, y];
}
export const PATH4 = CLOCKWISE_SEATS4.flatMap((_, turns) => quarter.map(cell => rotateCell(cell, turns)));
export const START4 = [0, 39, 26, 13];
export const STARS4 = START4.map(start => start + 8);
export const SAFE4 = [...START4, ...STARS4];
export const FIRST_HOME_STEP4 = 51;

export function homeCell4(seat: Seat, step: number): Cell {
  return rotateCell([step - FIRST_HOME_STEP4 + 1, 7], START4[seat] / quarter.length);
}

const occupiedSeats: Record<number, Seat[]> = {
  2: [0, 2], 3: [0, 3, 2], 4: [...CLOCKWISE_SEATS4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5]
};

export function seatsFor(count: number): Seat[] {
  if (!occupiedSeats[count]) throw new Error('Player count must be 2–6');
  return occupiedSeats[count];
}

export function createGame(players: Omit<Player, 'seat'>[]): LudoState {
  const seats = seatsFor(players.length);
  const assigned = players.map((player, i) => ({ ...player, seat: seats[i] }));
  if (new Set(assigned.map(p => p.id)).size !== assigned.length) throw new Error('Duplicate players');
  return {
    board: players.length <= 4 ? 4 : 6,
    ...(players.length <= 4 ? { classicPath: 'clockwise' as const } : {}),
    players: assigned,
    tokens: Object.fromEntries(assigned.map(p => [p.id, [-1, -1, -1, -1]])),
    turn: 0, phase: 'roll', dice: null, lastRoll: null, sixes: 0, rankings: [], version: 0,
    event: `${assigned[0].name} starts the game.`
  };
}

export function restoreLudoState(state: LudoState): LudoState {
  if (state.board !== 4 || state.classicPath === 'clockwise') return state;
  const currentId = state.players[state.turn]?.id;
  const players = [...state.players].sort((a, b) => START4[a.seat] - START4[b.seat]);
  // The previous route used one extra step on the outside edge before turning home.
  const tokens = Object.fromEntries(Object.entries(state.tokens).map(([id, steps]) => [
    id, steps.map(step => step >= FIRST_HOME_STEP4 ? step - 1 : step),
  ]));
  return { ...state, classicPath: 'clockwise', players, tokens, turn: players.findIndex(player => player.id === currentId) };
}

export function trackLength(state: LudoState): number { return state.board === 4 ? 52 : 60; }
export function finishStep(state: LudoState): number { return state.board === 4 ? 56 : 65; }
export function globalSquare(state: LudoState, seat: number, step: number): number | null {
  const sharedSteps = state.board === 4 ? FIRST_HOME_STEP4 : trackLength(state);
  if (step < 0 || step >= sharedSteps) return null;
  return ((state.board === 4 ? START4[seat] : seat * 10) + step) % trackLength(state);
}
export function isSafe(state: LudoState, square: number): boolean {
  return state.board === 4 ? SAFE4.includes(square) : square % 5 === 0;
}

export function legalMoves(state: LudoState): number[] {
  if (state.phase !== 'move' || !state.dice) return [];
  const dice = state.dice;
  const player = state.players[state.turn];
  const finish = finishStep(state);
  return state.tokens[player.id].flatMap((step, index) => {
    if (step === finish) return [];
    if (step === -1) return state.dice === 6 ? [index] : [];
    return step + dice <= finish ? [index] : [];
  });
}

function nextTurn(state: LudoState): LudoState {
  const remaining = state.players.filter(p => !state.rankings.includes(p.id) && !p.resigned);
  if (remaining.length <= 1) {
    return { ...state, phase: 'finished', dice: null, rankings: remaining.length ? [...state.rankings, remaining[0].id] : state.rankings, version: state.version + 1 };
  }
  let turn = state.turn;
  do { turn = (turn + 1) % state.players.length; }
  while (state.rankings.includes(state.players[turn].id) || state.players[turn].resigned);
  return { ...state, turn, phase: 'roll', dice: null, sixes: 0, version: state.version + 1 };
}

export function roll(state: LudoState, dice: number): LudoState {
  if (state.phase !== 'roll') throw new Error('Roll is not available now');
  if (!Number.isInteger(dice) || dice < 1 || dice > 6) throw new Error('Invalid dice');
  const player = state.players[state.turn];
  if (player.resigned) throw new Error('Player resigned');
  const lastRoll = { value: dice, sequence: state.version + 1, playerId: player.id };
  const sixes = dice === 6 ? state.sixes + 1 : 0;
  if (sixes === 3) return nextTurn({ ...state, lastRoll, sixes, event: `${player.name} rolled three sixes. Turn skipped.` });
  const rolled: LudoState = { ...state, dice, lastRoll, sixes, phase: 'move', version: state.version + 1, event: `${player.name} rolled ${dice}.` };
  if (!legalMoves(rolled).length) {
    if (dice === 6) return { ...rolled, phase: 'roll', dice: null, event: `${player.name} rolled 6 but has no legal move. Roll again.` };
    return nextTurn({ ...rolled, event: `${player.name} rolled ${dice} and has no legal move.` });
  }
  return rolled;
}

export function move(state: LudoState, token: number): LudoState {
  if (!legalMoves(state).includes(token)) throw new Error('Illegal token move');
  const player = state.players[state.turn];
  const current = state.tokens[player.id][token];
  const destination = current === -1 ? 0 : current + state.dice!;
  const tokens = Object.fromEntries(Object.entries(state.tokens).map(([id, values]) => [id, [...values]]));
  tokens[player.id][token] = destination;
  const square = globalSquare(state, player.seat, destination);
  let captured = false;
  if (square !== null && !isSafe(state, square)) {
    for (const opponent of state.players.filter(p => p.id !== player.id)) {
      tokens[opponent.id] = tokens[opponent.id].map(step => {
        if (globalSquare(state, opponent.seat, step) === square) { captured = true; return -1; }
        return step;
      });
    }
  }
  const finishedToken = destination === finishStep(state);
  const won = tokens[player.id].every(step => step === finishStep(state));
  const rankings = won ? [...state.rankings, player.id] : state.rankings;
  const event = won ? `${player.name} finished in place ${rankings.length}!` : captured ? `${player.name} captured a token!` : finishedToken ? `${player.name} brought a token home!` : `${player.name} moved token ${token + 1}.`;
  const updated: LudoState = { ...state, tokens, rankings, event, version: state.version + 1 };
  if (won) return nextTurn(updated);
  if (state.dice === 6 || captured || finishedToken) return { ...updated, phase: 'roll', dice: null };
  return nextTurn(updated);
}

export function resign(state: LudoState, id: string): LudoState {
  if (state.phase === 'finished') return state;
  const index = state.players.findIndex(p => p.id === id);
  if (index < 0) throw new Error('Unknown player');
  const players = state.players.map(p => p.id === id ? { ...p, resigned: true } : p);
  const updated = { ...state, players, event: `${players[index].name} resigned.`, version: state.version + 1 };
  const remaining = players.filter(p => !p.resigned && !state.rankings.includes(p.id));
  return remaining.length <= 1 || index === state.turn ? nextTurn(updated) : updated;
}

export function chooseBotMove(state: LudoState, difficulty: Difficulty): number {
  const legal = legalMoves(state);
  if (!legal.length) throw new Error('No legal moves');
  if (difficulty === 'easy') return legal[Math.floor(Math.random() * legal.length)];
  const player = state.players[state.turn];
  const score = (token: number) => {
    const old = state.tokens[player.id][token];
    const next = old === -1 ? 0 : old + state.dice!;
    const square = globalSquare(state, player.seat, next);
    let value = next / 10 + (next === finishStep(state) ? 20 : 0) + (old === -1 ? 3 : 0);
    if (square !== null) {
      const captures = state.players.some(p => p.id !== player.id && state.tokens[p.id].some(s => globalSquare(state, p.seat, s) === square));
      if (captures && !isSafe(state, square)) value += 16;
      if (difficulty === 'hard') {
        if (isSafe(state, square)) value += 4;
        for (const p of state.players.filter(p => p.id !== player.id)) {
          if (state.tokens[p.id].some(s => { const enemy = globalSquare(state, p.seat, s); return enemy !== null && ((square - enemy + trackLength(state)) % trackLength(state)) <= 6; })) value -= 3;
        }
      }
    }
    return value;
  };
  return legal.sort((a, b) => score(b) - score(a))[0];
}
