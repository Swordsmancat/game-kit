import type { Season } from './core/garden';

let ctx:AudioContext | undefined, bus:GainNode, muted=false, last=0;
export function wake() {
  if (!ctx) {
    ctx=new AudioContext(); bus=ctx.createGain(); bus.connect(ctx.destination);
    const delay=ctx.createDelay();delay.delayTime.value=.21;
    const wash=ctx.createGain();wash.gain.value=.23;
    bus.connect(delay).connect(wash).connect(ctx.destination);
  }
  if(ctx.state==='suspended') void ctx.resume();
}
export function mute() {
  muted=!muted;
  bus.gain.setTargetAtTime(muted?0:1,ctx!.currentTime,.01);
  if (!muted) bell(660);
  return muted;
}
export function bell(hz:number,wait=0,vol=.09,sustain=1.18) {
  if(!ctx||muted)return;
  const t=ctx.currentTime+wait;
  for(const [ratio,level,length] of [[1,1,1],[2.01,.26,.52],[3.98,.09,.19]] as const) {
    const o=ctx.createOscillator(),g=ctx.createGain();
    o.frequency.setValueAtTime(hz*ratio,t);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level*vol,t+.012);
    g.gain.exponentialRampToValueAtTime(.0001,t+length*sustain);
    o.connect(g).connect(bus);o.start(t);o.stop(t+length*sustain+.04);
  }
}
const scale=[220,247,294,330,370,440,494,587,659,740,880,988,1175];
export function brushNote(season:Season,y:number,force=false) {
  const time=performance.now();
  if(!force && time-last<145)return;
  last=time;bell(scale[Math.max(0,Math.round((468-y)/52))+season]!,0,force?.088:.048);
}
