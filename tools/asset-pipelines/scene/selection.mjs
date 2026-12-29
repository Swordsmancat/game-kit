import { isDeepStrictEqual } from 'node:util';
import { bind, compile, consume, Diagnostic } from '../selection/query.mjs';
import { digest, sceneView } from '../selection/scene-view.mjs';
import P from '../vendor/codixel/core/pixel.js';
import { illuminate } from './lighting.mjs';

const version = 'pxl-scene/selection-v1';
const fingerprint = value => digest(JSON.stringify(value));

function requireValue(ok, path, expected, code = 'INVALID') {
  if (!ok) throw new Diagnostic(code, path, expected);
}

function fields(value, path, keys) {
  requireValue(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k)), path, keys.join(', '));
}

function stale(path) {
  throw new Diagnostic('STALE', path, 'current scene, recipe and targets must match selection.json. Run --select again');
}

// Distinct concentric marks preserve overlapping light records. Coordinates are
// offsets from the placement foot (at), never from the sprite's top left.
function mark(image, rows) {
  const result = new P.Buf(image.w, image.h);
  result.px.set(image.px);
  const counts = new Map();
  const dark = P.rgb(15, 17, 28), bright = P.rgb(98, 255, 223);
  function point(x, y, color) {
    if (x >= 0 && x < image.w && y >= 0 && y < image.h) result.px[y * image.w + x] = color;
  }
  for (const { selected, point: [x, y] } of rows) {
    if (!selected) continue;
    const key = `${x},${y}`;
    const radius = (counts.get(key) ?? 0) + 4;
    if (radius > 20) continue;
    counts.set(key, radius);
    point(x, y, bright);
    for (let r = radius - 1; r <= radius + 1; r++) {
      const color = r === radius ? bright : dark;
      for (let i = -r; i <= r; i++) {
        point(x + i, y - r, color);
        point(x + i, y + r, color);
        point(x - r, y + i, color);
        point(x + r, y + i, color);
      }
    }
  }
  return result;
}

export function lightEdit(scene, input, apply, revision) {
  if (apply) {
    fields(input, '$', ['version', 'source', 'recipe', 'views', 'digest']);
    requireValue(input.version === version, '$.version', version, 'VERSION');
    const { digest: id, ...body } = input;
    if (fingerprint(body) !== id) stale('selection.digest');
    if (input.source?.revision !== revision) stale('source.revision');
  }
  const source = apply ? input.recipe : input;
  fields(source, 'recipe', ['version', 'period', 'variants', 'field', 'color', 'protect', 'unique', 'rule']);
  const { period, variants, field, color, protect, unique } = source;
  const { rule, select } = compile('pxl-scene/v1', source.rule);
  const recipe = typeof source.rule === 'string' ? { ...source, rule } : source;
  requireValue(recipe.version === 1, 'recipe.version', '1', 'VERSION');
  requireValue(variants === 'all', 'recipe.variants', 'all (lights are shared across variants)', 'UNSUPPORTED');
  requireValue(field === 'color' && rule.kind === 'light', 'recipe', 'pxl-scene/v1 light.color', 'UNSUPPORTED');
  requireValue(typeof period === 'string' && Object.hasOwn(scene.lights ?? {}, period) && Array.isArray(scene.lights[period]), 'recipe.period', 'theme with light records', apply ? 'STALE' : 'INVALID');
  const lights = scene.lights[period];
  requireValue(Array.isArray(color) && color.length === 3 && color.every(c => Number.isInteger(c) && c >= 0 && c <= 255), 'recipe.color', 'RGB bytes');
  requireValue(typeof unique === 'boolean', 'recipe.unique', 'boolean');
  requireValue(Array.isArray(protect) && protect.every(i => Number.isInteger(i) && i >= 0 && i < lights.length) && new Set(protect).size === protect.length, 'recipe.protect', 'distinct light indices in range', apply ? 'STALE' : 'INVALID');
  // Keep diagnostics on the same evaluator as the decision. Each column refers
  // to the matching top-level clause in the saved rule, in declaration order.
  const clauses = (rule.where.all ?? rule.where.any ?? []).map(where => bind({ ...rule, where }));
  const views = [];
  let edited;
  function frame({ theme, variant, nodes, base, lit, water }) {
    const view = sceneView(revision, { theme, variant, layers: Array.from(nodes.values()) }, lights);
    const selection = select(view);
    const yes = consume(selection, view);
    const path = `lights.${theme}/${variant}`;
    if (apply && input.views?.[views.length]?.view !== view.id) stale(path);
    requireValue(yes.length, path, 'at least one matching light', 'EMPTY');
    requireValue(!unique || yes.length === 1, path, `one light, found ${yes.join(', ')}`, 'AMBIGUOUS');
    if (views.length) requireValue(isDeepStrictEqual(yes, views[0].yes), path, 'identical targets across all variants', 'AMBIGUOUS');
    const selected = new Set(yes), protectedIds = new Set(protect);
    for (const i of protect) requireValue(!selected.has(i), `lights.${theme}[${i}]`, 'protected record must remain unchanged', 'PROTECTED');
    const matches = clauses.map(test => new Set(consume(test(view), view)));
    const rows = lights.map(({ at, on, power, reflect = 0, radius, color }, index) => {
      const anchor = nodes.get(on);
      const point = [at[0] + (anchor?.at[0] ?? 0), at[1] + (anchor?.at[1] ?? 0)];
      return { index, point, anchoredTo: on ?? null, supportedBy: anchor?.on ?? null, power, reflect, radius,
        color: color ?? [255, 137, 38], clauses: matches.map(ids => ids.has(index)),
        selected: selected.has(index), protected: protectedIds.has(index) };
    });
    if (!edited) {
      edited = lights.slice();
      for (const i of yes) edited[i] = { ...lights[i], color };
    }
    const candidate = illuminate(base, edited, nodes, water);
    let changed = 0;
    for (let i = 0; i < lit.px.length; i++) if (lit.px[i] !== candidate.px[i]) changed++;
    const result = { theme, variant, ...selection, count: yes.length, rows, changed, rgba: digest(candidate.px) };
    const record = { ...result, digest: fingerprint(result) };
    if (apply && !isDeepStrictEqual(input.views[views.length], record)) stale(path);
    views.push(record);
    const image = apply ? candidate : lit;
    return { image, marked: mark(image, rows), proposal: apply ? undefined : candidate };
  }
  function finish(manifest, pngs) {
    requireValue(views.length === 1 + Object.keys(scene.variants ?? {}).length, 'views', 'every scene variant', 'INCOMPLETE');
    // Include rendered source art from imported modules and external data. Lit and
    // marked images are derived from that art and the original manifest lights.
    const art = [];
    for (const [path, bytes] of pngs) {
      if (!/^frames\/[^/]+\/[^/]+\/(lit|selection|proposal)\.png$/.test(path)) art.push([path, digest(bytes)]);
    }
    const source = { revision, content: fingerprint([manifest, art]) };
    const body = { version, source, recipe, views };
    const ticket = { ...body, digest: fingerprint(body) };
    if (apply && !isDeepStrictEqual(ticket, input)) stale('selection');
    if (apply) manifest.lights = { ...manifest.lights, [period]: edited };
    return ticket;
  }
  return { period, apply, frame, finish };
}
