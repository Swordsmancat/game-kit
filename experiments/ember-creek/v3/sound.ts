import { random, stream as creekX, width } from '../scene';

type Point = {x:number;y:number;z:number};
interface SoundFrame {
  time:number; elapsed:number; paused:boolean; moving:boolean;
  stride:number; sit:number; contacts:number; foot:Point;
  fireLevel:number; camp:{flame:Point}; rain:number;
}

// Clusters of air bubbles caught between stones. Small bubbles rise in pitch
// and die faster. Two stretches of this bed run at different rates and offsets.
function brook(context:AudioContext,rand:()=>number) {
  const rate=24000, buffer=context.createBuffer(1,rate*7,rate);
  const samples=buffer.getChannelData(0);
  for(let start=0;start<samples.length;start+=Math.floor(rate*(.025+rand()*.11))) {
    const count=5+Math.floor(15*rand());
    for(let i=0;i<count;i++) {
      const f=310+rand()**2*2850, decay=.004+4/f;
      const volume=(.03+.29*rand()**2)*Math.sqrt(600/f);
      const offset=start+Math.floor(rand()*rate*.085);
      const length=Math.ceil(5*decay*rate), fall=Math.exp(-1/(decay*rate));
      let phase=0, amplitude=volume;
      for(let j=0;j<length;j++) {
        const index=(offset+j)%samples.length;
        samples[index]=samples[index]!+amplitude*Math.sin(phase);
        phase+=2*Math.PI*f/rate*(1+.28*j/length);
        amplitude*=fall;
      }
    }
  }
  return buffer;
}

function fade(gain:AudioParam,now:number,value:number,seconds:number) {
  const current=gain.value;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(current,now);
  gain.linearRampToValueAtTime(value,now+seconds);
}

class Mix {
  readonly recording:MediaStreamAudioDestinationNode;
  private readonly master:GainNode;
  private readonly water:StereoPannerNode;
  private readonly waterLevel:GainNode;
  private readonly fire:StereoPannerNode;
  private readonly noise:AudioBuffer;
  private readonly rand=random(312895);
  private readonly rush:AudioParam;
  private readonly foam:AudioParam;
  private readonly wind:AudioParam;
  private readonly grass:AudioParam;
  private readonly rain:AudioParam;
  private readonly coals:AudioParam;
  private readonly hiss:AudioParam;
  private accents?:GainNode;
  private time=-1;
  private step=0;
  private contacts=0;
  private sit=0;
  private nextMix=0;
  private nextCrack=0;
  private nextRustle=0;

  constructor(readonly context:AudioContext) {
    this.recording=context.createMediaStreamDestination();
    this.master=context.createGain();
    this.master.gain.value=0;
    this.master.connect(context.destination);
    this.master.connect(this.recording);
    this.water=context.createStereoPanner();
    this.fire=context.createStereoPanner();
    this.waterLevel=context.createGain();
    this.waterLevel.gain.value=0;
    this.water.connect(this.waterLevel).connect(this.master);
    this.fire.connect(this.master);

    this.noise=context.createBuffer(1,24000*4,24000);
    const samples=this.noise.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=2*this.rand()-1;
    const bubbles=brook(context,this.rand);
    this.rush=this.bed(this.water,this.noise,.86,-.33,470);
    this.foam=this.bed(this.water,this.noise,1.04,.47,1980);
    this.bed(this.water,bubbles,.81,.3).value=.102;
    this.bed(this.water,bubbles,1.07,-.54).value=.076;
    this.wind=this.bed(this.master,this.noise,.67,-.28,185);
    this.grass=this.bed(this.master,this.noise,.94,.53,3490);
    this.rain=this.bed(this.master,this.noise,1.09,-.13,4850);
    this.coals=this.bed(this.fire,this.noise,.73,0,136);
    this.hiss=this.bed(this.fire,this.noise,.92,.16,2500);
  }

  private band(input:AudioNode,hz:number,q:number) {
    const band=this.context.createBiquadFilter();
    band.type='bandpass'; band.frequency.value=hz; band.Q.value=q;
    return input.connect(band);
  }

