import type { PixelEnvironmentLook, PixelEnvironmentScene, Sky } from './model';

const skies: Sky[] = ['sun', 'rain', 'after', 'night'];
const levels = ['wave', 'speed', 'breakup', 'wind', 'sway'] as const;
const switches = ['water', 'plants', 'rain', 'reflection'] as const;
const fields = new Set(['kind', 'sky', 'off', 'direction', ...levels, ...switches]);

function check(ok: unknown, field: string): asserts ok {
  if (!ok) throw new TypeError(`Invalid Pixel B environment ${field}`);
}
function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function number(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
function byte(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= 255;
}
function extent(size: number): boolean {
  return Number.isInteger(size) && size > 0 && size <= 8192;
}
function vector(value: unknown, length: number): value is number[] {
  return Array.isArray(value) && value.length === length && value.every(number);
}

export function validatePixelEnvironmentLook(input: unknown, lampCount = 2): asserts input is PixelEnvironmentLook {
  check(object(input) && input.kind === 'pixel-b/environment-look-v1', 'look version');
  for (const key in input) check(fields.has(key), key);
  check(skies.includes(input.sky as Sky), 'sky');
  check(input.direction === 1 || input.direction === -1, 'direction');
  check(Number.isInteger(lampCount) && lampCount >= 0 && lampCount <= 2 && number(input.off) &&
    Number.isInteger(input.off) && input.off >= 0 && input.off < (1 << lampCount), 'lamp bits');
  for (const key of levels) {
    const value = input[key];
    check(number(value) && value >= 0 && value <= 2, key);
  }
  for (const key of switches) check(typeof input[key] === 'boolean', key);
}

/** A fixed file roster also prevents a manifest from requesting arbitrary URLs. */
export function layerSizes(scene: PixelEnvironmentScene): Map<string, [number, number]> {
  const {width, height, pool, plants} = scene;
  const sizes = new Map<string, [number, number]>();
  sizes.set('surface', [width, height]);
  for (const sky of skies) {
    sizes.set(sky, [width, height]);
    if (sky !== 'sun') for (let i = 1; i < (1 << scene.lamps.length); i++) sizes.set(`${sky}-${i}`, [width, height]);
  }
  if (pool) {
    for (const key of [...skies, 'bed', 'lamps', 'glass']) sizes.set(`pool-${key}`, [width, height - pool.top]);
    sizes.set('pool-waves', [512, 256]);
  }
  if (plants) {
    let bottom = 0;
    for (const sprite of plants.sprites) bottom = Math.max(bottom, sprite[6] + sprite[8]);
    sizes.set('vegetation', [width, bottom]);
    sizes.set('vegetation-bare', [width, plants.rows * skies.length]);
    sizes.set('vegetation-shade', [plants.shade[2], plants.shade[3]]);
  }
  return sizes;
}

function checkPlants(plants: NonNullable<PixelEnvironmentScene['plants']>, width: number, height: number): void {
  check(object(plants) && object(plants.palettes) && extent(plants.rows) && plants.rows <= height, 'plants');
  check(vector(plants.crown, 4) && plants.crown[2] > 0 && plants.crown[3] > 0, 'crown');
  check(vector(plants.shade, 4) && plants.shade.every(Number.isInteger), 'shade');
  const [left, top, w, h] = plants.shade;
  check(left >= 0 && top >= 0 && w > 0 && h > 0 && left+w <= width && top+h <= height, 'shade bounds');
  for (const sky of skies) {
    const ink = plants.palettes[sky];
    check(Array.isArray(ink) && ink.length > 0 && ink.length <= 255 && ink.length % 7 === 0 &&
      ink.length === plants.palettes.sun.length && ink.every(rgb => vector(rgb, 3) && rgb.every(byte)), 'plant palette');
  }
  check(Array.isArray(plants.sprites) && plants.sprites.length > 0, 'sprites');
  for (const s of plants.sprites) {
    check(Array.isArray(s) && s.length === 9 && ['bough', 'leaf', 'vine', 'cap', 'grass'].includes(s[0]) &&
      s.slice(1).every(Number.isInteger), 'plant sprite');
    const [kind, x, y, , rootY, u, v, sw, sh] = s;
    // Branches can extend past the visible image. Atlas rectangles cannot.
    check(extent(sw) && extent(sh) && u >= 0 && v >= 0 && u+sw <= width && v+sh <= 8192 &&
      x >= -32768 && x+sw <= 32767 && (kind !== 'grass' || rootY > y) &&
      (kind !== 'vine' || y+sh-1 > rootY), 'plant sprite bounds');
  }
}

export function validatePixelEnvironmentScene(input: unknown): asserts input is PixelEnvironmentScene {
  check(object(input) && input.kind === 'pixel-b/environment-v1', 'scene version');
  const s = input as unknown as PixelEnvironmentScene;
  const {width, height, pool, plants, flag} = s;
  check(typeof s.id === 'string' && s.id.length && typeof s.title === 'string' && s.title.length, 'identity');
  check(extent(width) && extent(height) && number(s.ppm) && s.ppm > 0 && number(s.level), 'projection');
  for (const [key, length] of [['lamps', 2], ['reflections', 2], ['aprons', 3], ['eaves', 4], ['petals', 4]] as const) {
    const points = s[key];
    check(Array.isArray(points) && points.every(p => vector(p, length)), key);
  }
  check(s.lamps.length <= 2 && s.aprons.length <= s.lamps.length, 'lamp groups');
  check(s.petals.every(p => Number.isInteger(p[3]) && p[3] >= 0 && p[3] <= width), 'petal count');
  validatePixelEnvironmentLook(s.look, s.lamps.length);
  if (pool !== undefined) {
    check(object(pool) && object(pool.palette) && Number.isInteger(pool.top) && pool.top >= 0 && pool.top < height, 'pool');
    check(pool.glassBySky === undefined || typeof pool.glassBySky === 'boolean', 'pool.glassBySky');
    for (const sky of skies) check(vector(pool.palette[sky], 24) && pool.palette[sky].every(byte), 'water palette');
    check(vector(pool.drops, 3) && pool.drops.every(Number.isInteger) && pool.drops[0] >= pool.top &&
      pool.drops[1] >= 0 && pool.drops[0]+pool.drops[1] <= height && pool.drops[2] >= 0 && pool.drops[2]*2 < width, 'rain extent');
    check(Array.isArray(pool.leaves) && pool.leaves.length <= 127, 'floating groups');
    for (const rect of pool.leaves) {
      check(vector(rect, 4) && rect.every(Number.isInteger), 'floating group');
      const [l, t, r, b] = rect;
      check(l >= 0 && t >= pool.top && l < r && t < b && r <= width && b <= height, 'floating group bounds');
    }
  }
  if (plants !== undefined) checkPlants(plants, width, height);
  if (flag !== undefined) {
    check(vector(flag, 5) && flag.every(Number.isInteger), 'flag');
    const [l, t, r, b, foot] = flag;
    check(l > 0 && t >= 0 && r+1 < width && b < height && l <= foot && foot < r && t < b, 'flag bounds');
  }
  const sizes = layerSizes(s);
  check(object(s.files) && Object.keys(s.files).length === sizes.size, 'layer count');
  for (const key of sizes.keys()) check(s.files[key] === `${key}.png`, `layer ${key}`);
}
