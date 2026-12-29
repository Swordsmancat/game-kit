import { createServer, optimizeDeps } from 'vite';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { beginCapture, presentationFields } from './tab.mjs';
import { observeDelivery } from './delivery.mjs';
import { measurementWriter } from './measurements.mjs';
import { readJson, saveJson, sealRun } from './evidence.mjs';
import { recordingOptions, runScript } from './script.mjs';
import { captureRevision, entryPage, framework, runtimeIdentity } from './project.mjs';

async function live(page, command, options = {}) {
  const response = await page.evaluate(request => window.__GAME_KIT_DEV__.dispatch(request), { command, ...options });
  if (!response.ok) throw new Error(`${response.error.code} ${response.error.message}`);
  return response.data;
}

async function startRecording(page, game, bridge, scenario, seed, record) {
  if (bridge === 'observe') return {};
  await page.waitForFunction(() => Boolean(window.__GAME_KIT_DEV__)).catch(error => {
    if (error.name !== 'TimeoutError') throw error;
    throw new Error('缺少开发桥，无桥页面请显式使用 --bridge observe（只作观察）');
  });
  if (bridge === 'controlled') {
    const info = await live(page, 'inspect', { game });
    if (!info.paused) throw new Error('开发实机必须在暂停状态初始化');
    if (record) await live(page, 'replay.run', { record });
    else await live(page, 'execute', { plan: { scenario, seed: seed === undefined ? undefined : Number(seed), steps: [] } });
  }
  const progress = await page.evaluate(() => window.__GAME_KIT_DEV__.replayProgress());
  const initial = await live(page, 'replay.record');
  if (!Number.isSafeInteger(progress.generation) || progress.steps !== initial.steps.length || !initial.configHash ||
      (scenario !== undefined && initial.sceneId !== scenario) || (seed !== undefined && initial.seed !== Number(seed))) {
    throw new Error('START_MISMATCH 声明与实际起点不一致');
  }
  return { initial, initialGeneration: progress.generation };
}

async function checkVideo(browser, file) {
  const player = await browser.newPage();
  await player.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  await player.waitForFunction(() => {
    const video = document.querySelector('video');
    if (video?.error) throw new Error('视频无法解码');
    return video?.readyState >= 2 && video.videoWidth && Number.isFinite(video.duration);
  }, null, { timeout: 8000 });
  await player.close();
}

