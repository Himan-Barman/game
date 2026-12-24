'use client';
import { useEffect, useRef, useState } from 'react';

type Props={x:number;y:number;step:number;finish:number;scale:number;color:string;index:number;name:string;playerId:string;returning:boolean;duration:number;legal:boolean;onMove?:()=>void};
export function AnimatedToken({x,y,step,finish,scale,color,index,name,playerId,returning,duration,legal,onMove}:Props) {
  const [effect,setEffect]=useState('');
  const previous=useRef(step);
  useEffect(()=>{
    const old=previous.current;previous.current=step;
    if (old === step) return;
    const result = step === -1 && old >= 0 ? 'token-captured' : step === finish ? 'token-home' : 'token-hop';
    setEffect(result);
    if (result) {
      const timer = window.setTimeout(() => setEffect(''), 800);
      return () => window.clearTimeout(timer);
    }
  },[step,finish]);
  return <g style={{transform:`translate(${x}px, ${y}px) scale(${scale})`,'--step-ms':`${duration}ms`,'--token-color':color} as React.CSSProperties} className={`game-token ${legal?'legal-token':''} ${returning?'is-returning':''} ${effect}`}
    data-step={step} data-player-id={playerId} data-token={index}
    onClick={legal?onMove:undefined} role={legal?'button':undefined} aria-label={legal?`Move ${name} token ${index+1}`:undefined} tabIndex={legal?0:undefined}
    onKeyDown={legal?event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onMove?.();}}:undefined}>
    {legal && <><circle className="game-token__halo" r="26" fill="none" stroke="#fffaf0" strokeWidth="4"/><circle className="game-token__target" r="22" fill="#fffaf0" stroke="#172333" strokeWidth="3"/><path className="game-token__pointer" d="M-5 -32 L0 -27 L5 -32" fill="#fffaf0" stroke="#142235" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></>}
    {(effect==='token-home'||effect==='token-captured') && <circle className="token-effect-ring" r="22" fill="none" stroke={effect==='token-home'?'#f4c978':'#fff'} strokeWidth="3"/>}
    <circle r={legal?29:24} fill="transparent"/>
    <ellipse cy="17" rx="17" ry="6" fill="#1e2430" opacity=".3"/>
    <g key={step} className={`game-token__body ${effect==='token-hop'&&!returning?'is-hopping':''}`}>
    <path d="M0 -18 C-7 -18 -11 -13 -11 -7 C-11 -2 -8 1 -7 3 C-8 7 -15 10 -15 14 C-15 19 -8 21 0 21 C8 21 15 19 15 14 C15 10 8 7 7 3 C8 1 11 -2 11 -7 C11 -13 7 -18 0 -18 Z" fill={color} stroke="#fffaf0" strokeWidth="2.7" strokeLinejoin="round"/>
    <path d="M-7 -5 C-6 -11 -3 -13 0 -13" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="3" strokeLinecap="round"/>
    <ellipse cy="13" rx="12" ry="3" fill="#111725" opacity=".18"/>
    </g>
  </g>;
}
