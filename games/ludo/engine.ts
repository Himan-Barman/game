export type Seat = 0 | 1 | 2 | 3 | 4 | 5;
export type Phase = 'roll' | 'move' | 'finished';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Player = { id: string; name: string; seat: Seat; bot?: Difficulty; resigned?: boolean };
export const RULESET_ID = 'broplay-classic-v1' as const;
export const ENGINE_VERSION = 2;
export type CapturedToken = { playerId: string; token: number; from: number };
export type GameEvent = {
  kind: 'roll' | 'move' | 'resign' | 'cancel'; playerId: string; version: number;
  dice?: number; token?: number; from?: number; to?: number; captures?: CapturedToken[];
  bonus?: 'six' | 'capture' | 'home'; skipped?: 'no-move' | 'three-sixes';
};
export type LudoState = {
  ruleset?: typeof RULESET_ID;
  engineVersion?: number;
  lastEvent?: GameEvent;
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
  return [...occupiedSeats[count]];
}

export function createGame(players: Omit<Player, 'seat'>[]): LudoState {
  const seats = seatsFor(players.length);
  const assigned = players.map((player, i) => ({ ...player, seat: seats[i] }));
  if (new Set(assigned.map(p => p.id)).size !== assigned.length) throw new Error('Duplicate players');
  const state: LudoState = {
    ruleset: RULESET_ID, engineVersion: ENGINE_VERSION,
    board: players.length <= 4 ? 4 : 6,
    ...(players.length <= 4 ? { classicPath: 'clockwise' as const } : {}),
    players: assigned,
    tokens: Object.fromEntries(assigned.map(p => [p.id, [-1, -1, -1, -1]])),
    turn: 0, phase: 'roll', dice: null, lastRoll: null, sixes: 0, rankings: [], version: 0,
    event: `${assigned[0].name} starts the game.`
  };
  assertLudoState(state);
  return state;
}

export function restoreLudoState(state: LudoState): LudoState {
  if (!state || typeof state !== 'object') throw new Error('Invalid saved match');
  if (state.board !== 4 || state.classicPath === 'clockwise') {
    assertLudoState(state);
    return state.ruleset && state.engineVersion === ENGINE_VERSION ? state : { ...state, ruleset: RULESET_ID, engineVersion: ENGINE_VERSION };
  }
  const currentId = state.players[state.turn]?.id;
  const players = [...state.players].sort((a, b) => START4[a.seat] - START4[b.seat]);
  // The previous route used one extra step on the outside edge before turning home.
  const tokens = Object.fromEntries(Object.entries(state.tokens).map(([id, steps]) => [
    id, steps.map(step => step >= FIRST_HOME_STEP4 ? step - 1 : step),
  ]));
  const restored: LudoState = { ...state, ruleset: RULESET_ID, engineVersion: ENGINE_VERSION, classicPath: 'clockwise', players, tokens, turn: players.findIndex(player => player.id === currentId) };
  assertLudoState(restored);
  return restored;
}

