'use client';

import { useEffect, useRef, useState } from 'react';
import { Sticker, X } from 'lucide-react';
import { STICKER_PACKS, STICKERS, type ReceivedSticker, type StickerId } from '@/lib/game-stickers';

export function StickerPicker({name,onPick,onClose}: {
  name:string;
  onPick:(sticker:StickerId)=>void;
  onClose:(restoreFocus:boolean)=>void;
}) {
  const [pack,setPack]=useState(0);
  const pickerRef=useRef<HTMLElement>(null);
  const firstPack=useRef<HTMLButtonElement>(null);

  useEffect(()=>{firstPack.current?.focus({preventScroll:true});},[]);
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{
      const target=event.target;
      if(target instanceof Element&&!pickerRef.current?.contains(target)&&!target.closest('.arena-seat__sticker'))onClose(false);
    };
    const escape=(event:KeyboardEvent)=>{
      if(event.key==='Escape'&&!document.querySelector('dialog[open]'))onClose(true);
    };
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
    };
  },[onClose]);

  return <aside id="match-sticker-picker" className="sticker-picker" ref={pickerRef} aria-label="Sticker picker">
    <header className="sticker-picker__heading">
      <Sticker size={16} aria-hidden="true"/>
      <div><strong>Sticker for {name}</strong><small>Only they’ll see it</small></div>
      <button type="button" onClick={()=>onClose(true)} aria-label="Close stickers"><X size={18}/></button>
    </header>
    <div className="sticker-picker__packs" role="group" aria-label="Sticker packs">
      {STICKER_PACKS.map(({title},index)=><button type="button" ref={index===0?firstPack:undefined} aria-pressed={pack===index} key={title} onClick={()=>setPack(index)}>{title}</button>)}
    </div>
    <div className="sticker-picker__grid" role="group" aria-label={`${STICKER_PACKS[pack].title} stickers`}>
      {STICKER_PACKS[pack].stickers.map(sticker=><button key={sticker.id} type="button" aria-label={`Send ${sticker.label}`} title={sticker.label} onClick={()=>onPick(sticker.id)}>
        <span data-motion={sticker.motion} aria-hidden="true">{sticker.glyph}</span>
      </button>)}
    </div>
  </aside>;
}

export function StickerNotice({event,sender}:{event:ReceivedSticker;sender:string}) {
  const sticker=STICKERS.find(item=>item.id===event.sticker);
  if(!sticker)return null;
  return <div className="sticker-notice" role="status">
    <span className="sticker-notice__glyph" data-motion={sticker.motion} aria-hidden="true">{sticker.glyph}</span>
    <div><strong>{sticker.label}</strong><small>From {sender}</small></div>
  </div>;
}
