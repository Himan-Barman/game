let context: AudioContext | undefined;
function soundEnabled() {
  try { return localStorage.getItem('broplay-sound') !== 'false'; } catch { return true; }
}
export function unlockGameAudio() {
  if (!soundEnabled()) return;
  try { context ??= new AudioContext();void context.resume().catch(() => {}); } catch { /* Audio is optional. */ }
}
/** A short, filtered impact with a wooden table resonance. No audio asset requests. */
export function diceImpact(strength: number) {
  if(!context || context.state!=='running' || !soundEnabled()) return;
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

/** A slowing rattle timed to the cube's bounces, cancelled on unmount or mute. */
export function diceRollSound(duration: number) {
  const beats = [0, .10, .23, .39, .58, .79];
  const timers = beats.map((beat, index) => window.setTimeout(() => diceImpact(.8 - index * .085), beat * duration));
  return () => timers.forEach(timer => window.clearTimeout(timer));
}

export function tokenStepSound() {
  if (!context || context.state !== 'running' || !soundEnabled()) return;
  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(680, now);
  oscillator.frequency.exponentialRampToValueAtTime(360, now + .045);
  gain.gain.setValueAtTime(.035, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + .055);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + .06);
  oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
}
