import { DataTexture, NearestFilter, SRGBColorSpace } from 'three';
import { random, tags, type Site } from '../scene';

export interface Herb {
  u: number;
  v: number;
  du: number;
  dv: number;
  tag: number;
}

// The small cutouts describe whole sprays. The long strips are individual
// leaves, mapped root to tip over bent geometry. UV origin is the lower left.
export function herbarium(site: Site) {
  const pixels = new Uint8Array(512 * 256 * 4);
  const map = new DataTexture(pixels, 512, 256);
  map.colorSpace = SRGBColorSpace;
  map.minFilter = map.magFilter = NearestFilter;
  map.needsUpdate = true;
  site.textures.add(map);
  const rand = random(67043);
  const roll = (n: number) => Math.floor(rand() * n);
  let tile = 0;
  function paint(w: number, h: number, tag: number = tags.grass) {
    const left = (tile % 8) * 64, bottom = Math.floor(tile++ / 8) * 64;
    const herb: Herb = { u: left / 512, v: bottom / 256, du: w / 512, dv: h / 256, tag };
    function dab(x: number, y: number, c: number, width = 1, height = 1) {
      x = Math.round(x); y = Math.round(y);
      for (let j = Math.max(0, y); j < Math.min(h, y + height); j++) {
        for (let i = Math.max(0, x); i < Math.min(w, x + width); i++) {
          const p = ((j + bottom) * 512 + i + left) * 4;
          pixels[p] = c >> 16; pixels[p + 1] = c >> 8; pixels[p + 2] = c; pixels[p + 3] = 255;
        }
      }
    }
    // A leaf has a broad heel, a broken shoulder and a short fold on one face.
    function leaf(x: number, y: number, dx: number, dy: number, r: number, base: number, fold: number) {
      const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)));
      const vertical = Math.abs(dx) < Math.abs(dy);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, u = x + dx * t, v = y + dy * t;
        const b = Math.round(r * Math.min(1, t * 3, (1 - t) * 1.65));
        if (vertical) {
          dab(u - b, v, base, 2 * b + 1);
          if (b) dab(u, v, fold, b + 1);
        } else {
          dab(u, v - b, base, 1, 2 * b + 1);
          if (b) dab(u, v, fold, 1, b + 1);
        }
      }
    }
    return { herb, dab, leaf };
  }

  const moss = [0x1c3029, 0x364a2a, 0x5d7332, 0x859941, 0xadc357, 0xdbda7c];
  const mint = [0x132730, 0x1e4137, 0x366447, 0x52814d, 0x83a451, 0xbac766];
  const straw = [0x392f24, 0x605128, 0x8d7633, 0xb19d41, 0xd3c458, 0xf3dc83];
  const sedge = [0x101f28, 0x192f30, 0x294936, 0x426340, 0x6e8445, 0xb8b85d];
  function tussock(ramp: number[], lean: number, rush = false) {
    const w = rush ? 42 : 32, h = rush ? 41 : 22;
    const { herb, dab } = paint(w, h);
    // Each group shares a fold of colour. Broad, receding blades behind the
    // spine and a few low blades across the front close the dark root mass.
    for (let j = 0; j < 9; j++) {
      const spread = ((j * 5) % 9 - 4) / 4;
      const root = w * (.46 + spread * (rush ? .12 : .23));
      const top = h * (.69 + rand() * .28 - Math.abs(spread) * .32) * (j > 6 ? .61 : 1);
      const shade = j > 6 ? -1 : roll(2);
      for (let k = 0; k < (rush ? 2 : 3); k++) {
        const fan = spread + (rand() - .5) * .43;
        const length = top * (.67 + rand() * .4), bend = fan * w * (rush ? .39 : .27);
        const thick = k === 0 ? 3 : 2;
        for (let i = 0; i <= 2 * length; i++) {
          const t = i / (2 * length), x = root + k + t * (lean + bend * t);
          const y = i * .5 - length * t ** 4 * Math.abs(fan) * (rush ? .26 : .39);
          const value = Math.max(0, Math.floor(3.8 * t) + shade);
          const d = t > .78 ? 1 : t > .44 ? 2 : thick;
          dab(x, y, ramp[value]!, d);
          if (k === 0 && t > .55) dab(x + d - 1, y, ramp[value + 1]!);
        }
      }
    }
    return herb;
  }

  function shamrock(ramp: number[], broad: boolean) {
    const { herb, dab, leaf } = paint(31, 20);
    for (let i = 0; i < 16; i++) {
      const y = 14 - Math.floor(i * .73) + roll(3), x = 5 + roll(21);
      const shade = (i < 8 ? 2 : 1) + roll(2);
      const length = broad ? 5 : 3;
      dab(x, y - 5, ramp[1]!, 1, 6);
      leaf(x, y, -length, 1, 1, ramp[shade - 1]!, ramp[shade]!);
      leaf(x, y, 1, length, 1, ramp[shade]!, ramp[shade + 1]!);
      leaf(x, y, length, -1, 1, ramp[shade]!, ramp[shade + 1]!);
      dab(x, y, ramp[shade + 1]!, 2);
    }
    return herb;
  }

  function bloom(kind: 'aster' | 'buttercup' | 'sage' | 'oats', lean: number) {
    const oats = kind === 'oats', sage = kind === 'sage';
    const { herb, dab, leaf } = paint(34, 38, oats ? tags.grass : tags.petals);
    const ramp = oats ? straw : mint;
    for (let i = 0; i < (oats ? 5 : 4); i++) {
      const side = (i * 3) % 5 - 2, dx = side * 5 + lean + roll(3) - 1;
      const h = 22 + roll(7) - Math.abs(side) * 3 + (oats || sage ? 0 : 4);
      for (let y = 0; y <= h; y++) {
        const t = y / h, x = 16 + dx * (.18 + .82 * t ** 1.6);
        const value = Math.floor(2.85 * t) + 1;
        dab(x, y, ramp[value]!, t > .44 ? 1 : 2);
        if (y % 5 === 0 && t < .8) {
          leaf(x, y, (y % 2 ? 1 : -1) * (4 + roll(3)), 3 + roll(3), 1, ramp[value]!, ramp[value + 1]!);
        }
      }
      const x = 16 + dx;
      if (oats || sage) {
        const dark = oats ? 0xaa7328 : 0x523952, mid = oats ? 0xedb242 : 0x9866a2;
        const pale = oats ? 0xffe990 : 0xf2b7ce;
        for (let j = 0; j < 7; j++) {
          const k = x + Math.round(lean * j / 8), s = j % 2 ? 1 : -1;
          dab(k, h + j, dark, 1, 2);
          dab(k + Math.min(s * 2, 0), h + j, mid, 3, 2);
          dab(k + s * 2, h + j + 1, pale, 1, oats ? 2 : 1);
        }
        dab(x + lean, h + 8, pale, 1, 2);
      } else {
        const gold = kind === 'buttercup', outer = gold ? 0xe57927 : 0xd6b592, petal = gold ? 0xffbf32 : 0xfff6cd;
        dab(x - 2, h, outer, 5, 2); dab(x - 1, h - 1, outer, 3);
        dab(x - 2, h + 1, petal, 2, 2); dab(x + 1, h + 1, petal, 2, 2);
        dab(x, h + 2, petal, 1, 2); dab(x, h + 1, gold ? 0xfff592 : 0xffa930, 2);
      }
    }
    return herb;
  }

  function cane(fruit: boolean, tall: boolean, lean: number) {
    const w = 48, h = tall ? 60 : 40;
    const { herb, dab, leaf } = paint(w, h, tags.leaves);
    const ramp = tall ? moss : mint;
    // A broken leader with staggered lateral sprays. Lower leaves hang over
    // the previous fork, fruit hangs below the crook of just two branches.
    for (let i = 0; i < h - 6; i++) {
      const x = 23 + lean * i / h + Math.sin(i * .25);
      dab(x - 1, i, 0x392e28, i < 14 ? 3 : 2);
      dab(x + 1, i, i > h * .6 ? 0x95a44c : 0x805332);
    }
    for (let j = 0; j < 10; j++) {
      const s = j % 2 ? -1 : 1, t = j / 10;
      const y = (h - 14) * t + 1, x = 23 + lean * y / h + Math.sin(y * .25);
      const dx = s * (8 + roll(8)) * (1 - t ** 3), dy = 3 + roll(5);
      const tone = 1 + Math.floor(t * 2.6);
      leaf(x, y, dx, dy, 1, 0x342f27, 0x695230);
      for (let k = 0; k < (tall ? 5 : 8); k++) {
        const a = k * 2.4 + t, length = 4 + roll(5), step = .33 + .67 * rand();
        const sy = Math.sin(a), level = tone + Number(sy > .3);
        leaf(x + dx * step, y + dy * step, length * Math.cos(a), sy * length + 1,
          1 + roll(2), ramp[level]!, ramp[level + 1]!);
      }
      if (fruit && (j === 4 || j === 7)) {
        for (const [u, v] of [[0, 0], [3, 1], [2, -3], [-2, -2]] as const) {
          const bx = x + dx + u, by = y + dy + v - 2;
          dab(bx - 1, by - 1, 0x5b2331, 3, 3); dab(bx - 1, by, 0xca3928, 3, 2);
          dab(bx, by + 1, 0xff9451, 2);
        }
      }
    }
    leaf(23 + lean, h - 7, -4, 6, 2, ramp[3]!, ramp[4]!);
    return herb;
  }

  function pinnae(ramp: number[], slim: boolean) {
    const { herb, dab, leaf } = paint(23, 48);
    for (let i = 0; i < 16; i++) {
      const t = i / 16, s = i % 2 ? -1 : 1, y = 7 + i * 2.25;
      const dx = s * (5 + roll(2) + Math.sin(t * Math.PI) * 5) * (1 - .82 * t ** 3);
      const value = 1 + Math.floor(2.65 * t) + Number(s > 0);
      leaf(11, y, dx, slim ? 6 : 3, slim || i > 10 ? 1 : 2, ramp[value]!, ramp[value + 1]!);
    }
    leaf(11, 39, 1, 8, 1, ramp[3]!, ramp[4]!);
    for (let y = 0; y < 43; y++) dab(11, y, ramp[1 + Math.floor(y / 11)]!, y < 12 ? 2 : 1);
    return herb;
  }
  function crozier() {
    const { herb, dab } = paint(20, 36);
    for (let y = 0; y < 28; y++) {
      const x = 9 - Math.sin(y * .29) * 2;
      dab(x, y, 0x39563a, 3); dab(x + 2, y, 0x9cad44);
    }
    for (let i = 0; i < 65; i++) {
      const t = i * .145, r = 6.5 - t * .56, x = 14 - r * Math.cos(t), y = 28 + r * Math.sin(t);
      dab(x - 1, y - 1, 0x52713a, 3, 3); dab(x, y + 1, 0xc4ce61, 2);
    }
    return herb;
  }
  function rush(strip: boolean) {
    const { herb, dab } = paint(8, 64);
    for (let y = 0; y < 64; y++) {
      if (strip) {
        const w = y < 28 ? 7 : Math.ceil((64 - y) / 6);
        const l = Math.floor(4 - w * .5), k = Math.floor(y / 23);
        dab(l, y, sedge[k]!, w); dab(4, y, sedge[k + 1]!, Math.ceil(w / 2));
        if (y > 28) dab(l + w - 1, y, sedge[k + 2]!);
      } else {
        dab(3, y, y < 44 ? 0x233426 : 0x673f27, y < 57 ? 2 : 1);
        if (y >= 41 && y < 58) {
          const edge = y === 41 || y === 57;
          dab(edge ? 2 : 1, y, 0x321f24, edge ? 4 : 6);
          dab(4, y, 0x693326, edge ? 1 : 2);
          if (y > 43 && y < 57) dab(6, y, y > 54 ? 0xd99143 : 0x985132);
        }
      }
    }
    return herb;
  }

  return {
    map,
    grass: [tussock(moss, -2), tussock(moss, 3), tussock(mint, 1), tussock(mint, -3)],
    dry: [tussock(straw, -2), tussock(straw, 4)],
    sedges: [tussock(sedge, -3, true), tussock(sedge, 2, true)],
    clover: [shamrock(moss, false), shamrock(mint, true), shamrock(mint, false)],
    flowers: [bloom('aster', -1), bloom('buttercup', 1), bloom('sage', 2)],
    ears: [bloom('oats', 2), bloom('oats', -3)],
    bramble: [cane(false, false, -5), cane(false, false, 4)],
    berries: [cane(true, false, 5), cane(true, false, -4)],
    sapling: [cane(false, true, -6), cane(false, true, 4)],
    fern: [pinnae(mint, true), pinnae(moss, false), pinnae(mint, false)],
    crozier: crozier(), blade: rush(true), cattail: rush(false),
  };
}
