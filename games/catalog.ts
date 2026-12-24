export type GameDefinition = {id:string;artwork:'ludo'|'chess'|'carrom';name:string;href:string;players:readonly number[];description:string;rules:string};
export const games:readonly GameDefinition[]=[{
  id:'ludo',artwork:'ludo',name:'Ludo',href:'/play/ludo',players:[2,3,4,5,6],
  description:'Four tokens. One way home. Play locally, against the computer, or together online.',
  rules:'/rules',
}];