export async function capture(root, dir, options) {
  const { scope, game = scope?.game ?? 'p1-2d-outpost', auto, scenario, seed, start, seconds = '30', viewport, dpr, touch,
    bridge = 'controlled', page: entry = 'index.html', scene, retakeOf, driver, plugins } = options;
  if (driver && (auto || bridge === 'controlled')) throw new Error('项目操作驱动仅用于只读或无桥观察，不能同时指定 --auto');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(game) || (scope && game !== scope.game)) throw new Error('无效游戏目录');
  if (!['controlled', 'readonly', 'observe'].includes(bridge)) throw new Error('无效 --bridge');
  if (start && (scenario !== undefined || seed !== undefined || bridge !== 'controlled')) throw new Error('--start 仅供可控桥，不能同时设置 --scenario 或 --seed');
  if (seed !== undefined && !/^\d+$/.test(seed)) throw new Error('seed 必须是非负整数');
  if (!Number.isInteger(Number(seconds)) || Number(seconds) < 1 || Number(seconds) > 120) throw new Error('手动录制限 1 到 120 秒');
  const plan = recordingOptions({ game, auto, viewport, dpr, touch });
  const { pageOptions } = plan;
  const script = driver ? [] : plan.script;
  const expect = driver ? driver.expect : plan.expect;
  const shots = [];
  const observationOnly = bridge === 'observe';
  if (observationOnly && (scenario || seed !== undefined || expect)) throw new Error('无桥观察不接受规则参数或断言');
  const record = start && readJson(start);
  if (start && !record?.configHash) throw new Error('缺失起点参数哈希');
  const folder = scope?.root ?? ['games', 'experiments'].map(group => join(root, group, game)).find(path => existsSync(join(path, 'index.html')));
  if (!folder) throw new Error(`找不到游戏 ${game}`);
  const pagePath = entryPage(folder, entry, scene);
  const { apiSha256, sdkVersion } = !observationOnly && (scope || root === framework) ? await runtimeIdentity(scope, game) : {};
  const capture = { project: scope?.identity, page: entry, scene, bridge, sdkVersion, apiSha256, toolSha256: captureRevision() };
  const errors = [];
  const server = await createServer({ root: folder, plugins, server: { host: '127.0.0.1', port: 0, watch: null }, logLevel: 'error',
    cacheDir: join(folder, 'node_modules/.vite/play-evidence'), optimizeDeps: { entries: [entry] } });
  // A project route may already use its own Playwright assertions. Loading
  // two copies of the test runner in a single Node process is not supported.
  const chromium = driver?.chromium ?? (await import('@playwright/test')).chromium;
  const channel = process.env.E2E_CHANNEL ?? 'msedge';
  let browser;
  try {
    // Finish the cold prebundle before Vite rewrites imports for the first tab.
    // Otherwise a scan-time URL salt can change every dependent response on run B.
    if (!server.config.optimizeDeps.noDiscovery) await optimizeDeps(server.config);
    await server.listen();
    browser = await chromium.launch({ ...(channel === 'bundled' ? {} : { channel }), headless: Boolean(script),
      args: ['--auto-accept-this-tab-capture', '--enable-webgl', '--use-gl=angle'], ignoreDefaultArgs: ['--mute-audio'] });
    const context = await browser.newContext(pageOptions);
    const finishDelivery = observeDelivery(context, server, scope?.root);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', () => errors.push('游戏页发生未处理异常，请在本机排查控制台'));
    const url = new URL(pagePath, server.resolvedUrls.local[0]);
    if (scene) url.searchParams.set('scene', scene);
    if (!observationOnly) url.searchParams.set('gameKitDev', '1');
    await page.route('**/*', route => {
      const req = route.request();
      if (req.isNavigationRequest() && new URL(req.url()).origin !== url.origin) return route.abort();
      return route.continue();
    });
    await page.goto(url.href);
    if (new URL(page.url()).href !== url.href) throw new Error('录制页发生重定向');
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    const { initial, initialGeneration } = await startRecording(page, game, bridge, scenario, seed, record);
    if (initial) saveJson(join(dir, 'start.json'), initial);
    const measurements = driver && !observationOnly ? measurementWriter(dir, game, scope?.identity, initialGeneration) : undefined;
    const recordedAt = new Date().toISOString();
    capture.settings = await page.evaluate(beginCapture, { automated: Boolean(script), prefix: initial?.steps.length ?? 0,
      observationOnly, initialGeneration, fields: presentationFields,
      browser: { channel, version: browser.version(), headless: Boolean(script), touchEmulated: pageOptions.hasTouch } });
    if (scene && capture.settings.scene && capture.settings.scene !== scene) throw new Error('START_MISMATCH 试玩场景不符');
    if (bridge === 'controlled') await live(page, 'resume');
    if (driver) {
      // Only a trusted Node caller supplies this function. Never execute code
      // referenced by a recording. Keep the interrupted tab for diagnosis.
      try {
        await driver.play({ page, dir, script, shots, measure: measurements?.measure });
      } catch (error) {
        console.error(error.message);
        errors.push(`项目路线在第 ${script.length} 次输入后中断`);
      }
    } else if (script) {
      await runScript(page, session, script, errors);
    } else {
      console.error(`录制中，按 F8 提前结束，最多 ${seconds} 秒。`);
      await page.waitForFunction(() => window.playEvidence.stopped, null, { timeout: Number(seconds) * 1000, polling: 100 })
        .catch(error => { if (error.name !== 'TimeoutError') throw error; });
    }
    // Project drivers can also finish before Chromium has encoded the first frame.
    // Keep the same final observation window for both automated entry points.
    if (script) await delay(900);
    if (bridge === 'controlled') await live(page, 'pause');
    const [download, { replay, interrupted, endSettings, ...timeline }] = await Promise.all([
      page.waitForEvent('download'), page.evaluate(() => window.playEvidence.finish()),
    ]);
    const file = join(dir, 'play.webm');
    await download.saveAs(file);
    const delivery = await finishDelivery();
    if (interrupted) errors.push(interrupted);
    if (replay) saveJson(join(dir, 'replay.json'), replay);
    if (driver && replay && !errors.length) {
      try {
        await driver.verify?.({ page, initial, replay });
      } catch (error) {
        console.error(error.message);
        errors.push('项目起点或结算记录不符合预期');
      }
    }
    saveJson(join(dir, 'timeline.json'), { ...timeline, capture, endSettings, retakeOf, script, expect, delivery, errors,
      ...(driver && { trial: driver.trial, shots }),
      ...(measurements?.receipts.length && { measurements: measurements.receipts }) });
    await checkVideo(browser, file);
    if (interrupted) throw new Error(`RUN_FAILED ${interrupted}`);
    const source = script ? 'auto' : 'manual';
    if (observationOnly) {
      await driver?.analyze?.(browser);
      const report = { game, recordedAt, source, status: 'observation-only', errors };
      saveJson(join(dir, 'observation.json'), report);
      return report;
    }
    return sealRun(dir, { format: 2, game, recordedAt, source, errors });
  } finally {
    try { await browser?.close(); } finally { await server.close(); }
  }
}
