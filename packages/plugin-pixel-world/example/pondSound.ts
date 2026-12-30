import { createNoiseBuffer, scheduleNoiseBurst, scheduleTone, type SoundContextLike } from '@game-kit/plugin-audio';
import { createFeelBus } from '@game-kit/plugin-feel';
import type { PixelPondContact, PixelView } from '@game-kit/plugin-pixel-world';

export interface PondSound {
  resume(): Promise<void>;
  play(hit: PixelPondContact): void;
  silence(): void;
  dispose(): void;
}

/** Created only by a sound-button gesture. Muting discards every old tail. */
export function createPondSound(view: PixelView): PondSound {
  const context = new AudioContext();
  const synth = context as unknown as SoundContextLike;
  const noise = createNoiseBuffer(synth,.3);
  let output: GainNode | undefined;
  const feel = createFeelBus({port:{
    onFeedback({event,intensity}) {
      if (!output || context.state!=='running') return;
      const {x,z,time} = event.payload!.hit as PixelPondContact;
      const across = (x-view.x)*Math.cos(view.yaw)-(z-view.z)*Math.sin(view.yaw);
      const stereo = context.createStereoPanner();
      stereo.pan.value = Math.max(-.94,Math.min(.94,across*view.pixelsPerMetre/240));
      stereo.connect(output);
      const voice = context.createGain();
      voice.gain.value = intensity;
      voice.connect(stereo);
      // A hollow impact, falling spray and a smaller bubble. The same landing
      // gives the same variation after replay, even when earlier steps were muted.
      const t = context.currentTime, pitch = 1+.13*Math.sin(time*17+x*3-z*5);
      scheduleNoiseBurst(synth,voice,noise,t,.23,'lowpass',1020*pitch,.95,.22);
      scheduleNoiseBurst(synth,voice,noise,t+.023,.19,'bandpass',2620*pitch,1.2,.135);
      scheduleTone(synth,voice,t,0,176*pitch,81,.097,'sine',.092);
      scheduleTone(synth,voice,t,.052,390*pitch,731*pitch,.062,'sine',.032);
    },
  }});
  function silence() {
    output?.disconnect();
    output = undefined;
  }
  return {
    resume() { return context.resume(); },
    play(hit: PixelPondContact) {
      if (!output) {
        output = context.createGain();
        output.connect(context.destination);
      }
      feel.emit({kind:'wade',intensity:hit.strength,payload:{hit}});
    },
    silence,
    dispose() {
      silence();
      void context.close();
    },
  };
}
