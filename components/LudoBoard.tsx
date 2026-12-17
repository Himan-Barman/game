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
      <rect x="1" y="1" width="598" height="598" rx="20" fill="#f5f1e9" />
      {baseOrigins.map(([x,y], seat) => <g key={seat}>
        <rect x={x*C+3} y={y*C+3} width={6*C-6} height={6*C-6} rx="16" fill={palette[seat]} />
        <rect x={(x+1.05)*C} y={(y+1.05)*C} width={3.9*C} height={3.9*C} rx="18" fill="#fff9ed" />
        {[0,1,2,3].map(i => <circle key={i} cx={(x+2+(i%2)*2)*C} cy={(y+2+Math.floor(i/2)*2)*C} r="22" fill={palette[seat]} fillOpacity=".18" />)}
      </g>)}
      {PATH4.map(([x,y], i) => <g key={i}>
        <rect x={x*C+1} y={y*C+1} width={C-2} height={C-2} fill={i % 13 === 0 ? palette[Math.floor(i/13)] : '#fffdf8'} stroke="#d6d1c8" strokeWidth="1.5" />
        {isSafe(state,i) && i % 13 !== 0 && <text x={(x+.5)*C} y={(y+.65)*C} textAnchor="middle" fontSize="23" fill="#9b98a0">✦</text>}
      </g>)}
      {[0,1,2,3].map(seat => Array.from({length:5},(_,i) => {
        const [x,y] = home4(seat,52+i);
        return <rect key={`${seat}-${i}`} x={x*C+1} y={y*C+1} width={C-2} height={C-2} fill={palette[seat]} stroke="#f5f1e9" strokeWidth="1" />;
      }))}
      <path d="M240 240 L300 300 L240 360 Z" fill={palette[1]} /><path d="M240 240 L300 300 L360 240 Z" fill={palette[0]} /><path d="M360 240 L300 300 L360 360 Z" fill={palette[3]} /><path d="M240 360 L300 300 L360 360 Z" fill={palette[2]} />
      <circle cx="300" cy="300" r="16" fill="#fff9ed" /><text x="300" y="306" textAnchor="middle" fontSize="16" fill="#8a67e8">★</text>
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
      <circle cx="300" cy="300" r="49" fill="#f9f5ec" /><text x="300" y="311" textAnchor="middle" fontSize="36" fill="#8a67e8">★</text>
    </>}
    {state.players.flatMap(player => state.tokens[player.id].map((step,index) => {
      const [x,y] = tokenXY(player.seat,step,index);
      const legal = player.id === activePlayerId && valid.includes(index);
      return <g key={`${player.id}-${index}`} onClick={legal ? () => onToken?.(index) : undefined} className={legal ? 'legal-token' : ''} role={legal?'button':undefined} aria-label={legal?`Move ${player.name} token ${index+1}`:undefined} tabIndex={legal?0:undefined} onKeyDown={legal?(e)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onToken?.(index);}}:undefined}>
        {legal && <circle cx={x} cy={y} r="24" fill="#fff" opacity=".72" />}
        <circle cx={x} cy={y+2} r="16" fill="#293548" opacity=".4" />
        <circle cx={x} cy={y} r="16" fill={palette[player.seat]} stroke="#fff" strokeWidth="3" />
        <circle cx={x-5} cy={y-5} r="4" fill="#fff" opacity=".75" />
        <text x={x} y={y+5} textAnchor="middle" fontSize="12" fontWeight="800" fill="#182334">{index+1}</text>
      </g>;
    }))}
  </svg>;
}
