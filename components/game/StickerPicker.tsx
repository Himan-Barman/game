'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { STICKER_PICKER_ITEMS, STICKERS, type ReceivedSticker, type StickerId } from '@/lib/game-stickers';

function StickerArtwork({asset,lazy=false}:{asset:string;lazy?:boolean}) {
  const file=`/stickers/noto/${asset}`;
  return <picture aria-hidden="true">
    <source media="(prefers-reduced-motion: reduce)" srcSet={`${file}-still.webp`}/>
    <img src={`${file}.webp`} alt="" width={72} height={72} loading={lazy?'lazy':undefined} decoding="async" draggable={false}/>
  </picture>;
}

export function StickerPicker({name,onPick,onClose}: {
  name:string;
  onPick:(sticker:StickerId)=>void;
  onClose:(restoreFocus:boolean)=>void;
}) {
  const pickerRef=useRef<HTMLElement>(null);
  const firstSticker=useRef<HTMLButtonElement>(null);

  useEffect(()=>{firstSticker.current?.focus({preventScroll:true});},[]);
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

  return <aside id="match-sticker-picker" className="sticker-picker" ref={pickerRef} aria-label={`Stickers for ${name}`}>
    <header className="sticker-picker__heading">
      <button type="button" onClick={()=>onClose(true)} aria-label="Close stickers"><X size={18}/></button>
    </header>
    <div className="sticker-picker__grid" role="group" aria-label="Animated stickers">
      {STICKER_PICKER_ITEMS.map((sticker,index)=><button key={sticker.id} type="button" ref={index===0?firstSticker:undefined} aria-label={`Send ${sticker.label}`} onClick={()=>onPick(sticker.id)}>
        <StickerArtwork asset={sticker.asset} lazy/>
      </button>)}
    </div>
  </aside>;
}

export function SeatSticker({stickerId,sender}:{stickerId:ReceivedSticker['sticker'];sender:string}) {
  const sticker=STICKERS.find(item=>item.id===stickerId);
  if(!sticker)return null;
  return <span className="arena-seat__incoming-sticker" role="status">
    <span className="sr-only">{sender} sent {sticker.label}</span>
    <StickerArtwork asset={sticker.asset}/>
  </span>;
}
