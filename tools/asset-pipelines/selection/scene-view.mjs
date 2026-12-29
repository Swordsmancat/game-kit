import { createHash } from 'node:crypto';
import contract from './contract.json' with { type: 'json' };
import { Diagnostic } from './query.mjs';

export const digest = data => createHash('sha256').update(data).digest('hex');

// Bind both directions to the same frame. Broken references fail before negation or filtering.
export function sceneView(revision, { theme, variant, layers }, light) {
  const placements = new Map(), lightsById = new Map();
  const empty = [];
  const layerPath = `frames[${theme}/${variant}].layers`;
  function checkTarget({ on }, path) {
    if (on != null && !placements.has(on)) throw new Diagnostic('DATA', `${path}.on`, 'existing placement id');
  }
  for (const [index, layer] of layers.entries()) {
    const path = `${layerPath}[${index}]`;
    if (typeof layer.id !== 'string' || !layer.id || placements.has(layer.id)) {
      throw new Diagnostic('DATA', `${path}.id`, 'unique nonempty placement id');
    }
    checkTarget(layer, path);
    placements.set(layer.id, [layer]);
  }
  for (const [index, item] of light.entries()) {
    const path = `lights.${theme}[${index}]`;
    checkTarget(item, path);
    for (const name of ['power', 'reflect']) {
      if (Object.hasOwn(item, name) && (!Number.isFinite(item[name]) || item[name] < 0)) {
        throw new Diagnostic('DATA', `${path}.${name}`, 'nonnegative finite number');
      }
    }
    if (item.on == null) continue;
    if (!lightsById.has(item.on)) lightsById.set(item.on, []);
    lightsById.get(item.on).push(item);
  }
  const parent = row => placements.get(row.on) ?? empty;
  const id = digest(JSON.stringify([revision, theme, variant, layers, light]));
  return {
    domain: contract.rules.lamp.domain, theme, variant, id, rows: { light, placement: layers },
    fact: (row, name) => name === 'reflect' ? row.reflect ?? 0 : row[name],
    links: { anchoredTo: parent, supportedBy: parent, lights: row => lightsById.get(row.id) ?? empty },
  };
}