  private bed(output:AudioNode,buffer:AudioBuffer,rate:number,pan:number,hz?:number) {
    const source=this.context.createBufferSource(), gain=this.context.createGain();
    source.buffer=buffer; source.loop=true; source.playbackRate.value=rate;
    const stereo=this.context.createStereoPanner(); stereo.pan.value=pan;
    gain.gain.value=0;
    (hz?this.band(source,hz,.94):source).connect(gain).connect(stereo).connect(output);
    source.start(0,this.rand()*buffer.duration);
    return gain.gain;
  }

  private envelope(when:number,attack:number,length:number,volume:number,pan:number) {
    const gain=this.context.createGain(), stereo=this.context.createStereoPanner();
    stereo.pan.value=pan;
    gain.gain.setValueAtTime(0,when);
    gain.gain.linearRampToValueAtTime(volume,when+attack);
    gain.gain.exponentialRampToValueAtTime(volume*.001,when+length);
    gain.connect(stereo).connect(this.accents!);
    return gain;
  }

  private brush(when:number,hz:number,q:number,volume:number,attack:number,length:number,pan:number) {
    const source=this.context.createBufferSource();
    source.buffer=this.noise;
    this.band(source,hz,q).connect(this.envelope(when,attack,length,volume,pan));
    source.start(when,this.rand()*(this.noise.duration-length),length);
  }

  private bubble(when:number,hz:number,volume:number,pan:number) {
    const drop=this.context.createOscillator();
    const length=.034+36/hz;
    drop.frequency.setValueAtTime(hz,when);
    drop.frequency.exponentialRampToValueAtTime(hz*1.43,when+length*.57);
    drop.connect(this.envelope(when,.002,length,volume,pan));
    drop.start(when); drop.stop(when+length);
  }

  private footfall(now:number,wet:boolean,step:number) {
    const pan=step%2?-.1:.1, weight=.82+this.rand()*.32;
    this.brush(now,143*weight,1.3,wet?.47:.89,.008,.21,pan);
    if(wet) {
      this.brush(now,670*weight,.92,.36,.012,.28,pan);
      this.brush(now+.019,2800,1.3,.153,.04,.32,pan);
      for(let i=0;i<6;i++) {
        this.bubble(now+this.rand()*.118,330+this.rand()**2*1840,.018+.031*this.rand(),pan);
      }
    } else {
      this.brush(now+.009,510*weight,1.05,.28,.016,.16,pan);
      this.brush(now+.032,2250*weight,1.22,.108,.021,.24,pan);
      for(let i=0;i<3;i++) this.brush(now+this.rand()*.079,1300+this.rand()*2500,2,.095,.002,.04,pan);
    }
  }

  private movement(a:SoundFrame,step:number,now:number) {
    const wet=a.contacts>this.contacts;
    if(wet && step===this.step) {
      // The settled boot breaks the surface once, without the weight of a step.
      this.brush(now,1510,1.4,.105,.006,.16,-.2);
      this.bubble(now+.007,610,.128,-.2);
      this.bubble(now+.039,1390,.042,-.22);
    } else if(step>this.step && (a.moving || wet)) this.footfall(now,wet,step);

    const lower=this.sit<.19 && a.sit>=.19;
    const rise=this.sit>.8 && a.sit<=.8;
    if(lower || rise) {
      this.brush(now,rise?930:730,1.08,.132,.091,.51,.09);
      this.brush(now+.061,2430,1.24,.055,.078,.38,-.1);
    }
    if(this.sit<.71 && a.sit>=.71) this.brush(now,208,1,.46,.032,.25,0);
  }

