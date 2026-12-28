import { Project } from '../vendor/pxl/src/core/index.ts';
import P from '../vendor/codixel/core/pixel.js';

// These names are shared between the manifest, the filesystem and the offline viewer.
export function checkNames(kind, names) {
  const used = new Set();
  for (const name of names) {
    if (typeof name !== 'string' || !/^[\p{L}\p{N}_-]+$/u.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) {
      throw new Error(`Invalid ${kind} name: ${name}`);
    }
    if (used.has(name.toLowerCase())) throw new Error(`Duplicate ${kind}: ${name}`);
    used.add(name.toLowerCase());
  }
}

export function checkPoint(label, value) {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(Number.isSafeInteger)) {
    throw new Error(`${label} must be an integer [x, y]`);
  }
}

function entries(label, record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) throw new Error(`Expected ${label} object`);
  return Object.entries(record);
}

function pigment(label, hex) {
  if (typeof hex !== 'string' || !/^#[\da-f]{6}$/i.test(hex)) throw new Error(`${label} requires #rrggbb`);
  const rgb = Number.parseInt(hex.slice(1), 16);
  return P.rgb(rgb >>> 16, (rgb >>> 8) & 255, rgb & 255);
}

export function drawParts({ materials, themes = { default: {} }, draw }) {
  const project = new Project();
  const pxl = project.env();
  const keys = Object.create(null), ramps = new Map(), aliases = {};
  const base = [0], shade = [0];
  for (const [material, roles] of entries('materials', materials)) {
    const ids = new Map();
    const row = keys[material] = Object.create(null);
    const first = base.length;
    for (const [role, hex] of entries(material, roles)) {
      const id = base.length;
      if (id > 0x1900) throw new Error('PXL scene supports up to 6400 material roles');
      // Tag indices with a non-opaque byte so even a literal #000001 cannot be
      // mistaken for role 1. Only the resolved theme produces actual RGBA pixels.
      const key = String.fromCharCode(0xe000 + id - 1);
      row[role] = key;
      aliases[key] = `#${id.toString(16).padStart(6, '0')}fe`;
      ids.set(role, id);
      base.push(pigment(`${material}.${role}`, hex));
      shade.push(Math.max(first, id - 2));
    }
    if (!ids.size) throw new Error(`Empty material: ${material}`);
    ramps.set(material, ids);
  }
  if (!ramps.size) throw new Error('Expected at least one material');
  const palettes = new Map();
  for (const [theme, overrides] of entries('themes', themes)) {
    const colors = Uint32Array.from(base);
    for (const [material, roles] of entries(theme, overrides)) {
      const ids = ramps.get(material);
      if (!ids) throw new Error(`Unknown material in ${theme}: ${material}`);
      for (const [role, hex] of entries(material, roles)) {
        if (!ids.has(role)) throw new Error(`Unknown role in ${theme}: ${material}.${role}`);
        colors[ids.get(role)] = pigment(`${theme}.${material}.${role}`, hex);
      }
    }
    palettes.set(theme, colors);
  }
  if (!palettes.size) throw new Error('Expected at least one theme');
  checkNames('theme', palettes.keys());
  pxl.use([]);
  pxl.pal(aliases);
  pxl.ramps(...Object.values(keys).map(row => Object.values(row).join('')));

  const parts = new Map();
  function part(name, { w, h, anchor = [0, 0] }, ...items) {
    checkPoint(`${name}.anchor`, anchor);
    checkPoint(`${name} size`, [w, h]);
    if (w <= 0 || h <= 0) throw new Error(`Invalid size for ${name}`);
    pxl.sprite(name, { w, h }, ...items);
    parts.set(name, { w, h, anchor });
  }
  if (draw({ pxl, keys, part }) instanceof Promise) throw new Error('Scene draw must be synchronous');
  checkNames('part', parts.keys());
  for (const [name, sprite] of parts) {
    const { data } = project.image(name);
    sprite.roles = data;
  }
  // Convert in place only after all stamps have resolved against the PXL buffers.
  for (const [name, { roles }] of parts) {
    for (let i = 0; i < roles.length; i++) {
      const pixel = roles[i];
      if (!pixel) continue;
      const id = pixel >>> 8;
      if (!id || id >= base.length || (pixel & 255) !== 0xfe) throw new Error(`${name} must use material keys, pixel ${i}`);
      roles[i] = id;
    }
  }
  return { parts, palettes, ramps, shade };
}

export function colorPart({ w, h, roles }, colors) {
  const image = new P.Buf(w, h);
  for (let i = 0; i < roles.length; i++) image.px[i] = colors[roles[i]];
  return image;
}
