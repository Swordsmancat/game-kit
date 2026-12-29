import P from '../vendor/codixel/core/pixel.js';
import { checkNames, checkPoint, colorPart, drawParts } from './materials.mjs';
import { illuminate, reflectWater } from './lighting.mjs';

function place(layout, swaps, parts) {
  const nodes = new Map();
  for (const { id, at, part = id, on, rise = 0 } of layout) {
    checkPoint(`${id}.at`, at);
    const name = Object.hasOwn(swaps, id) ? swaps[id] : part;
    const sprite = parts.get(name);
    if (!sprite) throw new Error(`Unknown part for ${id}: ${name}`);
    if (on != null && !nodes.has(on)) throw new Error(`${id} needs an earlier surface: ${on}`);
    const { w, h, anchor } = sprite;
    if (!Number.isFinite(rise) || rise < 0 || (rise && (!on || anchor[1] <= 0))) {
      throw new Error(`${id} shadow needs a surface, positive foot height and nonnegative rise`);
    }
    nodes.set(id, {
      id, part: name, index: nodes.size + 1, on, rise, at, anchor,
      x: at[0] - anchor[0], y: at[1] - anchor[1], width: w, height: h,
    });
  }
  for (const id of Object.keys(swaps)) if (!nodes.has(id)) throw new Error(`Unknown replacement target: ${id}`);
  return nodes;
}

function castShadow(state, node, sprite, receiver, sun, shade, colors) {
  const { base, owner, roles, masks, layers } = state;
  const { w, h } = base;
  // Snapshot the surface immediately before the caster is placed. Earlier props
  // occlude it, and foreground layers added later can cover the shadow itself.
  const surface = masks[`${node.id}-receiver`] = new P.Buf(w, h);
  const mask = masks[`${node.id}-shadow`] = new P.Buf(w, h);
  const image = new P.Buf(w, h);
  for (let i = 0; i < owner.length; i++) if (owner[i] === receiver.index) surface.px[i] = 0xffffffff;
  function mark(x, y) {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    const i = y * w + x;
    if (!surface.px[i] || mask.px[i]) return;
    mask.px[i] = 0xffffffff;
    roles[i] = shade[roles[i]];
    base.px[i] = image.px[i] = colors[roles[i]];
  }
  const foot = node.anchor[1];
  for (let v = 0; v < sprite.h; v++) {
    const z = (foot - v) * node.rise / foot;
    const dx = Math.round(z * sun[0]), dy = Math.round(z * sun[1]);
    for (let u = 0; u < sprite.w; u++) {
      if (!sprite.roles[v * sprite.w + u]) continue;
      mark(node.x + u + dx, node.at[1] + dy);
      if (z < 3) mark(node.x + u, node.at[1] + 1);
    }
  }
  layers.push({ name: `shadow:${node.id}`, x: 0, y: 0, image });
}

function paint(state, node, sprite, image) {
  const { base, owner, roles, layers } = state;
  const { id, index, x, y } = node;
  layers.push({ name: id, x, y, image });
  for (let v = Math.max(0, -y); v < Math.min(sprite.h, base.h - y); v++) {
    for (let u = Math.max(0, -x); u < Math.min(sprite.w, base.w - x); u++) {
      const src = v * sprite.w + u;
      if (!sprite.roles[src]) continue;
      const dst = (y + v) * base.w + x + u;
      owner[dst] = index;
      roles[dst] = sprite.roles[src];
      base.px[dst] = image.px[src];
    }
  }
}

// Resolve geometry once per variant and color each source part once per theme.
// Yield one frame at a time so full-size working masks can be released on export.
export function* composeScenes(scene) {
  const { width, height, layout, sun = [.68, .32], variants = {}, lights = {} } = scene;
  checkPoint('scene size', [width, height]);
  if (width <= 0 || height <= 0 || !layout?.length) throw new Error('Scene needs a positive size and a layout');
  if (width * height > 16_777_216 || width > 65535 || height > 65535) throw new Error('Scene exceeds PXL or Aseprite dimensions');
  if (!Array.isArray(sun) || sun.length !== 2 || !sun.every(Number.isFinite)) throw new Error('Expected sun [dx, dy]');
  checkNames('layer', layout.map(item => item.id));
  checkNames('variant', ['base', ...Object.keys(variants)]);
  const { parts, palettes, ramps, shade } = drawParts(scene);
  const placements = new Map([['base', place(layout, {}, parts)]]);
  for (const [name, swaps] of Object.entries(variants)) placements.set(name, place(layout, swaps, parts));
  for (const theme of Object.keys(lights)) {
    if (!palettes.has(theme) || !Array.isArray(lights[theme])) throw new Error(`Invalid lights for ${theme}`);
  }
  for (const [theme, colors] of palettes) {
    const images = new Map();
    for (const [variant, nodes] of placements) {
      const base = new P.Buf(width, height);
      const owner = new Uint32Array(width * height), roles = new Uint16Array(width * height);
      const layers = [], masks = Object.create(null);
      const state = { base, owner, roles, layers, masks };
      for (const node of nodes.values()) {
        const sprite = parts.get(node.part);
        if (!images.has(node.part)) images.set(node.part, colorPart(sprite, colors));
        if (node.rise) castShadow(state, node, sprite, nodes.get(node.on), sun, shade, colors);
        paint(state, node, sprite, images.get(node.part));
      }
      let water;
      if (scene.water) {
        water = reflectWater(scene, theme, nodes, ramps, colors, owner, base, masks);
        layers.push({ name: `reflection:${scene.water.surface}`, x: 0, y: 0, image: water.image });
      }
      const lit = illuminate(base, lights[theme], nodes, water);
      yield { theme, variant, base, lit, nodes, images, masks, layers, water };
    }
  }
}
