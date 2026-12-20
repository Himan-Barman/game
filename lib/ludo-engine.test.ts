import { describe, expect, it } from 'vitest';
import { applyCommand, assertLudoState, cancelMatch, chooseBotMove, createGame, finishStep, legalMoves, move, replayCommands, restoreLudoState, roll, seatsFor, type LudoCommand, type LudoState } from './ludo';
import { captureRisk } from '../games/ludo/bot';
import { automaticCommand } from '../games/ludo/controller';
import { randomIndex } from './game-random';
import { actionDeadline } from './ludo-timing';
import { loadLocalGame, saveLocalGame } from './local-game';

const game = (count=2) => createGame(Array.from({length:count},(_,i)=>({id:`p${i}`,name:`Player ${i}`})));
const seeded = (seed:number) => () => { seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296; };

describe('versioned engine boundary',()=>{
  it('rejects wrong actors, stale versions and invalid moves without changing state',()=>{
    const state=game(), before=JSON.stringify(state);
    expect(()=>applyCommand(state,{type:'roll',playerId:'p1',version:0,dice:6})).toThrow('turn');
    expect(()=>applyCommand(state,{type:'roll',playerId:'p0',version:3,dice:6})).toThrow('changed');
    expect(()=>applyCommand(state,{type:'move',playerId:'p0',version:0,token:0})).toThrow();
    expect(JSON.stringify(state)).toBe(before);
  });
  it('increments once per action, including skipped turns and captures',()=>{
    const state=game();
    expect(roll(state,2).version).toBe(1);
    const initial={...state,tokens:{p0:[8,-1,-1,-1],p1:[35,-1,-1,-1]}};
    const moved=move(roll(initial,1),0);
    expect(moved.version).toBe(2);
    expect(moved.lastEvent).toMatchObject({kind:'move',playerId:'p0',version:2,from:8,to:9,bonus:'capture',captures:[{playerId:'p1',token:0,from:35}]});
    expect(moved.turn).toBe(0);
  });
  it('records three-sixes forfeiture without undoing the first two moves',()=>{
    let state=game();state=move(roll(state,6),0);state=move(roll(state,6),0);
    const done=roll(state,6);
    expect(done.lastEvent?.skipped).toBe('three-sixes');
    expect(done.tokens.p0[0]).toBe(6);
    expect(done.sixes).toBe(0);
    expect(done.version).toBe(5);
  });
  it('cancels a match without inventing placements',()=>{
    const done=cancelMatch(game(6),'p3');
    expect(done.phase).toBe('finished');expect(done.cancelled).toBe(true);expect(done.rankings).toEqual([]);
    expect(()=>applyCommand(done,{type:'roll',playerId:'p0',version:done.version,dice:6})).toThrow('finished');
    assertLudoState(done);
  });
  it('does not expose mutable shared seat definitions',()=>{
    const seats=seatsFor(4);seats.reverse();expect(seatsFor(4)).toEqual([0,3,2,1]);
  });
  it('rejects corrupt snapshots and unsupported future rules',()=>{
    for(const bad of [{...game(),turn:20},{...game(),tokens:{p0:[NaN,-1,-1,-1],p1:[-1,-1,-1,-1]}},{...game(),engineVersion:999},{...game(),ruleset:'other'},{...game(),tokens:{p0:[56,56,56,56],p1:[-1,-1,-1,-1]}}]) {
      expect(()=>restoreLudoState(bad as LudoState)).toThrow();
    }
  });
});

describe('dice, timers and recovery',()=>{
  it('rejects the incomplete sample tail before mapping a die',()=>{
    const samples=[4294967295,4294967294,4294967293,4294967292,5];
    expect(randomIndex(6,()=>samples.shift()!)).toBe(5);
    expect(samples).toHaveLength(0);
    for(let i=0;i<60;i++) expect(randomIndex(6,()=>i)).toBe(i%6);
  });
  it('uses the same command path for a timeout and a manual action',()=>{
    const initial=game();
    const command=automaticCommand(initial,()=>6);
    expect(applyCommand(initial,command)).toEqual(roll(initial,6));
    expect(automaticCommand(roll(initial,6))).toMatchObject({type:'move',token:0});
  });
  it('preserves and bounds a restored deadline',()=>{
    expect(actionDeadline(1000,60000,9000)).toBe(9000);
    expect(actionDeadline(1000,60000,500)).toBe(500);
    expect(actionDeadline(1000,60000,1e12)).toBe(61000);
    expect(actionDeadline(1000,60000,NaN)).toBe(61000);
  });
  it('restores each local mode independently, with its remaining time',()=>{
    const data=new Map<string,string>();
    const storage={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);},removeItem:(key:string)=>{data.delete(key);}};
    saveLocalGame('computer',roll(game(),6),12000,storage);
    expect(loadLocalGame('local',storage)).toBeNull();
    expect(loadLocalGame('computer',storage)).toEqual({state:roll(game(),6),deadline:12000});
  });
});

describe('computer decisions',()=>{
  for(const difficulty of ['easy','medium','hard'] as const) it(`${difficulty} always chooses a legal move without changing the board`,()=>{
    const state=roll(game(6),6),before=JSON.stringify(state);
    expect(legalMoves(state)).toContain(chooseBotMove(state,difficulty,()=>2));
    expect(JSON.stringify(state)).toBe(before);
  });
  it('prioritizes an exact finish',()=>{
    const state=game();state.tokens.p0=[54,12,-1,-1];
    const rolled=roll(state,2);
    expect(chooseBotMove(rolled,'medium')).toBe(0);
    expect(chooseBotMove(rolled,'hard')).toBe(0);
  });
  it('ignores protected squares and enemies that must turn into home',()=>{
    const state=game();
    state.tokens.p0=[8,27,9,-1];state.tokens.p1=[50,34,-1,-1];
    expect(captureRisk(state,'p0',0)).toBe(0);
    expect(captureRisk(state,'p0',1)).toBe(0);
    expect(captureRisk(state,'p0',2)).toBeGreaterThan(0);
  });
});

describe('complete-match simulations and deterministic replay',()=>{
  for(const count of [2,3,4,5,6]) it(`finishes and replays seeded ${count}-player matches`,()=>{
    for(let seed=1;seed<=3;seed++) {
      const random=seeded(count*100+seed),initial=game(count),commands:LudoCommand[]=[];
      let state=initial;
      for(let actions=0;actions<12000&&state.phase!=='finished';actions++) {
        const playerId=state.players[state.turn].id;
        const options=legalMoves(state);
        const command:LudoCommand=state.phase==='roll'?{type:'roll',playerId,version:state.version,dice:1+Math.floor(random()*6)}
          :{type:'move',playerId,version:state.version,token:options[Math.floor(random()*options.length)]};
        const before=JSON.stringify(state);
        const next=applyCommand(state,command);
        assertLudoState(next);
        expect(next.version).toBe(state.version+1);
        expect(JSON.stringify(state)).toBe(before);
        commands.push(command);state=next;
      }
      expect(state.phase).toBe('finished');expect(new Set(state.rankings).size).toBe(count);
      expect(state.tokens[state.rankings[0]].every(step=>step===finishStep(state))).toBe(true);
      expect(replayCommands(initial,commands)).toEqual(state);
    }
  });
});
