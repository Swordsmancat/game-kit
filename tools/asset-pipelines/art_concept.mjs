// Private bridge. The Python caller supplies a bounded RGBA crop and a fresh working directory.
import { readFileSync, writeFileSync } from 'node:fs';
import P from './vendor/codixel/core/pixel.js';

const { palette, sizes } = JSON.parse(readFileSync(0, 'utf8'));
const full = P.load('crop.png');
// With a fixed palette and no dithering each pixel maps independently. Bound Codixel's
// unique-color tables on photographic input, then pool from the entire indexed crop.
const rows = Math.max(1, Math.floor(262144 / full.w));
for (let y = 0; y < full.h; y += rows) {
  const h = Math.min(rows, full.h - y);
  const strip = h === full.h ? full : P.crop(full, 0, y, full.w, h);
  const { buf } = P.quantize(strip, palette.length, { palette });
  full.px.set(buf.px, y * full.w);
}

// Emit exact PNG indices, including a separate transparent slot even for black ink.
const slots = new Map();
const indices = new Uint8Array(full.px.length);
for (let i = 0; i < full.px.length; i++) {
  const color = full.px[i];
  if (!slots.has(color)) slots.set(color, slots.size);
  if (slots.size > 256) break;
  indices[i] = slots.get(color);
}
// All 256 inks plus transparency cannot fit in PLTE. Keep exact RGBA in this case.
if (slots.size > 256) {
  P.save(full, 'indexed.png');
  process.stdout.write(JSON.stringify({ mode: 'RGBA' }));
} else {
  writeFileSync('indexed.bin', indices);
  process.stdout.write(JSON.stringify({ mode: 'P', rgb: Array.from(slots.keys(), P.unpack).flat(), transparent: slots.get(0) }));
}
for (const [i, [w, h]] of sizes.entries()) {
  P.save(P.resize(full, w, h, { mode: true }), `mode-${i}.png`);
}
