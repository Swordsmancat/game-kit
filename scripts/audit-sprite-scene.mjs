import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Runs in the game page. Only the game's opt-in read-only adapter knows which
// texture, alpha test, transformations and picking order its renderer used.
async function sampleScene({ canvas, ids, samples, stride, capture }) {
  const nodes = document.querySelectorAll(canvas);
  if (nodes.length !== 1 || !(nodes[0] instanceof HTMLCanvasElement)) throw Error('Expected one game canvas');
  const surface = nodes[0];
  if (typeof surface.gameKitSpriteFrame !== 'function') throw Error('Missing canvas.gameKitSpriteFrame adapter');
  const frames = [];
  const start = performance.now();
  for (let n = 0; n < samples; n++) {
    for (let k = 0; k < (n ? stride : 1); k++) await new Promise(resolve => requestAnimationFrame(resolve));
    const rect = surface.getBoundingClientRect();
    if (!surface.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ||
        !rect.width || !rect.height || !surface.width || !surface.height) throw Error('Canvas not visible');
    const snapshot = surface.gameKitSpriteFrame();
    const { width, height, actors, pick } = snapshot;
    if (![width, height].every(v => Number.isSafeInteger(v) && v > 0) || !Array.isArray(actors) || typeof pick !== 'function') {
      throw Error('Expected positive logical canvas dimensions, actors and pick(x,y)');
    }
    const selected = new Map();
    for (const a of actors) {
      const id = String(a.id);
      if (!ids.includes(id)) continue;
      if (selected.has(id) || typeof a.src !== 'string' || !a.src || typeof a.contains !== 'function' ||
          !Array.isArray(a.bounds) || a.bounds.length !== 4 || !a.bounds.every(Number.isFinite) ||
          a.bounds[2] <= 0 || a.bounds[3] <= 0) throw Error(`Invalid or duplicate actor ${id}`);
      const [x, y, w, h] = a.bounds;
      const box = [Math.floor(x), Math.floor(y), Math.ceil(x+w), Math.ceil(y+h)];
      if (!box.every(Number.isSafeInteger) || (box[2]-box[0]) * (box[3]-box[1]) > 1048576) {
        throw Error(`Oversized sprite bounds for ${id}, use logical pixels`);
      }
      selected.set(id, { actor: a, box });
    }
    const frame = { ms: Math.round(performance.now()-start), width, height, actors: [] };
    for (const [id, { actor, box }] of selected) {
      const [left, top, right, bottom] = box;
      const src = new URL(actor.src, document.baseURI);
      src.search = src.hash = '';
      const result = { id, url: src.href, bounds: actor.bounds, mask: 0, clipped: 0, overlap: 0, picked: 0, peers: [] };
      const others = [];
      for (const [peer, other] of selected) {
        if (peer === id) continue;
        const [l, t, r, b] = other.box;
        if (l >= right || t >= bottom || r <= left || b <= top) continue;
        const shared = { id: peer, pixels: 0 };
        result.peers.push(shared);
        others.push({ shared, actor: other.actor, l, t, r, b });
      }
      for (let y = top+.5; y < bottom; y++) for (let x = left+.5; x < right; x++) {
        const inside = actor.contains(x, y);
        if (typeof inside !== 'boolean') throw Error(`Expected boolean alpha test for ${id}`);
        if (!inside) continue;
        result.mask++;
        const cx = rect.left + x * rect.width / width, cy = rect.top + y * rect.height / height;
        if (x < 0 || x >= width || y < 0 || y >= height || cx < 0 || cx >= innerWidth || cy < 0 || cy >= innerHeight) {
          result.clipped++;
          continue;
        }
        let overlap = false;
        for (const other of others) {
          if (x >= other.l && x < other.r && y >= other.t && y < other.b && other.actor.contains(x, y)) {
            other.shared.pixels++;
            overlap = true;
          }
        }
        if (overlap) result.overlap++;
        const target = snapshot.pick(x, y);
        if (target !== null && typeof target !== 'string' && typeof target !== 'number') throw Error('pick must return an id or null');
        if (target !== null && String(target) === id) result.picked++;
      }
      frame.actors.push(result);
    }
    if (capture) {
      const gl = surface.getContext('webgl2') ?? surface.getContext('webgl');
      if (gl && !gl.getContextAttributes()?.preserveDrawingBuffer) throw Error('Enable preserveDrawingBuffer in the review build for capture');
      frame.png = surface.toDataURL('image/png');
    }
    frames.push(frame);
  }
  return frames;
}

