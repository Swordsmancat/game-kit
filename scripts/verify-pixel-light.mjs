// Opt-in Edge readback: node scripts/verify-pixel-light.mjs
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';

const repo = resolve(import.meta.dirname, '..');
const output = join(repo, 'test-results');
const channel = process.env.E2E_CHANNEL ?? 'msedge';
const bundle = await build({
  stdin: {
    resolveDir: repo,
    contents: `
      export { Container, ImageSource, Rectangle, Sprite, Texture, VERSION, WebGLRenderer } from 'pixi.js';
      export { createPixelStage } from './packages/plugin-pixel-stage/src/stage.ts';
      export { createNormalLightFilter } from './packages/plugin-pixel-stage/src/normalLightFilter.ts';
    `,
  },
  bundle: true, write: false, platform: 'browser', format: 'iife', globalName: 'fixture',
});

async function measure() {
  const { Container, Rectangle, Sprite, Texture, VERSION, WebGLRenderer, createNormalLightFilter } = fixture;
  const renderer = new WebGLRenderer();
  const width = 80, height = 64;
  await renderer.init({ width, height, resolution: 1, antialias: false, backgroundAlpha: 0 });
  const gl = renderer.gl;
  if (!(gl instanceof WebGLRenderingContext || gl instanceof WebGL2RenderingContext) || gl.isContextLost()) {
    throw new Error('A live WebGL context is required');
  }
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const report = {
    pixi: VERSION, webgl: gl.getParameter(gl.VERSION),
    renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    cases: [], failures: [],
  };
  const pixels = new Uint8Array(width * height * 4);
  const stage = new Container();

  function texture(w, h, fill, paint) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
    paint?.(ctx);
    return Texture.from({ resource: canvas, scaleMode: 'nearest' }, true);
  }

  function run(name, w, h, local = false) {
    const result = { name, size: [w, h], mapping: local ? 'sprite' : 'rectangle' };
    report.cases.push(result);
    const check = (ok, message) => { if (!ok) report.failures.push(`${name}: ${message}`); };
    const sprite = stage.addChild(new Sprite(texture(w, h, '#fff')));
    sprite.position.set((width - w) / 2, (height - h) / 2);
    if (name === 'Transformed') {
      sprite.anchor.set(0.25, 0.75);
      sprite.scale.x = -1;
      sprite.rotation = Math.PI / 6;
      sprite.position.set(52, 48);
    } else if (name === 'Clipped') {
      sprite.position.set(-12, -4);
    }
    // +Y normals face the key. The atlas has a flat left frame and an offset bright patch on the right.
    const a = [w * 5 / 8, h / 4, w / 4, h / 2];
    const b = [w * 3 / 8, h / 2, w / 4, h * 3 / 8];
    const normal = texture(w, h, '#800080', ctx => {
      ctx.fillStyle = '#80ff80';
      ctx.fillRect(...a);
    });
    const atlas = texture(2 * w, 2 * h, '#800080', ctx => {
      ctx.fillStyle = '#8080ff';
      ctx.fillRect(0, h, w, h);
      ctx.fillStyle = '#80ff80';
      ctx.translate(w, h);
      ctx.fillRect(...b);
    });
    const frame = x => new Texture({ source: atlas.source, frame: new Rectangle(x, h, w, h) });
    const light = createNormalLightFilter({
      sprite: local ? sprite : undefined, normalTexture: normal, ambientIntensity: 0,
      keyLight: { dir: [0, -1, 0], wrap: 0, color: 0xffffff, intensity: 1 },
    });
    // Observe the actual pool allocation on the real filter pass without changing its inputs.
    const apply = light.filter.apply.bind(light.filter);
    light.filter.apply = (manager, input, target, clear) => {
      result.frame = [input.frame.width, input.frame.height];
      result.backing = [input.source.pixelWidth, input.source.pixelHeight];
      apply(manager, input, target, clear);
    };
    if (name === 'Padded') light.filter.padding = 5;
    sprite.filters = [light.filter];
    document.body.append(Object.assign(document.createElement('strong'), { textContent: name }));
    function render() {
      renderer.render(stage);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw new Error(`${name}: WebGL readback failed`);
      const copy = document.createElement('canvas');
      copy.width = width;
      copy.height = height;
      copy.getContext('2d').drawImage(renderer.canvas, 0, 0);
      document.body.append(copy);
    }
    // Project sprite texel centers independently of the filter. WebGL rows start at the bottom.
    const screen = (x, y) => sprite.toGlobal({ x: x - sprite.anchor.x * w, y: y - sprite.anchor.y * h });
    function sample(x, y) {
      const p = screen(x, y);
      const i = 4 * ((height - 1 - Math.floor(p.y)) * width + Math.floor(p.x));
      check(p.x >= 0 && p.x < width && p.y >= 0 && p.y < height && pixels[i + 3] > 240,
        `expected opaque sample at local (${x}, ${y})`);
      return pixels[i];
    }
    function patch(key, [x, y, dx, dy]) {
      render();
      const lit = [sample(x + 1.5, y + 1.5), sample(x + dx - 1.5, y + dy - 1.5)];
      const dark = [sample(x - 1.5, y + dy / 2), sample(x + dx + 1.5, y + dy / 2)];
      result[key] = { lit, dark };
      check(Math.min(...lit) > 220 && Math.max(...dark) < 15, `${key} lit ${lit}, dark ${dark}`);
    }
    function point(key, pixelUnits) {
      const x = w * 0.75 + 0.5, y = h * 0.625 + 0.5;
      const radius = pixelUnits ? 8 : 0.25;
      light.setPointLights([{
        x: pixelUnits ? x : x / w, y: pixelUnits ? y : y / h,
        z: radius / 4, radius, intensity: 1, color: 0xffffff,
      }], pixelUnits ? [w, h] : undefined);
      render();
      let peak = 0;
      for (let i = 4; i < pixels.length; i += 4) if (pixels[i] > pixels[peak]) peak = i;
      const px = (peak / 4) % width + 0.5, py = height - Math.floor(peak / 4 / width) - 0.5;
      const expected = screen(x, y);
      const rx = pixelUnits ? radius : radius * w, ry = pixelUnits ? radius : radius * h;
      const half = [sample(x - rx / 2, y), sample(x, y - ry / 2)];
      const outside = [sample(x - 1.25 * rx, y), sample(x, y - 1.25 * ry)];
      result[key] = { expected: [expected.x, expected.y], peak: [px, py], value: pixels[peak], half, outside };
      check(pixels[peak] > 160 && Math.hypot(px - expected.x, py - expected.y) <= 1.25,
        `${key} peak (${px}, ${py}) at ${pixels[peak]}, expected (${expected.x}, ${expected.y})`);
      check(half.every(v => v > 40 && v < 145) && Math.max(...outside) < 15,
        `${key} half-radius ${half}, outside ${outside}`);
    }
    patch('normal', a);
    light.setNormalTexture(frame(w));
    patch('atlas', b);
    light.setNormalTexture(frame(0));
    light.setKeyLight({ intensity: 0 });
    point('uv', false);
    point('pixels', true);
    if (!local || name === 'Sprite') {
      check(result.frame?.[0] === w && result.frame[1] === h && result.backing.join('x') === '64x32',
        `unexpected frame ${result.frame} or backing ${result.backing}`);
    }
    if (name === 'Clipped') check(result.frame[0] < w && result.frame[1] < h, 'filter was not clipped');
    if (name === 'Padded') check(result.frame[0] === w + 10 && result.frame[1] === h + 10, 'missing padding');
    sprite.filters = null;
    light.destroy();
    sprite.destroy({ texture: true, textureSource: true });
    normal.destroy(true);
    atlas.destroy(true);
  }
  run('Control', 64, 32);
  run('Rectangle', 48, 24);
  run('Sprite', 48, 24, true);
  run('Transformed', 48, 24, true);
  run('Clipped', 48, 24, true);
  run('Padded', 48, 24, true);
  renderer.destroy();
  return report;
}

