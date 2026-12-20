import { describe, expect, it } from 'vitest';
import { createGame, finishStep, move, roll } from './ludo';
import { AUTO_MOVE_MS, boardRotation, rotateBoardPoint, seatSlots, singleLegalMove, tokenFrames } from './ludo-presentation';
import { turnActionDelay } from './ludo-timing';
import { PLAYER_ACTION_MS } from './game-types';

const game = (count = 2) => createGame(Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `Player ${i}` })));

describe('personal board orientation', () => {
  for (const count of [2, 3, 4, 5, 6]) it(`keeps each of ${count} players and their base at bottom left`, () => {
    const state = game(count);
    for (const viewer of state.players) {
      const slots = seatSlots(state, viewer.seat);
      expect(slots.lower[0]?.id).toBe(viewer.id);
      expect([...slots.upper, ...slots.lower].filter(Boolean)).toHaveLength(count);
      const angle = (-60 + viewer.seat * 60) * Math.PI / 180;
      const origin = state.board === 4 ? [[120,120],[120,480],[480,480],[480,120]][viewer.seat] : [300 + Math.cos(angle) * 152, 300 + Math.sin(angle) * 152];
      const [x,y] = rotateBoardPoint(origin[0], origin[1], boardRotation(state.board, viewer.seat));
      expect(x).toBeLessThan(300);
      expect(y).toBeGreaterThan(300);
    }
  });
});

describe('movement playback', () => {
  it('lands the attacker before rewinding every captured square, including the start', () => {
    const initial = { ...game(), tokens: { p0: [8,-1,-1,-1], p1: [35,-1,-1,-1] } };
    const result = move(roll(initial, 1), 0);
    const frames = tokenFrames(initial.tokens, result.tokens);
    expect(frames[0].positions).toEqual({ p0: [9,-1,-1,-1], p1: [35,-1,-1,-1] });
    expect(frames.slice(2).map(frame => frame.positions.p1[0])).toEqual(Array.from({ length:36 }, (_, i) => 34-i));
    expect(frames.at(-1)?.positions).toEqual(result.tokens);
    expect(frames.slice(1).every(frame => frame.returning.includes('p1:0'))).toBe(true);
    expect(initial.tokens.p1[0]).toBe(35);
  });
  it('walks six squares individually and finishes at the authoritative position', () => {
    const before = { p0: [48,0,-1,-1], p1: [-1,-1,-1,-1] };
    const after = { ...before, p0: [54,0,-1,-1] };
    const frames = tokenFrames(before, after);
    expect(frames.map(frame => frame.positions.p0[0])).toEqual([49,50,51,52,53,54]);
    expect(frames.at(-1)?.positions).toEqual(after);
  });
  it('returns multiple captured pawns to their own homes without skipping squares', () => {
    const from = { p0: [1,-1,-1,-1], p1: [45,45,-1,-1], p2: [32,-1,-1,-1] };
    const to = { p0: [6,-1,-1,-1], p1: [-1,-1,-1,-1], p2: [-1,-1,-1,-1] };
    const frames = tokenFrames(from, to);
    expect(frames.at(-1)?.positions).toEqual(to);
    for (let i=1;i<frames.length;i++) expect(Math.abs(frames[i].positions.p1[0]-frames[i-1].positions.p1[0])).toBeLessThanOrEqual(1);
    expect(frames.reduce((sum, frame) => sum + frame.duration, 0)).toBeLessThan(3000);
  });
  it('does not replay unchanged broadcasts or large reconnect jumps', () => {
    const from = game().tokens;
    expect(tokenFrames(from, structuredClone(from))).toEqual([]);
    expect(tokenFrames(from, { ...from, p0:[30,-1,-1,-1] })).toEqual([]);
  });
});

describe('automatic single moves', () => {
  it('waits for the dice then automatically moves the only playable pawn', () => {
    const initial = { ...game(), tokens: { p0:[5,-1,-1,-1], p1:[-1,-1,-1,-1] } };
    const rolled = roll(initial, 3);
    expect(singleLegalMove(rolled)).toBe(0);
    expect(turnActionDelay(rolled)).toBe(AUTO_MOVE_MS);
    expect(move(rolled, singleLegalMove(rolled)!).tokens.p0[0]).toBe(8);
  });
  it('keeps player choice when a six offers other pieces, and never auto-moves without a legal move', () => {
    expect(singleLegalMove(roll(game(), 6))).toBeNull();
    expect(turnActionDelay(roll(game(), 6))).toBe(PLAYER_ACTION_MS);
    expect(singleLegalMove(roll(game(), 2))).toBeNull();
  });
  it('automatically finishes the last eligible piece with an exact roll', () => {
    const initial = game();
    const finish = finishStep(initial);
    initial.tokens.p0 = [finish, finish, finish, finish-2];
    expect(singleLegalMove(roll(initial, 2))).toBe(3);
    expect(singleLegalMove(roll(initial, 3))).toBeNull();
  });
});
