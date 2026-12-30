import { DataTexture, NearestFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { random, type Site } from './scene';

// Atlas coordinates start in the lower left, just like the UVs on the boughs.
function atlas(site: Site, width: number, height: number) {
  const pixels = new Uint8Array(width * height * 4);
  const texture = new DataTexture(pixels, width, height);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = texture.minFilter = NearestFilter;
  texture.wrapS = RepeatWrapping;
  texture.needsUpdate = true;
  site.textures.add(texture);
  function dot(x: number, y: number, color: number) {
    const i = (y * width + (x & (width - 1))) * 4;
    pixels[i] = color >> 16;
    pixels[i + 1] = color >> 8;
    pixels[i + 2] = color;
    pixels[i + 3] = 255;
  }
  return { texture, dot };
}

export function barkMap(site: Site) {
  const { texture, dot } = atlas(site, 128, 512);
  const rand = random(71204);
  const roll = (n: number) => Math.floor(rand() * n);
  // Carve long plates first. The lighter lip is interrupted where the bark splits.
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 128; x++) {
      dot(x, y, 0x885848);
      dot(x, y + 256, 0xd8ceac);
    }
  }
  const plates = [0x754c42, 0x95684e, 0x805243, 0x674440, 0x9a6850];
  for (let i = 0; i < 520; i++) {
    let x = roll(128);
    const y = roll(256), length = 9 + roll(56), width = 2 + roll(7);
    const tone = plates[roll(plates.length)]!;
    for (let j = 0; j < length; j++) {
      if (rand() < .18) x += rand() < .5 ? 1 : -1;
      const w = Math.ceil(width * Math.min(1, (j + 1) / 7, (length - j) / 11));
      for (let k = 0; k < w; k++) {
        dot(x + k, (y + j) & 255, k === 0 ? 0x593940 : k === 1 && j < length * .55 ? 0xad7654 : tone);
      }
    }
  }
  // Birch paper curls across the grain, with dark lenticels in uneven groups.
  for (let i = 0; i < 560; i++) {
    const x = roll(128), y = roll(256), w = 3 + roll(20);
    const dark = rand() < .26;
    const color = dark ? 0x655154 : rand() < .53 ? 0xbaa98e : 0xefe0bf;
    const h = 1 + roll(dark ? 4 : 8);
    for (let j = 0; j < h; j++) {
      const offset = roll(3);
      for (let k = offset; k < w - j; k++) {
        dot(x + k, 256 + ((y + j) & 255), dark && k < w * .45 && j === 0 ? 0x493b43 : color);
      }
    }
  }
  // Pool lichen around the flutes of the root collar, with small outlying colonies.
  for (let i = 0; i < 400; i++) {
    let x = roll(128);
    const h = 3 + Math.floor((1 + Math.sin(x * Math.PI / 16) * .62) * rand() * 27);
    const y = rand() < .13 ? 8 + roll(60) : 0;
    const w = 2 + roll(7);
    const green = rand() < .52 ? 0x657638 : 0x506338;
    for (let j = 0; j < h; j++) {
      if (rand() < .26) x += rand() < .5 ? 1 : -1;
      const end = w - Math.floor(w * j * j / (h * h)) + roll(2);
      for (let k = 0; k < end; k++) {
        const color = j >= h - 2 && k > 0 ? 0x9da84a : k === 0 ? 0x424f34 : green;
        dot(x + k, y + j, color);
        if (y + j < 14) dot(x + k, 256 + y + j, color);
      }
    }
  }
  return texture;
}

// Eight deciduous sprays, four fir fans and four trailing lichen silhouettes.
export function leafMap(site: Site) {
  const { texture, dot } = atlas(site, 256, 256);
  const rand = random(201092);
  const roll = (n: number) => Math.floor(rand() * n);
  // These ramps modulate a species tint. Each leaf group shares a value plane.
  const ramp = [0x667e89, 0x829994, 0x9bb297, 0xb4c88e, 0xd0db9e, 0xeae9a1, 0xfff7b9];
  for (let tile = 0; tile < 16; tile++) {
    const left = (tile % 4) * 64, bottom = Math.floor(tile / 4) * 64;
    function dab(x: number, y: number, value: number) {
      if (x > 0 && y > 0 && x < 63 && y < 63) dot(left + x, bottom + y, ramp[value]!);
    }
    function blade(x: number, y: number, dx: number, dy: number, width: number, value: number) {
      const n = Math.max(Math.abs(dx), Math.abs(dy), 1);
      for (let j = 0; j <= n; j++) {
        const u = Math.round(x + dx * j / n), v = Math.round(y + dy * j / n);
        const w = j > n * .72 || j === 0 ? 0 : width;
        for (let k = -w; k <= w; k++) {
          if (Math.abs(dx) > Math.abs(dy)) dab(u, v + k, value);
          else dab(u + k, v, value);
        }
      }
    }
    if (tile < 8) {
      // Build the mass from overlapping sprays, leaving a few deep notches between stems.
      const cant = (rand() - .5) * .46;
      for (let i = 0; i < 17; i++) {
        const angle = i * 2.4;
        const span = i < 10 ? .67 + rand() * .37 : rand() * .62;
        const x = Math.round(32 + 23 * Math.cos(angle) * span);
        const y = Math.round(32 + 20 * Math.sin(angle) * span + (x - 32) * cant);
        const value = Math.max(1, Math.min(4, Math.floor(y / 18) + roll(2)));
        blade(32, 32, x - 32, y - 32, 2, value - 1);
        for (let j = 0; j < 10; j++) {
          const u = x + roll(15) - 7, v = y + roll(11) - 5;
          const dx = u < x ? -3 - roll(5) : 3 + roll(5);
          const dy = v < y ? -2 - roll(6) : 1 + roll(4);
          blade(x, y, u - x, v - y, 2, value);
          blade(u, v, dx, dy, 1 + roll(2), v < y ? value - 1 : value + 1);
          if (j % 3 === 0) blade(u + 1, v + 2, Math.sign(dx) * 4, 2, 1, value + 2);
        }
      }
    } else if (tile < 12) {
      // Fans grow from the high inner edge down to uneven pendulous tips.
      for (let i = -5; i <= 5; i++) {
        const dx = i * 5 + roll(4) - 2;
        const length = 41 + roll(17) - Math.abs(i) * 4;
        blade(32, 60, dx, -length, 1, 1);
        for (let j = length; j >= 0; j -= 2) {
          const x = Math.round(32 + j * dx / length), y = 60 - j;
          const value = Math.floor(3 - 2 * j / length) + roll(2);
          blade(x, y, -2 - roll(5), -2 - roll(7), 1, value - 1);
          blade(x, y, 2 + roll(5), -2 - roll(6), 1, value);
          if (j % 4 === 0) blade(x, y, 3, -2, 1, value + 1);
        }
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const x = 7 + i * 7, length = i === 3 ? 60 : 8 + roll(39);
        const a = rand() * 6;
        for (let j = 0; j < length; j++) {
          const u = x + Math.round(2 * Math.sin(j / 8 + a));
          dab(u, 62 - j, 1);
          if (rand() < .42) blade(u, 62 - j, (j % 2 ? 1 : -1) * (2 + roll(4)), -2 - roll(4), 1, 2 + roll(4));
        }
      }
    }
  }
  return texture;
}
