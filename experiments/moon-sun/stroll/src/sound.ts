import type { Walk } from './core/walk';

// Opt-in sound. Outdoors the low-pass cutoff follows the same shelter as the drops.
export class Sound {
  private ctx?:AudioContext;
  private rain?:GainNode;
  private filter?:BiquadFilterNode;
  private last=-1;
  private bells=0;
  private off=0;
  private crossing=false;
  enabled=false;
  toggle(){
    if(!this.ctx){
      const c=this.ctx=new AudioContext();
      const buf=c.createBuffer(1,c.sampleRate*3,c.sampleRate);
      const a=buf.getChannelData(0);
      let seed=694;
      for(let i=0;i<a.length;i++) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;a[i]=seed/2147483648-1;
      }
      const noise=c.createBufferSource();noise.buffer=buf;noise.loop=true;
      this.rain=c.createGain();this.rain.gain.value=0;
      this.filter=c.createBiquadFilter();this.filter.type='lowpass';
      noise.connect(this.filter).connect(this.rain).connect(c.destination);noise.start();
    }
    this.enabled=!this.enabled;
    if(this.enabled){void this.ctx.resume();this.tone(659,.43,.07);}
    else void this.ctx.suspend();
  }
  private tone(freq:number,duration:number,power:number,delay=0){
    const c=this.ctx!,o=c.createOscillator(),a=c.createGain(),start=c.currentTime+delay;
    o.frequency.value=freq;a.gain.value=0;
    a.gain.setValueAtTime(0,start);a.gain.linearRampToValueAtTime(power,start+.008);
    a.gain.exponentialRampToValueAtTime(.0001,start+duration);
    o.connect(a).connect(c.destination);o.start(start);o.stop(start+duration+.01);
  }
  update(g:Walk){
    if(this.enabled){
      const now=this.ctx!.currentTime;
      this.rain!.gain.setTargetAtTime(g.sky==='rain'||g.sky==='night'?g.room?.026:g.covered?.047:.073:0,now,.16);
      this.filter!.frequency.setTargetAtTime(g.room?410:g.covered?960:4300,now,.14);
      if(g.steps!==this.last&&g.moving){this.tone(g.steps%2?129:107,.078,.075);if(g.wet)this.tone(573,.052,.023,.016);}
      if(g.off!==this.off) this.tone(932,.38,.052);
      if(!!g.crossing&&!this.crossing) {this.tone(88,.31,.11);this.tone(236,.16,.047,.068);}
      if(this.bells!==g.rings) for(const [i,r] of [1,2.01,2.59,3.96,5.08].entries())this.tone(293.66*r,3.65-i*.51,.12/(i+1));
    }
    this.bells=g.rings;this.last=g.steps;this.off=g.off;this.crossing=!!g.crossing;
  }
}
