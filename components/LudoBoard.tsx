'use client';

import { AnimatedToken } from './game/AnimatedToken';
import { COLORS, finishStep, globalSquare, isSafe, legalMoves, PATH4, type LudoState } from '@/lib/ludo';

type Props = { state: LudoState; onToken?: (index: number) => void; activePlayerId?: string; palette?: readonly string[] };
const C = 40;
const baseOrigins: [number, number][] = [[0,0],[0,9],[9,9],[9,0]];
const home4 = (seat: number, step: number): [number, number] => {
  const i = step - 51;
  if (seat === 0) return [7, i];
  if (seat === 1) return [i, 7];
  if (seat === 2) return [7, 14 - i];
  return [14 - i, 7];
};
const ringPoint = (n: number, radius: number): [number, number] => {
  const a = (-90 + n * 6) * Math.PI / 180;
  return [300 + Math.cos(a) * radius, 300 + Math.sin(a) * radius];
};
const starPath=(cx:number,cy:number,outer:number,inner:number)=>Array.from({length:10},(_,i)=>{
  const angle=(-90+i*36)*Math.PI/180;
  const radius=i%2?inner:outer;
  return `${i?'L':'M'}${cx+Math.cos(angle)*radius} ${cy+Math.sin(angle)*radius}`;
}).join(' ')+' Z';

