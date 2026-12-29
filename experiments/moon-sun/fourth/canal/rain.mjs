// Sample only the falling foreground of PixelFX's bundled MIT weather/rain.
// Its horizontal floor doesn't match this quay. Contacts are drawn on the scene receivers.
import { createFrame, createFx } from '../../../../packages/plugin-pixelfx/vendor/src/core/fx.js';
import * as rain from '../../../../packages/plugin-pixelfx/vendor/src/fx/weather/rain.js';

const [width, height] = process.argv.slice(2).map(Number);
const frame = createFrame(width, height);
const [cx, cy] = rain.meta.origin;
const [w] = rain.meta.size;
let seed = 102;
for (let y = -54; y < height; y += cy - 14) {
  for (let x = -Math.abs(y % 107); x < width; x += w) {
    const fx = createFx(rain, { x: x + cx, y: y + cy, density: 2.35, seed: ++seed });
    fx.update(1.85);
    // Trim the preset's ground at each placement, including the splash crowns.
    const slice = createFrame(w, cy - 14, x, y);
    fx.draw(slice, 'front');
    const left = Math.max(0, -x);
    const right = Math.min(w, width - x);
    for (let v = Math.max(0, -y); v < Math.min(slice.h, height - y); v++) {
      const start = v * w;
      frame.color.set(slice.color.subarray(start + left, start + right), (y + v) * width + x + left);
    }
  }
}
process.stdout.write(Buffer.from(frame.color.buffer));
