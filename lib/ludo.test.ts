import { describe, expect, it } from 'vitest';
import { chooseBotMove, createGame, finishStep, globalSquare, isSafe, legalMoves, move, resign, roll, seatsFor, trackLength } from './ludo';

const players = (n: number) => Array.from({length:n},(_,i)=>({id:`p${i}`,name:`Player ${i}`}));

describe('Ludo board definitions',()=>{
  for(const count of [2,3,4,5,6]) it(`gives ${count} players fair complete routes`,()=>{
    const state=createGame(players(count));
    expect(state.players.map(p=>p.seat)).toEqual(seatsFor(count));
    expect(new Set(state.players.map(p=>p.seat)).size).toBe(count);
    expect(state.board).toBe(count>4?6:4);
    for(const p of state.players){
      const route=Array.from({length:trackLength(state)},(_,step)=>globalSquare(state,p.seat,step));
      expect(new Set(route).size).toBe(trackLength(state));
      expect(route.every(s=>s!==null&&s>=0&&s<trackLength(state))).toBe(true);
      expect(finishStep(state)).toBe(count>4?65:57);
    }
  });
});

describe('classic rules',()=>{
  it('requires six to leave base and rejects invalid dice',()=>{
    const initial=createGame(players(2));
    expect(()=>roll(initial,7)).toThrow();
    expect(roll(initial,3).turn).toBe(1);
    const six=roll(initial,6);
    expect(legalMoves(six)).toEqual([0,1,2,3]);
    expect(move(six,0).tokens.p0[0]).toBe(0);
  });
  it('keeps the roll result when a turn advances automatically',()=>{
    const initial=createGame(players(2));
    const afterRoll=roll(initial,3);
    expect(afterRoll.dice).toBeNull();
    expect(afterRoll.lastRoll).toEqual({value:3,sequence:initial.version+1});
    expect(afterRoll.turn).toBe(1);
  });
  it('forfeits a turn on three consecutive sixes',()=>{
    let s=createGame(players(2));
    s=move(roll(s,6),0);s=move(roll(s,6),1);s=roll(s,6);
    expect(s.turn).toBe(1);
    expect(s.phase).toBe('roll');
    expect(s.lastRoll?.value).toBe(6);
  });
  it('requires exact home arrival',()=>{
    let s=createGame(players(2));
    s={...s,tokens:{...s.tokens,p0:[55,-1,-1,-1]}};
    expect(legalMoves(roll(s,3))).toEqual([]);
    s=roll(s,2);
    expect(legalMoves(s)).toEqual([0]);
    expect(move(s,0).tokens.p0[0]).toBe(57);
  });
  it('captures on unsafe squares and protects safe squares',()=>{
    let s=createGame(players(2));
    // Player 0 lands on global square 9. Player 1 at the same square.
    s={...s,tokens:{p0:[8,-1,-1,-1],p1:[35,-1,-1,-1]}};
    s=move(roll(s,1),0);
    expect(s.tokens.p1[0]).toBe(-1);
    expect(s.turn).toBe(0);
    expect(isSafe(s,8)).toBe(true);
    const safe={...createGame(players(2)),tokens:{p0:[7,-1,-1,-1],p1:[34,-1,-1,-1]}};
    expect(move(roll(safe,1),0).tokens.p1[0]).toBe(34);
  });
  it('rejects moves outside the turn and chooses only legal bot moves',()=>{
    let s=createGame(players(2));
    expect(()=>move(s,0)).toThrow();
    s=roll(s,6);
    expect([0,1,2,3]).toContain(chooseBotMove(s,'hard'));
    expect(()=>move(s,4)).toThrow();
  });
  it('ends a two-player match when either player resigns',()=>{
    const state=createGame(players(2));
    const done=resign(state,'p1');
    expect(done.phase).toBe('finished');
    expect(done.rankings).toEqual(['p0']);
  });
});