/** Validate snapshots at recovery and action boundaries; never repair an illegal position silently. */
export function assertLudoState(state: LudoState): void {
  const fail = () => { throw new Error('Invalid Ludo match state'); };
  if (!state || !Array.isArray(state.players) || ![2,3,4,5,6].includes(state.players.length)) fail();
  if (state.ruleset !== undefined && state.ruleset !== RULESET_ID) throw new Error('Unsupported Ludo ruleset');
  if (state.engineVersion !== undefined && (!Number.isInteger(state.engineVersion) || state.engineVersion < 1 || state.engineVersion > ENGINE_VERSION)) throw new Error('Unsupported Ludo engine version');
  if (state.board !== (state.players.length <= 4 ? 4 : 6) || !['roll','move','finished'].includes(state.phase)) fail();
  if (!Number.isSafeInteger(state.version) || state.version < 0 || state.version >= Number.MAX_SAFE_INTEGER) fail();
  if (!Number.isInteger(state.turn) || state.turn < 0 || state.turn >= state.players.length) fail();
  if (!Number.isInteger(state.sixes) || state.sixes < 0 || state.sixes > 2) fail();
  if (!state.tokens || typeof state.tokens !== 'object' || !Array.isArray(state.rankings)) fail();
  const ids = new Set<string>(), seats = new Set<number>();
  for (const player of state.players) {
    if (!player || typeof player.id !== 'string' || !player.id.trim() || player.id.length > 100 || ids.has(player.id)) fail();
    if (typeof player.name !== 'string' || !player.name.trim() || player.name.length > 100) fail();
    if (!Number.isInteger(player.seat) || player.seat < 0 || player.seat >= state.board || seats.has(player.seat)) fail();
    if (player.bot !== undefined && !['easy','medium','hard'].includes(player.bot)) fail();
    ids.add(player.id); seats.add(player.seat);
    const pieces = Object.hasOwn(state.tokens, player.id) ? state.tokens[player.id] : undefined;
    if (!Array.isArray(pieces) || pieces.length !== 4 || pieces.some(step => !Number.isInteger(step) || step < -1 || step > finishStep(state))) fail();
  }
  if (Object.keys(state.tokens).length !== ids.size || new Set(state.rankings).size !== state.rankings.length || state.rankings.some(id => !ids.has(id))) fail();
  if (state.phase === 'move' ? !Number.isInteger(state.dice) || state.dice! < 1 || state.dice! > 6 : state.dice !== null) fail();
  if (state.phase !== 'finished' && (state.cancelled || state.players[state.turn].resigned || state.rankings.includes(state.players[state.turn].id))) fail();
  if (!state.cancelled) {
    for (const player of state.players) {
      const completed = state.tokens[player.id].every(step => step === finishStep(state));
      const rank = state.rankings.indexOf(player.id);
      if (completed && rank < 0 && !player.resigned) fail();
      if (rank >= 0 && !completed && !(state.phase === 'finished' && rank === state.rankings.length - 1)) fail();
    }
    const remaining = state.players.filter(player => !player.resigned && !state.rankings.includes(player.id)).length;
    if (state.phase === 'finished' ? remaining > 0 : remaining < 2) fail();
  }
  if (state.lastRoll && (!Number.isInteger(state.lastRoll.value) || state.lastRoll.value < 1 || state.lastRoll.value > 6 || !Number.isSafeInteger(state.lastRoll.sequence) || state.lastRoll.sequence < 1 || state.lastRoll.sequence > state.version || (state.lastRoll.playerId !== undefined && !ids.has(state.lastRoll.playerId)))) fail();
  if (state.phase === 'move' && !legalMoves(state).length) fail();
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
  if (!player || player.resigned || state.rankings.includes(player.id)) return [];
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
    return { ...state, phase: 'finished', dice: null, sixes: 0, rankings: remaining.length ? [...state.rankings, remaining[0].id] : state.rankings };
  }
  let turn = state.turn;
  do { turn = (turn + 1) % state.players.length; }
  while (state.rankings.includes(state.players[turn].id) || state.players[turn].resigned);
  return { ...state, turn, phase: 'roll', dice: null, sixes: 0 };
}

export function roll(state: LudoState, dice: number): LudoState {
  assertLudoState(state);
  if (state.phase !== 'roll') throw new Error('Roll is not available now');
  if (!Number.isInteger(dice) || dice < 1 || dice > 6) throw new Error('Invalid dice');
  const player = state.players[state.turn];
  if (player.resigned) throw new Error('Player resigned');
  const lastRoll = { value: dice, sequence: state.version + 1, playerId: player.id };
  const sixes = dice === 6 ? state.sixes + 1 : 0;
  const lastEvent: GameEvent = { kind:'roll', playerId:player.id, version:state.version + 1, dice };
  if (sixes === 3) return nextTurn({ ...state, lastRoll, lastEvent:{...lastEvent,skipped:'three-sixes'}, version:state.version + 1, sixes:0, event: `${player.name} rolled three sixes. Turn skipped.` });
  const rolled: LudoState = { ...state, dice, lastRoll, lastEvent, sixes, phase: 'move', version: state.version + 1, event: `${player.name} rolled ${dice}.` };
  if (!legalMoves(rolled).length) {
    if (dice === 6) return { ...rolled, lastEvent:{...lastEvent,skipped:'no-move',bonus:'six'}, phase: 'roll', dice: null, event: `${player.name} rolled 6 but has no legal move. Roll again.` };
    return nextTurn({ ...rolled, lastEvent:{...lastEvent,skipped:'no-move'}, event: `${player.name} rolled ${dice} and has no legal move.` });
  }
  return rolled;
}

