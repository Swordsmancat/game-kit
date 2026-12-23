import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { beginCapture } from './tab.mjs';
import { observeDelivery } from './delivery.mjs';
import { readJson, saveJson, sealRun } from './evidence.mjs';
import { recordingOptions, runScript } from './script.mjs';

async function live(page, command, options = {}) {
  const response = await page.evaluate(request => window.__GAME_KIT_DEV__.dispatch(request), { command, ...options });
  if (!response.ok) throw new Error(`${response.error.code} ${response.error.message}`);
  return response.data;
}

export async function capture(root, dir, { game = 'p1-2d-outpost', auto, scenario, seed, start, seconds = '30', viewport, dpr, touch }) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(game)) throw new Error('无效游戏目录');
  if (start && (scenario !== undefined || seed !== undefined)) throw new Error('--start 与 --scenario 或 --seed 不能同时使用');
  if (seed !== undefined && !/^\d+$/.test(seed)) throw new Error('seed 必须是非负整数');
  if (!Number.isInteger(Number(seconds)) || Number(seconds) < 1 || Number(seconds) > 120) throw new Error('手动录制限 1 到 120 秒');
  const { script, pageOptions } = recordingOptions({ game, auto, viewport, dpr, touch });
  const record = start && readJson(start);
  if (start && !record?.configHash) throw new Error('缺失起点参数哈希');
  const folder = ['games', 'experiments'].map(group => join(root, group, game)).find(path => existsSync(join(path, 'index.html')));
  if (!folder) throw new Error(`找不到游戏 ${game}`);
  const errors = [];
  const server = await createServer({ root: folder, server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  const channel = process.env.E2E_CHANNEL ?? 'msedge';
  let browser;
  try {
    await server.listen();
    browser = await chromium.launch({ ...(channel === 'bundled' ? {} : { channel }), headless: Boolean(script),
      args: ['--auto-accept-this-tab-capture', '--enable-webgl', '--use-gl=angle'], ignoreDefaultArgs: ['--mute-audio'] });
    const context = await browser.newContext(pageOptions);
    const finishDelivery = observeDelivery(context, server);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', () => errors.push('游戏页发生未处理异常，请在本机排查控制台'));
    await page.goto(`${server.resolvedUrls.local[0]}?gameKitDev=1`);
    // Navigation can replace the renderer and restore Playwright's emulated focus.
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    await page.waitForFunction(() => Boolean(window.__GAME_KIT_DEV__));
    const info = await live(page, 'inspect', { game });
    if (!info.paused) throw new Error('开发实机必须在暂停状态初始化');
    if (record) await live(page, 'replay.run', { record });
    else await live(page, 'execute', { plan: { scenario, seed: seed === undefined ? undefined : Number(seed), steps: [] } });
    const initial = await live(page, 'replay.record');
    saveJson(join(dir, 'start.json'), initial);
    const recordedAt = new Date().toISOString();
    await page.evaluate(beginCapture, { automated: Boolean(script), prefix: initial.steps.length,
      browser: { channel, version: browser.version(), headless: Boolean(script), touchEmulated: pageOptions.hasTouch } });
    await live(page, 'resume');
    if (script) {
      await runScript(page, session, script, errors);
      await delay(900);
    } else {
      console.error(`录制中，按 F8 提前结束，最多 ${seconds} 秒。`);
      await page.waitForFunction(() => window.playEvidence.stopped, null, { timeout: Number(seconds) * 1000, polling: 100 })
        .catch(error => { if (error.name !== 'TimeoutError') throw error; });
    }
    await live(page, 'pause');
    const [download, { replay, ...timeline }] = await Promise.all([
      page.waitForEvent('download'), page.evaluate(() => window.playEvidence.finish()),
    ]);
    await download.saveAs(join(dir, 'play.webm'));
    saveJson(join(dir, 'replay.json'), replay);
    const delivery = await finishDelivery();
    saveJson(join(dir, 'timeline.json'), { ...timeline, script, delivery, errors });
    return sealRun(dir, { format: 2, game, recordedAt, source: script ? 'auto' : 'manual', errors });
  } finally {
    try { await browser?.close(); } finally { await server.close(); }
  }
}