function readPlan(path, urls, lastStep, out) {
  const plan = JSON.parse(readFileSync(path, 'utf8'));
  const { canvas, actors, samples = 1, stride = 1, steps = [lastStep], capture = false, minPickShare, maxOverlapPx } = plan;
  const validInt = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;
  const fields = ['canvas','actors','samples','stride','steps','capture','minPickShare','maxOverlapPx'];
  if (Object.keys(plan).some(k => !fields.includes(k)) || typeof canvas !== 'string' || !canvas.trim() ||
      !validInt(samples, 1, 120) || !validInt(stride, 1, 60) || samples * stride > 600 ||
      !Array.isArray(steps) || !steps.length || steps.some(s => !validInt(s, 0, lastStep)) || new Set(steps).size !== steps.length ||
      typeof capture !== 'boolean' || (capture && !out) || (minPickShare !== undefined &&
      (!Number.isFinite(minPickShare) || minPickShare < 0 || minPickShare > 1)) ||
      (maxOverlapPx !== undefined && !validInt(maxOverlapPx, 0, Number.MAX_SAFE_INTEGER))) {
    throw Error('Invalid --sprite-scene plan, sampling range, thresholds or capture without --out');
  }
  if (!actors || typeof actors !== 'object' || Array.isArray(actors) || !Object.keys(actors).length) {
    throw Error('Expected --sprite-scene actors mapping ids to reviewed PNG poses');
  }
  for (const [id, names] of Object.entries(actors)) {
    if (!id.trim() || !Array.isArray(names) || !names.length || names.some(name => !urls.has(name)) ||
        new Set(names).size !== names.length) throw Error(`Expected reviewed sprite poses for ${id}`);
  }
  return { canvas, actors, samples, stride, steps, capture, minPickShare, maxOverlapPx };
}

export function spriteSceneAudit(path, urls, lastStep, out) {
  const plan = readPlan(path, urls, lastStep, out);
  const { actors, steps, minPickShare, maxOverlapPx } = plan;
  const expected = Object.entries(actors).flatMap(([id, names]) => names.map(name => ({ id, name, seen: 0 })));
  const byURL = new Map([...urls].map(([name, url]) => [url, name]));
  const states = [], gaps = [], violations = [];
  async function sample(page, step) {
    if (!steps.includes(step)) return;
    const query = { canvas: plan.canvas, ids: Object.keys(actors), samples: plan.samples, stride: plan.stride, capture: plan.capture };
    let frames;
    try {
      frames = await page.evaluate(sampleScene, query);
    } catch (error) {
      gaps.push({ step, reason: 'scene-unavailable', message: error.message });
      return;
    }
    states.push({ step, frames });
    for (const [index, frame] of frames.entries()) {
      if (frame.png) {
        const file = `sprites-${step}-${String(index).padStart(3, '0')}.png`;
        if (!frame.png.startsWith('data:image/png;base64,')) throw Error('Canvas did not return a PNG');
        writeFileSync(join(out, file), Buffer.from(frame.png.split(',')[1], 'base64'));
        frame.image = file;
        delete frame.png;
      }
      for (const id of query.ids) {
        const a = frame.actors.find(actor => actor.id === id);
        const at = { step, index, id };
        if (!a || a.mask === a.clipped) {
          gaps.push({ ...at, reason: !a ? 'actor-missing' : 'no-onscreen-mask' });
          continue;
        }
        a.name = byURL.get(a.url) ?? null;
        a.pickShare = a.picked / a.mask;
        const pose = expected.find(row => row.id === id && row.name === a.name);
        if (!pose) gaps.push({ ...at, reason: 'unreviewed-pose', url: a.url });
        else pose.seen++;
        if (minPickShare !== undefined && a.pickShare < minPickShare) violations.push({ ...at, reason: 'pick-share', actual: a.pickShare });
        if (maxOverlapPx !== undefined && a.overlap > maxOverlapPx) violations.push({ ...at, reason: 'sprite-overlap', actual: a.overlap });
      }
    }
  }
  function finish() {
    for (const step of steps) if (![...states, ...gaps].some(row => row.step === step)) gaps.push({ step, reason: 'step-not-reached' });
    for (const { id, name, seen } of expected) if (!seen) gaps.push({ id, name, reason: 'pose-not-seen' });
    const unplanned = [...urls.keys()].filter(name => !expected.some(p => p.name === name));
    return { plan, expected, states, unplanned, gaps, violations, incomplete: gaps.length > 0,
      ok: !gaps.length && !violations.length };
  }
  return { sample, finish };
}