// Keep the stage alive across a browser GC, without resizing it or retaining the destroyed sources.
async function startSourceCase() {
  const { createPixelStage, ImageSource, Texture } = fixture;
  const host = document.createElement('div');
  host.style.cssText = 'width:96px;height:96px';
  document.body.append(host);
  const stage = await createPixelStage({ host, viewport: { artWidth: 64, artHeight: 64 } });
  // Let the initial ResizeObserver delivery finish before testing fixed-window retention.
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  let layouts = 0;
  stage.onResize(() => { layouts++; });
  function makeSource() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 4;
    return new ImageSource({ resource: canvas });
  }
  const shared = makeSource();
  let ownerNotified = false;
  shared.once('destroy', () => { ownerNotified = true; });
  const baseline = shared.listenerCount('destroy');
  const frame = new Texture({ source: shared });
  stage.trackPixelSource(shared, 'nearest');
  stage.trackPixelSource(frame.source, 'linear');
  frame.destroy(false);
  const listeners = shared.listenerCount('destroy') - baseline;
  const sampling = [shared.scaleMode];
  const expired = [];
  for (let i = 0; i < 128; i++) {
    const source = makeSource();
    const texture = new Texture({ source });
    stage.trackPixelSource(source, 'nearest');
    expired.push(new WeakRef(source));
    texture.destroy(false);
    source.destroy();
  }
  return () => {
    const retained = expired.filter(ref => ref.deref() !== undefined).length;
    const fixedWindowLayouts = layouts;
    host.style.cssText = 'width:128px;height:128px';
    stage.setMode('embedded');
    sampling.push(shared.scaleMode);
    host.style.cssText = 'width:96px;height:96px';
    stage.setMode('fullscreen');
    sampling.push(shared.scaleMode);
    stage.destroy();
    const remainingListeners = shared.listenerCount('destroy') - baseline;
    const ownerStillLive = !shared.destroyed;
    if (ownerStillLive) shared.destroy();
    host.remove();
    return { created: expired.length, retained, fixedWindowLayouts, listeners, sampling,
      remainingListeners, ownerStillLive, ownerNotified };
  };
}

