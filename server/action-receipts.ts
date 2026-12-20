export type ActionRequest = { actionId:string; version:number } & ({type:'roll'} | {type:'move';token:number});
export type ActionReceipt = { playerId:string; request:ActionRequest; committedVersion:number };
export function findReceipt(receipts: readonly ActionReceipt[], playerId:string, request:ActionRequest) {
  const receipt = receipts.find(item => item.playerId === playerId && item.request.actionId === request.actionId);
  if (receipt && (receipt.request.version !== request.version || receipt.request.type !== request.type
    || (receipt.request.type === 'move' && request.type === 'move' && receipt.request.token !== request.token))) {
    throw new Error('This action ID was already used for a different action');
  }
  return receipt;
}
export function rememberAction(receipts: readonly ActionReceipt[], playerId:string, request:ActionRequest, committedVersion:number): ActionReceipt[] {
  return [...receipts, {playerId,request,committedVersion}].slice(-256);
}
