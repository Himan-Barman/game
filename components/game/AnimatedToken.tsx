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
    <circle cy="3" r="16" fill="#293548" opacity=".4"/>
    <circle r="16" fill={color} stroke="#fff" strokeWidth="3"/>
    <circle cx="-5" cy="-5" r="4" fill="#fff" opacity=".75"/>
    <text y="5" textAnchor="middle" fontSize="12" fontWeight="800" fill="#182334">{index+1}</text>
  </g>;
}
