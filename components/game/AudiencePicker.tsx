'use client';

import type { Room } from '@/lib/game-types';

export function AudiencePicker({room,playerId,label,value,onChange}:{room:Room;playerId?:string;label:string;value:string[]|null;onChange:(ids:string[]|null)=>void}) {
  const people=room.members.filter(member=>!member.bot && member.id!==playerId);
  return <fieldset className="audience-picker"><legend>{label}</legend><div className="audience-picker__choices">
    <button type="button" className={value===null?'is-selected':''} aria-pressed={value===null} onClick={()=>onChange(null)}>Everyone</button>
    {people.map(person=><button type="button" key={person.id} className={value?.includes(person.id)?'is-selected':''} aria-pressed={Boolean(value?.includes(person.id))} onClick={()=>onChange(value===null?[person.id]:value.includes(person.id)?value.filter(id=>id!==person.id):[...value,person.id])}>{person.name}</button>)}
  </div></fieldset>;
}