export function LudoBoard({ state, onToken, activePlayerId, palette = COLORS }: Props) {
  const valid = activePlayerId === state.players[state.turn]?.id ? legalMoves(state) : [];
  const tokenXY = (seat: number, step: number, index: number): [number, number] => {
    if (state.board === 4) {
      if (step === -1) {
        const [ox, oy] = baseOrigins[seat];
        return [(ox + 2 + (index % 2) * 2) * C, (oy + 2 + Math.floor(index / 2) * 2) * C];
      }
      if (step === finishStep(state)) return [300 + (index % 2 ? 14 : -14), 300 + (index > 1 ? 14 : -14)];
      const global = globalSquare(state, seat, step);
      const [x,y] = global === null ? home4(seat, step) : PATH4[global];
      return [(x + 0.5) * C, (y + 0.5) * C];
    }
    const angle = (-90 + seat * 60) * Math.PI / 180;
    if (step === -1) {
      const baseAngle = angle + Math.PI / 6;
      const x = 300 + Math.cos(baseAngle) * 155;
      const y = 300 + Math.sin(baseAngle) * 155;
      return [x + (index % 2 ? 18 : -18), y + (index > 1 ? 18 : -18)];
    }
    if (step === finishStep(state)) return [300 + (index % 2 ? 13 : -13), 300 + (index > 1 ? 13 : -13)];
    const global = globalSquare(state, seat, step);
    if (global !== null) return ringPoint(global, 235);
    const lane = step - 59;
    return [300 + Math.cos(angle) * (210 - lane * 28), 300 + Math.sin(angle) * (210 - lane * 28)];
  };
  return <svg className="ludo-board" viewBox="0 0 600 600" role="img" aria-label={`${state.board === 4 ? 'Four' : 'Six'} seat Ludo board`}>
    <rect x="0" y="0" width="600" height="600" rx="22" fill="#111b2e" />
    {state.board === 4 ? <>
      <rect x="1" y="1" width="598" height="598" rx="20" fill="#e9e3d8" stroke="#fff9ef" strokeWidth="2" />
      {baseOrigins.map(([x,y], seat) => <g key={seat}>
        <rect x={x*C+3} y={y*C+3} width={6*C-6} height={6*C-6} rx="16" fill={palette[seat]} />
        <rect x={(x+1.05)*C} y={(y+1.05)*C} width={3.9*C} height={3.9*C} rx="15" fill="#fff9ed" stroke="#ffffff" strokeWidth="3" />
        {[0,1,2,3].map(i => <circle key={i} cx={(x+2+(i%2)*2)*C} cy={(y+2+Math.floor(i/2)*2)*C} r="23" fill={palette[seat]} fillOpacity=".2" stroke={palette[seat]} strokeOpacity=".32" strokeWidth="2" />)}
      </g>)}
      {PATH4.map(([x,y], i) => <g key={i}>
        <rect x={x*C+1} y={y*C+1} width={C-2} height={C-2} fill={i % 13 === 0 ? palette[Math.floor(i/13)] : '#fffaf1'} stroke="#d2cabd" strokeWidth="1.3" />
        {isSafe(state,i) && i % 13 !== 0 && <path d={starPath((x+.5)*C,(y+.5)*C,13,6)} fill="#8f8790" />}
        {i % 13 === 0 && <path d={starPath((x+.5)*C,(y+.5)*C,12,6)} fill="#fffaf1" opacity=".92" />}
      </g>)}
      {[0,1,2,3].map(seat => Array.from({length:5},(_,i) => {
        const [x,y] = home4(seat,52+i);
        return <rect key={`${seat}-${i}`} x={x*C+1} y={y*C+1} width={C-2} height={C-2} fill={palette[seat]} stroke="#f5f1e9" strokeWidth="1" />;
      }))}
      <path d="M240 240 L300 300 L240 360 Z" fill={palette[1]} /><path d="M240 240 L300 300 L360 240 Z" fill={palette[0]} /><path d="M360 240 L300 300 L360 360 Z" fill={palette[3]} /><path d="M240 360 L300 300 L360 360 Z" fill={palette[2]} />
      <circle cx="300" cy="300" r="16" fill="#fff9ed" /><path d={starPath(300,300,10,5)} fill="#7761b4" />
    </> : <>
      <circle cx="300" cy="300" r="264" fill="#18263c" stroke="#40516b" strokeWidth="2" />
      {Array.from({length:6},(_,seat) => {
        const a = (-60 + seat*60) * Math.PI/180;
        const x=300+Math.cos(a)*152, y=300+Math.sin(a)*152;
        return <g key={seat}><circle cx={x} cy={y} r="51" fill={palette[seat]} /><circle cx={x} cy={y} r="39" fill="#f9f5ec" />
          {[0,1,2,3].map(i => <circle key={i} cx={x+(i%2 ? 18:-18)} cy={y+(i>1 ? 18:-18)} r="13" fill={palette[seat]} fillOpacity=".23" />)}
        </g>;
      })}
      {Array.from({length:60},(_,i)=>{const [x,y]=ringPoint(i,235); return <g key={i}><circle cx={x} cy={y} r="12.5" fill={i%10===0?palette[i/10]:isSafe(state,i)?'#ded7f5':'#f8f5ee'} stroke="#9eabc0" strokeWidth="1" />{isSafe(state,i)&&i%10!==0&&<circle cx={x} cy={y} r="3" fill="#9984cb" />}</g>;})}
      {Array.from({length:6},(_,seat)=>Array.from({length:5},(_,i)=>{const a=(-90+seat*60)*Math.PI/180;const r=182-i*28;return <circle key={`${seat}-${i}`} cx={300+Math.cos(a)*r} cy={300+Math.sin(a)*r} r="13" fill={palette[seat]} stroke="#fff" strokeWidth="2"/>;}))}
      <circle cx="300" cy="300" r="49" fill="#f9f5ec" /><path d={starPath(300,300,24,12)} fill="#7761b4" />
    </>}
    {state.players.flatMap(player => state.tokens[player.id].map((step,index) => {
      const [x,y] = tokenXY(player.seat,step,index);
      const legal = player.id === activePlayerId && valid.includes(index);
      return <AnimatedToken key={`${player.id}-${index}`} x={x} y={y} step={step} finish={finishStep(state)}
        path={Array.from({length:finishStep(state)+1},(_,point)=>tokenXY(player.seat,point,index))}
        color={palette[player.seat]} index={index} name={player.name} legal={legal} onMove={()=>onToken?.(index)}/>;
    }))}
  </svg>;
}
