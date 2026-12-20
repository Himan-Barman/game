'use client';
import { useEffect, useRef, useState } from 'react';

type Props={x:number;y:number;step:number;finish:number;path:[number,number][];color:string;index:number;name:string;legal:boolean;onMove?:()=>void};
export function AnimatedToken({x,y,step,finish,path,color,index,name,legal,onMove}:Props) {
  const [position,setPosition]=useState<[number,number]>([x,y]);
  const [effect,setEffect]=useState('');
  const previous=useRef(step);
  useEffect(()=>{
    const old=previous.current;previous.current=step;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches || old===step) {setPosition([x,y]);return;}
    const timers:number[]=[];
    if(step>old && old>=0) {
      for(let next=old+1;next<=step;next++) timers.push(window.setTimeout(()=>setPosition(path[next]),(next-old-1)*75));
    } else setPosition([x,y]);
    setEffect(step===-1 && old>=0?'token-captured':step===finish?'token-home':'');
    timers.push(window.setTimeout(()=>setEffect(''),800));
    return ()=>timers.forEach(window.clearTimeout);
  },[step,x,y,finish]);
  return <g style={{transform:`translate(${position[0]}px, ${position[1]}px)`}} className={`game-token ${legal?'legal-token':''} ${effect}`}
    onClick={legal?onMove:undefined} role={legal?'button':undefined} aria-label={legal?`Move ${name} token ${index+1}`:undefined} tabIndex={legal?0:undefined}
    onKeyDown={legal?event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onMove?.();}}:undefined}>
    {legal && <circle r="24" fill="#fff" opacity=".72"/>}
    {effect && <circle className="token-effect-ring" r="22" fill="none" stroke={effect==='token-home'?'#f4c978':'#fff'} strokeWidth="3"/>}
    <ellipse cy="17" rx="17" ry="6" fill="#1e2430" opacity=".3"/>
    <path d="M0 -18 C-7 -18 -11 -13 -11 -7 C-11 -2 -8 1 -7 3 C-8 7 -15 10 -15 14 C-15 19 -8 21 0 21 C8 21 15 19 15 14 C15 10 8 7 7 3 C8 1 11 -2 11 -7 C11 -13 7 -18 0 -18 Z" fill={color} stroke="#fffaf0" strokeWidth="2.7" strokeLinejoin="round"/>
    <path d="M-7 -5 C-6 -11 -3 -13 0 -13" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round"/>
    <ellipse cy="13" rx="12" ry="3" fill="#111725" opacity=".18"/>
    <text y="6" textAnchor="middle" fontSize="11" fontWeight="900" fill="#fff" paintOrder="stroke" stroke="#111725" strokeOpacity=".3" strokeWidth="2">{index+1}</text>
  </g>;
}