  private ambience(a:SoundFrame,now:number) {
    const t=a.time, {x,z}=a.foot, flame=a.camp.flame;
    const across=creekX(z)-x, bank=Math.max(0,Math.abs(across)-width(z));
    const near=1/(1+.67*bank+.14*bank*bank);
    const dx=flame.x-x, dz=flame.z-z;
    const heat=a.fireLevel/(1+.53*(dx*dx+dz*dz));
    const gust=.48+.27*Math.sin(.83*t)+.16*Math.sin(1.91*t+.5)+.09*Math.sin(3.6*t);
    const flicker=.81+.11*Math.sin(7.6*t)+.08*Math.sin(13.1*t);
    const focus=1-.26*a.sit*near;
    this.water.pan.setTargetAtTime(.51*Math.tanh(across*.62),now,.12);
    this.fire.pan.setTargetAtTime(.55*Math.tanh(dx),now,.1);
    this.waterLevel.gain.setTargetAtTime(near*focus,now,.09);
    this.rush.setTargetAtTime(.15+.025*Math.sin(2.2*t),now,.09);
    this.foam.setTargetAtTime((.063+.012*Math.sin(3.3*t+1))*near,now,.09);
    this.wind.setTargetAtTime(.055+.103*gust,now,.18);
    this.grass.setTargetAtTime(.005+.034*gust*gust,now,.14);
    this.rain.setTargetAtTime(.087*a.rain,now,.14);
    this.coals.setTargetAtTime(.43*heat*flicker,now,.048);
    this.hiss.setTargetAtTime(.043*heat*flicker,now,.055);

    if(t>=this.nextRustle) {
      this.nextRustle=t+1.1+this.rand()*3.2;
      const side=this.rand()*1.5-.75;
      this.brush(now,2650+this.rand()*1250,1.36,.018+.041*gust,.116,.69,side);
      this.brush(now+.132,1940,1.1,.028,.082,.41,side*.78);
    }
    if(heat>.045 && t>=this.nextCrack) {
      this.nextCrack=t+.06+this.rand()**2*.62;
      const volume=heat*(.09+.44*this.rand()**3), pan=.55*Math.tanh(dx)+this.rand()*.17-.085;
      this.brush(now,970+this.rand()*2690,1.5,volume,.001,.044,pan);
      if(this.rand()<.46) {
        this.brush(now,360+this.rand()*190,1.3,volume*.94,.003,.088,pan);
        this.brush(now+.018+this.rand()*.04,3840,1.1,volume*.42,.001,.027,pan);
      }
    }
  }

  update(a:SoundFrame) {
    if(a.paused || this.context.state!=='running') {this.quiet();return;}
    const now=this.context.currentTime, step=Math.floor(a.stride/Math.PI);
    if(a.time<this.time || step<this.step || a.contacts<this.contacts) this.quiet();
    if(!this.accents) {
      this.accents=this.context.createGain();
      this.accents.connect(this.master);
      this.nextMix=a.time; this.nextRustle=a.time+.65; this.nextCrack=a.time+.08;
      fade(this.master.gain,now,1,.085);
    } else this.movement(a,step,now);
    if(a.time>=this.nextMix) {
      this.ambience(a,now);
      this.nextMix=a.time+1/30;
    }
    this.time=a.time; this.step=step; this.contacts=a.contacts; this.sit=a.sit;
  }

  quiet() {
    if(!this.accents) return;
    const now=this.context.currentTime;
    // Leave short, already scheduled tails on a silent bus across a quick restart.
    fade(this.accents.gain,now,0,.018);
    this.accents=undefined;
    fade(this.master.gain,now,0,.032);
    this.time=-1;
  }
}

export class Soundscape {
  private mix?:Mix;
  private active=false;
  get enabled(){return this.active;}
  get stream():MediaStream|undefined {return this.mix?.recording.stream;}

  async enable():Promise<void> {
    const context=this.mix?.context??new AudioContext();
    const ready=context.resume();
    this.mix??=new Mix(context);
    this.active=true;
    try {await ready;}
    catch(error) {
      if(this.mix?.context===context) this.mute();
      throw error;
    }
  }

  mute():void {
    this.active=false;
    this.mix?.quiet();
  }

  update(a:SoundFrame):void {
    if(this.active) this.mix?.update(a);
  }

  dispose():void {
    const mix=this.mix;
    if(!mix) return;
    this.mute();
    this.mix=undefined;
    setTimeout(()=>{
      for(const track of mix.recording.stream.getTracks()) track.stop();
      void mix.context.close();
    },50);
  }
}
