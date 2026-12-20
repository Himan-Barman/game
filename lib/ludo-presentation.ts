import { legalMoves, type LudoState, type Seat } from './ludo';

export const DICE_TUMBLE_MS = 960;
export const DICE_HOLD_MS = 320;
export const TOKEN_STEP_MS = 145;
export const AUTO_MOVE_MS = DICE_TUMBLE_MS + DICE_HOLD_MS + 180;

type Positions = LudoState['tokens'];
export type TokenFrame = { positions: Positions; duration: number; returning: string[] };
const copy = (positions: Positions): Positions => Object.fromEntries(Object.entries(positions).map(([id, steps]) => [id, [...steps]]));
export const tokenKey = (id: string, index: number) => `${id}:${index}`;

/** Preserve every square: the attacking pawn arrives before captures rewind. */
export function tokenFrames(from: Positions, to: Positions): TokenFrame[] {
  const changes = Object.entries(to).flatMap(([id, steps]) => steps.flatMap((step, index) => {
    const old = from[id]?.[index];
    return old === undefined || old === step ? [] : [{ id, index, from: old, to: step }];
  }));
  // Large forward jumps indicate a resumed match, not a move to replay.
  if (changes.some(change => change.to > change.from + 6 || (change.to < change.from && change.to !== -1))) return [];
  const advances = changes.filter(change => change.to > change.from);
  const captures = changes.filter(change => change.to === -1 && change.from >= 0);
  const frames: TokenFrame[] = [];
  const positions = copy(from);
  const advanceCount = Math.max(0, ...advances.map(change => change.to - change.from));
  for (let beat = 1; beat <= advanceCount; beat++) {
    for (const change of advances) positions[change.id][change.index] = Math.min(change.from + beat, change.to);
    frames.push({ positions: copy(positions), duration: TOKEN_STEP_MS, returning: [] });
  }
  if (captures.length) {
    const returning = captures.map(change => tokenKey(change.id, change.index));
    frames.push({ positions: copy(positions), duration: 170, returning });
    const count = Math.max(...captures.map(change => change.from + 1));
    const duration = Math.max(24, Math.min(65, Math.round(1350 / count)));
    for (let beat = 1; beat <= count; beat++) {
      for (const change of captures) positions[change.id][change.index] = Math.max(-1, change.from - beat);
      frames.push({ positions: copy(positions), duration: beat === count ? 180 : duration, returning });
    }
  }
  return frames;
}

export function singleLegalMove(state: LudoState): number | null {
  const choices = legalMoves(state);
  return choices.length === 1 ? choices[0] : null;
}

export function boardRotation(board: 4 | 6, viewerSeat: Seat): number {
  return board === 4 ? (viewerSeat - 1) * 90 : 210 - viewerSeat * 60;
}

export function rotateBoardPoint(x: number, y: number, degrees: number): [number, number] {
  const radians = degrees * Math.PI / 180;
  return [300 + (x - 300) * Math.cos(radians) - (y - 300) * Math.sin(radians),
    300 + (x - 300) * Math.sin(radians) + (y - 300) * Math.cos(radians)];
}

/** Stable screen slots, including empty seats in two-, three- and five-player games. */
export function seatSlots(state: LudoState, viewerSeat: Seat) {
  if (state.board === 4) {
    const at = (screenSeat: number) => state.players.find(player => (player.seat - viewerSeat + 5) % 4 === screenSeat);
    return { upper: [at(0), at(3)], lower: [at(1), at(2)] };
  }
  const at = (offset: number) => state.players.find(player => player.seat === (viewerSeat + offset) % 6);
  return { upper: [at(1), at(2), at(3)], lower: [at(0), at(5), at(4)] };
}