export function move(state: LudoState, token: number): LudoState {
  assertLudoState(state);
  if (!legalMoves(state).includes(token)) throw new Error('Illegal token move');
  const player = state.players[state.turn];
  const current = state.tokens[player.id][token];
  const destination = current === -1 ? 0 : current + state.dice!;
  const tokens = Object.fromEntries(Object.entries(state.tokens).map(([id, values]) => [id, [...values]]));
  tokens[player.id][token] = destination;
  const square = globalSquare(state, player.seat, destination);
  const captures: CapturedToken[] = [];
  if (square !== null && !isSafe(state, square)) {
    for (const opponent of state.players.filter(p => p.id !== player.id && !p.resigned)) {
      tokens[opponent.id] = tokens[opponent.id].map((step, index) => {
        if (globalSquare(state, opponent.seat, step) === square) { captures.push({playerId:opponent.id,token:index,from:step}); return -1; }
        return step;
      });
    }
  }
  const finishedToken = destination === finishStep(state);
  const captured = captures.length > 0;
  const won = tokens[player.id].every(step => step === finishStep(state));
  const rankings = won ? [...state.rankings, player.id] : state.rankings;
  const event = won ? `${player.name} finished in place ${rankings.length}!` : captured ? `${player.name} captured a token!` : finishedToken ? `${player.name} brought a token home!` : `${player.name} moved token ${token + 1}.`;
  const bonus = finishedToken ? 'home' : captured ? 'capture' : state.dice === 6 ? 'six' : undefined;
  const updated: LudoState = { ...state, tokens, rankings, event, version: state.version + 1,
    lastEvent:{kind:'move',playerId:player.id,version:state.version+1,dice:state.dice!,token,from:current,to:destination,captures,...(bonus&&!won?{bonus}:{})} };
  if (won) return nextTurn(updated);
  if (state.dice === 6 || captured || finishedToken) return { ...updated, phase: 'roll', dice: null };
  return nextTurn(updated);
}

export function resign(state: LudoState, id: string): LudoState {
  assertLudoState(state);
  if (state.phase === 'finished') return state;
  const index = state.players.findIndex(p => p.id === id);
  if (index < 0) throw new Error('Unknown player');
  if (state.players[index].resigned || state.rankings.includes(id)) return state;
  const players = state.players.map(p => p.id === id ? { ...p, resigned: true } : p);
  const updated: LudoState = { ...state, players, event: `${players[index].name} resigned.`, version: state.version + 1,
    lastEvent:{kind:'resign',playerId:id,version:state.version+1} };
  const remaining = players.filter(p => !p.resigned && !state.rankings.includes(p.id));
  return remaining.length <= 1 || index === state.turn ? nextTurn(updated) : updated;
}

export function cancelMatch(state: LudoState, playerId: string): LudoState {
  assertLudoState(state);
  const player = state.players.find(player => player.id === playerId);
  if (!player) throw new Error('Unknown player');
  if (state.phase === 'finished') return state;
  return { ...state, phase:'finished', dice:null, sixes:0, cancelled:true, rankings:[], version:state.version+1,
    event:`${player.name} left the match.`, lastEvent:{kind:'cancel',playerId,version:state.version+1} };
}

export type LudoCommand = { playerId: string; version: number } & ({ type:'roll'; dice:number } | { type:'move'; token:number });

/** The same command boundary is used by local players, bots and the room server. */
export function applyCommand(state: LudoState, command: LudoCommand): LudoState {
  assertLudoState(state);
  if (state.version !== command.version) throw new Error('Match changed. Please try again.');
  if (state.phase === 'finished') throw new Error('This match is finished');
  if (state.players[state.turn].id !== command.playerId) throw new Error('It is not your turn');
  if (command.type === 'roll') return roll(state, command.dice);
  if (command.type === 'move') return move(state, command.token);
  throw new Error('Unknown game action');
}

export function replayCommands(initial: LudoState, commands: readonly LudoCommand[]): LudoState {
  assertLudoState(initial);
  return commands.reduce(applyCommand, initial);
}