const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
try {
  const page = await browser.newPage({ viewport: { width: 1152, height: 1056 } });
  page.on('console', message => { if (message.type() === 'error') console.error(message.text()); });
  await page.setContent(`<style>
    body { margin: 16px; display: grid; grid-template-columns: 128px repeat(4, 240px); gap: 8px;
           align-items: center; background: #121821; color: white; font: 16px system-ui; }
    canvas { background: #344454; width: 240px; height: 192px; image-rendering: pixelated; }
    </style><strong>WebGL ×3</strong><b>Normal</b><b>Atlas swap</b><b>UV light</b><b>Pixel light</b>`);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const report = { channel, browser: browser.version(), ...await page.evaluate(measure) };
  const finish = await page.evaluateHandle(startSourceCase);
  await page.requestGC();
  const sources = await finish.evaluate(complete => complete());
  await finish.dispose();
  report.sources = sources;
  if (sources.fixedWindowLayouts !== 0 || sources.retained !== 0) {
    report.failures.push(`Fixed window: ${sources.fixedWindowLayouts} layouts, ${sources.retained}/${sources.created} destroyed sources retained`);
  }
  if (sources.listeners !== 1 || sources.remainingListeners !== 0 || !sources.ownerStillLive || !sources.ownerNotified) {
    report.failures.push(`Shared source ownership: ${JSON.stringify(sources)}`);
  }
  if (sources.sampling.join(',') !== 'linear,nearest,linear') {
    report.failures.push(`Shared source sampling at 1.5×, 2×, 1.5×: ${sources.sampling}`);
  }
  mkdirSync(output, { recursive: true });
  await page.screenshot({ path: join(output, 'pixel-light.png'), fullPage: true });
  writeFileSync(join(output, 'pixel-light.json'), JSON.stringify(report, null, 2) + '\n');
  assert.deepEqual(report.failures, []);
  console.log('[pixel-light:verified]', report.renderer, report.webgl, `${report.cases.length} cases`, output);
} finally {
  await browser.close();
}
