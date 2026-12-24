export const STICKER_PACKS = [
  { title:'Cheers', stickers:[
    { id:'clap', label:'Applause', glyph:'👏', motion:'bounce' },
    { id:'party', label:'Party popper', glyph:'🎉', motion:'rise' },
    { id:'star', label:'Superstar', glyph:'🌟', motion:'spin' },
    { id:'rocket', label:'Take off', glyph:'🚀', motion:'rise' },
    { id:'fire', label:'On fire', glyph:'🔥', motion:'bounce' },
    { id:'sparkle', label:'Sparkles', glyph:'✨', motion:'spin' },
  ] },
  { title:'Ludo', stickers:[
    { id:'dice', label:'Lucky dice', glyph:'🎲', motion:'spin' },
    { id:'clover', label:'Good luck', glyph:'🍀', motion:'rise' },
    { id:'target', label:'Direct hit', glyph:'🎯', motion:'bounce' },
    { id:'shield', label:'Safe square', glyph:'🛡️', motion:'bounce' },
    { id:'trophy', label:'Trophy', glyph:'🏆', motion:'rise' },
    { id:'flag', label:'Home stretch', glyph:'🏁', motion:'wobble' },
  ] },
  { title:'Faces', stickers:[
    { id:'laugh', label:'Big laugh', glyph:'😂', motion:'wobble' },
    { id:'wow', label:'What a move', glyph:'😲', motion:'bounce' },
    { id:'cool', label:'Cool move', glyph:'😎', motion:'rise' },
    { id:'peek', label:'Peeking', glyph:'🫣', motion:'wobble' },
    { id:'think', label:'Thinking', glyph:'🤔', motion:'wobble' },
    { id:'upside', label:'Upside down', glyph:'🙃', motion:'spin' },
  ] },
  { title:'Friends', stickers:[
    { id:'handshake', label:'Good game', glyph:'🤝', motion:'bounce' },
    { id:'highfive', label:'High five', glyph:'🙌', motion:'bounce' },
    { id:'wave', label:'Hello', glyph:'👋', motion:'wobble' },
    { id:'heart', label:'Blue heart', glyph:'💙', motion:'rise' },
    { id:'fist', label:'Fist bump', glyph:'👊', motion:'bounce' },
    { id:'salute', label:'Salute', glyph:'🫡', motion:'rise' },
  ] },
] as const;

type Sticker = (typeof STICKER_PACKS)[number]['stickers'][number];
export const STICKERS = STICKER_PACKS.flatMap<Sticker>(pack=>pack.stickers);
export type StickerId = Sticker['id'];
export type ReceivedSticker = { matchId:string; sequence:number; from:string; sticker:StickerId };
