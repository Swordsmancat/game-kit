import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { entryPage } from './project.mjs';
import { readJson, saveJson } from './evidence.mjs';
import { compareStaticDelivery, lockStaticDirectory, sealStaticDelivery, viteDependencies } from './static-package.mjs';

// No listening socket, Vite transforms, SPA fallback, or network passthrough. Playwright
// supplies MIME types for the real files. Verify the completed responses separately.
const origin = 'https://release.invalid';
async function observe(context, root, files, url) {
  const pending = new Set();
  const reads = [];
  const loaded = new Set();
  let failure;
  const fail = reason => { failure ??= reason; };
  function pathOf(request) {
    const resource = new URL(request.url());
    if (resource.origin !== origin || request.method() !== 'GET' || resource.username || resource.password ||
        resource.searchParams.has('gameKitDev') || (request.isNavigationRequest() && request.url() !== url)) return;
    const path = decodeURIComponent(resource.pathname.slice(1));
    if (files.has(path) && !/^@(vite|fs|id)\//.test(path)) return path;
  }
  await context.route(/.*/, async route => {
    try {
      const path = pathOf(route.request());
      if (path) {
        const file = join(root, path);
        if (realpathSync(file) === file) return await route.fulfill({ path: file });
      }
      fail('请求越界、产物缺失或使用了开发入口');
    } catch { fail('静态资源读取失败'); }
    await route.abort('blockedbyclient');
  });
  await context.routeWebSocket(/.*/, socket => {
    fail('成品静态路线不允许 WebSocket');
    return socket.close();
  });
  context.on('request', request => pending.add(request));
  context.on('requestfailed', () => fail('静态资源请求失败'));
  context.on('requestfinished', request => {
    pending.delete(request);
    reads.push(collect(request).catch(() => fail('无法核对静态资源响应')));
  });
  async function collect(request) {
    const path = pathOf(request);
    const response = await request.response();
    if (!path || response.status() !== 200 || response.fromServiceWorker() ||
        createHash('sha256').update(await response.body()).digest('hex') !== files.get(path)) {
      fail('静态响应与成品文件不符');
    } else loaded.add(path);
  }
  context.on('weberror', () => fail('游戏页发生未处理异常'));
  context.on('console', message => { if (message.type() === 'error') fail('游戏页控制台报错'); });
  const page = await context.newPage();
  context.on('page', () => fail('成品路线打开了新页面'));
  page.on('framenavigated', frame => { if (frame.url() !== url) fail('成品入口发生跳转'); });
  page.setDefaultTimeout(8000);
  async function check() {
    if (failure) throw new Error(failure);
    if (page.url() !== url) throw new Error('成品入口发生跳转');
    if (await page.evaluate(() => '__GAME_KIT_DEV__' in window)) throw new Error('成品页启用了开发桥');
  }
  await page.goto(url);
  await check();
  return { page, check, async finish() {
    await page.waitForLoadState('networkidle');
    await check();
    const completed = reads.length;
    await Promise.all(reads);
    await context.close();
    if (failure) throw new Error(failure);
    if (pending.size || reads.length !== completed) throw new Error('静态资源请求未完成');
    return [...loaded].sort();
  } };
}

// Only a trusted local caller supplies the driver. Its UI operations cannot write
// storage, call a bridge, navigate away, or inject state into the tab.
export async function captureStaticDelivery(directory, driver, session) {
  if (typeof driver?.id !== 'string' || !driver.id.trim() || typeof driver.play !== 'function' ||
      typeof driver.verify !== 'function') throw new Error('需要项目路线 id、play 与独立 verify 判据');
  const root = realpathSync(directory);
  const entry = driver.entry ?? 'index.html';
  const url = `${origin}/${entryPage(root, entry)}`;
  const bundle = await lockStaticDirectory(root);
  const files = new Map(bundle.files.map(file => [file.path, file.sha256]));
  const dependencies = viteDependencies(root, files);
  const channel = session?.channel ?? process.env.E2E_CHANNEL ?? 'msedge';
  const browser = session?.browser ?? await (await import('@playwright/test')).chromium.launch({
    ...(channel === 'bundled' ? {} : { channel }), headless: true,
  });
  let context;
  try {
    context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
    const { page, check, finish } = await observe(context, root, files, url);
    const actions = [];
    let observed = false;
    const result = await driver.play({
      async click(testId) {
        if (typeof testId !== 'string' || !testId) throw new Error('操作需要明确的 testId');
        await page.getByTestId(testId).click();
        await check();
        actions.push({ click: testId });
        observed = false;
      },
      async text(testId) {
        const field = page.getByTestId(testId);
        await field.waitFor({ state: 'visible' });
        const value = (await field.innerText()).trim();
        if (value) observed = true;
        return value;
      },
    });
    if (!actions.length || !observed || await driver.verify(result) !== true) throw new Error('缺少操作、操作后观察或判据未通过');
    const loaded = await finish();
    context = undefined;
    if ((await lockStaticDirectory(root)).sha256 !== bundle.sha256) throw new Error('验收期间成品目录发生变更');
    return sealStaticDelivery({ kind: 'static', status: 'passed', browser: { channel, version: browser.version() },
      bundle, entry, route: driver.id, actions, loaded, result, dependencies });
  } finally {
    if (session) await context?.close();
    else await browser.close();
  }
}

function outside(root, target) {
  const path = relative(root, target);
  if (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`)) throw new Error('路线与验收报告须在成品目录外');
}

async function main() {
  const { values: { dir, route, out, baseline } } = parseArgs({ options: {
    dir: { type: 'string' }, route: { type: 'string' }, out: { type: 'string' }, baseline: { type: 'string' },
  } });
  if (!dir || !route) throw new Error('需要 --dir 成品目录 --route 可信本地项目路线.mjs [--out 新记录.json] [--baseline 旧记录.json]');
  const root = realpathSync(dir);
  const script = realpathSync(route);
  outside(root, script);
  if (out !== undefined) outside(root, realpathSync(dirname(out)));
  const previous = baseline !== undefined && readJson(baseline);
  const { default: driver } = await import(pathToFileURL(script).href);
  const run = await captureStaticDelivery(root, driver);
  const comparison = baseline !== undefined && compareStaticDelivery(previous, run);
  if (out !== undefined) saveJson(out, run);
  console.log(JSON.stringify(comparison ? { run, comparison } : run, null, 2));
  if (comparison && Object.values(comparison).includes('changed')) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
