import { expect, it } from 'vitest';
import { findReceipt, rememberAction, type ActionReceipt } from './action-receipts';
it('scopes deduplication to the player and original request, and keeps the committed version',()=>{
  const request={type:'roll' as const,version:4,actionId:'same-id'};
  const receipts=rememberAction([],'a',request,5);
  expect(findReceipt(receipts,'a',request)?.committedVersion).toBe(5);
  expect(findReceipt(receipts,'b',request)).toBeUndefined();
  expect(()=>findReceipt(receipts,'a',{...request,version:6})).toThrow('different action');
  expect(()=>findReceipt(receipts,'a',{...request,type:'move',token:0})).toThrow('different action');
});
it('bounds receipt history so long matches cannot grow it indefinitely',()=>{
  let receipts:ActionReceipt[]=[];
  for(let i=0;i<1000;i++) receipts=rememberAction(receipts,'a',{type:'roll',version:i,actionId:String(i)},i+1);
  expect(receipts).toHaveLength(256);expect(receipts[0].committedVersion).toBe(745);
});
