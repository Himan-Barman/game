let context: AudioContext | undefined;
export function unlockGameAudio() {
  if(localStorage.getItem('broplay-sound')==='false') return;
  try { context ??= new AudioContext();void context.resume(); } catch { /* Audio is optional. */ }
}
/** A short, filtered impact with a wooden table resonance. No audio asset requests. */
export function diceImpact(strength: number) {
  if(!context || context.state!=='running' || localStorage.getItem('broplay-sound')==='false') return;
  const now=context.currentTime;
  const length=Math.floor(context.sampleRate*.065);
  const buffer=context.createBuffer(1,length,context.sampleRate);
  const data=buffer.getChannelData(0);
  for(let index=0;index<length;index++) data[index]=(Math.random()*2-1)*Math.exp(-index/(length*.15));
  const source=context.createBufferSource();source.buffer=buffer;
  const filter=context.createBiquadFilter();filter.type='lowpass';filter.frequency.value=2400;
  const gain=context.createGain();gain.gain.value=Math.min(.24,strength*.2);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(now);source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
}
