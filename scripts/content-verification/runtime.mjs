import assert from 'node:assert/strict';
import { renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { discoverWorkspaceAliases } from '../workspaceAliases.mjs';
import { entryPage, framework } from '../play-evidence/project.mjs';
import { digest } from '../play-evidence/measurements.mjs';

export class Unverified extends Error {}

export const viewports = [{ width: 1280, height: 800 }, { width: 375, height: 812 }, { width: 844, height: 390 }];

export function openRuntime({ root, game, cache, dir, source, before, modules, session, last }) {
  const timings = { serverMs: 0, browserMs: 0, startupMs: 0, playMs: 0, searchMs: 0,
    navigationMs: 0, screenshotMs: 0, entries: 0, reuses: 0, screenshots: 0,
    launches: 0, browserReuses: 0, navigations: 0, routeReuses: 0 };
  function timedSearch(search) {
    const started = performance.now();
    try { return search(); } finally { timings.searchMs += performance.now() - started; }
  }
  const alias = discoverWorkspaceAliases(framework);
  async function load(old) {
    const { build } = await import('esbuild');
    const outfile = join(cache, old ? 'before.mjs' : 'rules.mjs');
    await build({
      stdin: { contents: modules.map(name => `export * from '${name}';`).join('\n') +
        (game === 'p1-2d-outpost' && source === 'src/core/shop.json' && !old
          ? `\nexport { OUTPOST_PARAMETER_SCHEMA } from './src/dev/adapter.ts';` : ''), resolveDir: root },
      outfile, bundle: true, platform: 'node', format: 'esm', target: 'node22', packages: 'external', alias, logLevel: 'silent',
      plugins: old ? [{ name: 'prior-content', setup(builder) {
        builder.onLoad({ filter: /\.json$/ }, ({ path }) => path === resolve(root, source)
          ? { contents: JSON.stringify(before), loader: 'json' } : undefined);
      } }] : [],
    });
    return import(pathToFileURL(outfile).href);
  }
  let server, startup, current, prior;
  async function startServer(entry) {
    const { createServer } = await import('vite');
    server = await createServer({ root, configFile: false, cacheDir: join(cache, 'vite'), logLevel: 'silent',
      // Use Vite's default port and next-free selection. Port 0 can select browser-blocked ports such as 6697.
      server: { host: '127.0.0.1', watch: null, hmr: false, fs: { allow: [root, framework, cache] } },
      // Copies outside this workspace retain relative ../../tsconfig.* references.
      oxc: { tsconfig: join(framework, 'tsconfig.base.json') },
      resolve: { alias }, optimizeDeps: { entries: [entry], rolldownOptions: { tsconfig: false } } });
    await server.listen();
  }
  async function startBrowser() {
    if (session.browser?.isConnected()) {
      timings.browserReuses++;
      return;
    }
    const launching = performance.now();
    const channel = process.env.E2E_CHANNEL ?? 'msedge';
    try {
      const { chromium } = await import('@playwright/test');
      session.browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
      timings.launches++;
    } catch (error) { throw new Unverified(`浏览器启动失败 ${error.message}`); }
    finally { timings.browserMs = performance.now() - launching; }
  }
  async function start(entry) {
    const began = performance.now();
    // Wait for both even on failure so close() cannot miss a late browser or listener.
    const results = await Promise.allSettled([
      startServer(entry).finally(() => { timings.serverMs = performance.now() - began; }), startBrowser(),
    ]);
    timings.startupMs = performance.now() - began;
    for (const result of results) if (result.status === 'rejected') throw result.reason;
  }
  async function shot(page, samples) {
    const name = `view-${++timings.screenshots}.png`;
    const started = performance.now();
    try {
      const bytes = await page.screenshot({ path: join(dir, name), scale: 'css' });
      samples.push({ image: name, sha256: digest(bytes), viewport: page.viewportSize() });
    } finally { timings.screenshotMs += performance.now() - started; }
  }
  async function openPage() {
    // Browser.newPage creates a private context and closes it with the page.
    const page = await session.browser.newPage({ viewport: viewports[0] });
    page.on('framenavigated', frame => { if (frame === page.mainFrame()) timings.navigations++; });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400 && response.request().resourceType() === 'script') {
        errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
      }
    });
    return { page, errors };
  }
  // Each project has one reusable route per verification. Purchases, saves and audio stay isolated.
  let shared;
  async function closePage(page) {
    const began = performance.now();
    try { await page.close(); }
    finally { timings.pageCloseMs = (timings.pageCloseMs ?? 0) + performance.now() - began; }
  }
  async function visit(samples, run, { reuse = false, keep = reuse, init, entry = 'index.html', query, prepare } = {}) {
    const path = entryPage(root, entry);
    await (startup ??= start(path));
    const url = new URL(path === 'index.html' ? '/' : path, server.resolvedUrls.local[0]);
    if (query) url.search = new URLSearchParams(query).toString();
    const started = performance.now(), search = timings.searchMs;
    const resumed = reuse && shared?.entry === url.href;
    if (shared && !resumed && keep) {
      await closePage(shared.page);
      shared = undefined;
    }
    const session = resumed ? shared : await openPage();
    const { page, errors } = session;
    if (resumed) shared = undefined;
    try {
      if (resumed) {
        timings.reuses++;
        assert.deepEqual(errors, [], '页面在检查之间发生异常');
      } else {
        session.entry = url.href;
        if (init) await page.addInitScript(init);
        if (prepare) await prepare(page);
        const began = performance.now();
        timings.entries++;
        const response = await page.goto(url.href);
        timings.navigationMs += performance.now() - began;
        assert.ok(response.ok(), `入口返回 ${response.status()}`);
        assert.deepEqual(errors, [], '入口脚本加载失败');
      }
      const result = await run(page, resumed);
      assert.deepEqual(errors, [], '页面异常');
      if (keep) shared = session;
      return result;
    } catch (error) {
      samples.push({ errors });
      if (!page.isClosed()) await shot(page, samples);
      throw error;
    } finally {
      timings.playMs += performance.now() - started - (timings.searchMs - search);
      if (shared !== session) await closePage(page);
    }
  }
  return {
    rules: () => current ??= load(false), oldRules: () => prior ??= load(true), visit, shot,
    timedSearch, timings,
    // A checkpoint is a partial observation. Only the completed report gives a verdict.
    progress(value) {
      const partial = join(dir, 'progress.tmp');
      writeFileSync(partial, JSON.stringify({ complete: false, game, source, ...value }) + '\n');
      renameSync(partial, join(dir, 'progress.json'));
    },
    async close() {
      try { if (shared) await closePage(shared.page); }
      finally {
        const began = performance.now();
        try {
          if (last && session.browser) {
            await session.browser.close();
            session.browser = undefined;
          }
        }
        finally {
          const stopped = performance.now();
          timings.browserCloseMs = stopped - began;
          await server?.close();
          timings.serverCloseMs = performance.now() - stopped;
        }
      }
    },
  };
}

// Inspect the visible target and five hit points on it, including disabled controls.
export async function probe(locator, samples, expected) {
  const observation = await locator.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    const visible = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const fits = width > 0 && height > 0 && x >= 0 && y >= 0 && x + width <= innerWidth && y + height <= innerHeight &&
      el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1;
    const blocked = [];
    for (const [u, v] of [[.5,.5], [.2,.25], [.8,.25], [.2,.75], [.8,.75]]) {
      const hit = document.elementFromPoint(x + width * u, y + height * v);
      if (!el.contains(hit)) blocked.push(hit?.id || hit?.dataset.testid || hit?.localName || 'outside');
    }
    return { target: el.id || el.dataset.testid, text: el.innerText.trim(), color: getComputedStyle(el).color,
      visible, fits, blocked, disabled: el.matches(':disabled'), x, y, width, height };
  });
  samples.push(observation);
  assert.ok(observation.visible && observation.fits, `${observation.target} 隐藏、裁切或越界`);
  assert.deepEqual(observation.blocked, [], `${observation.target} 部分点位被遮挡`);
  if (expected !== undefined) assert.equal(observation.text, expected);
  return observation;
}
