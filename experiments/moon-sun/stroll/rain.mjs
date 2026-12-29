import { createFrame, createFx, clearFrame } from '../../../packages/plugin-pixelfx/vendor/src/core/fx.js';
import * as rain from '../../../packages/plugin-pixelfx/vendor/src/fx/weather/rain.js';

// Retain airborne strokes only. Ground contacts use the projected pool and stone masks.
const [x,y] = rain.meta.origin;
const fx = createFx(rain,{ x, y, seed: 117, density: 1.92 });
const frame = createFrame(x*2,y-14);
const atlas = Buffer.alloc(128 * frame.color.length);
for (let i=0; i<128; i++) {
  fx.draw(clearFrame(frame),'front');
  const offset = i*frame.color.length;
  for(let j=0; j<frame.color.length; j++) atlas[offset+j] = (frame.color[j] & 255) >> 1;
  fx.update(rain.meta.duration/128);
}
process.stdout.write(atlas);
