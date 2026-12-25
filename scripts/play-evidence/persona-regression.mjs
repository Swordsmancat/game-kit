import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { prepareGameKitBundle } from '../gameKitBuild.mjs';
import { saveJson } from './evidence.mjs';
import { resumeWorkbench } from './persona-workbench.mjs';

export const regressionUsage = 'regress --url LOCAL_URL --plan FILE --out NEW_FILE [--channel msedge]';

const only = (value, keys) => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).every(key => keys.includes(key));
const text = value => typeof value === 'string' && value.trim() && value.length <= 512;
const elapsed = start => Math.round(performance.now() - start);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
let cachedApi;

async function loadApi() {
  if (!cachedApi) {
    const file = await prepareGameKitBundle(resolve(import.meta.dirname, '../..'), 'api');
    cachedApi = await import(pathToFileURL(file).href);
  }
  return cachedApi;
}

function validatePlan(plan, validateAction) {
  if (!only(plan, ['viewport', 'cases']) || !Array.isArray(plan.cases) || !plan.cases.length || plan.cases.length > 50) {
    throw new Error('回归计划需要 1–50 个 cases，仅可另设 viewport');
  }
  const { viewport = { width: 1280, height: 720 } } = plan;
  if (!only(viewport, ['width', 'height']) || ![viewport.width, viewport.height].every(n => Number.isInteger(n) && n > 0 && n <= 4096)) {
    throw new Error('viewport 的 width 和 height 须为 1–4096 的整数');
  }
  const ids = new Set();
  let totalSteps = 0, waitMs = 0;
  for (const entry of plan.cases) {
    if (!only(entry, ['id', 'steps']) || !text(entry.id) || ids.has(entry.id) || !Array.isArray(entry.steps)) {
      throw new Error('每个回归用例需要唯一非空 id 和 steps 数组');
    }
    ids.add(entry.id);
    totalSteps += entry.steps.length;
    if (totalSteps > 500) throw new Error('回归计划总步数不能超过 500');
    const previous = new Map();
    let inputs = 0;
    for (const [index, step] of entry.steps.entries()) {
      const fail = reason => { throw new Error(`回归用例 #${ids.size} 第 ${index + 1} 步：${reason}`); };
      if (step?.kind === 'check') {
        const { testId, text: expected, delta, unchanged, hidden } = step;
        if (!only(step, ['kind', 'testId', 'text', 'delta', 'unchanged', 'hidden']) || !text(testId) ||
            Object.keys(step).length !== 3 || !(text(expected) || Number.isSafeInteger(delta) || unchanged === true || hidden === true)) {
          fail('check 需要 testId，以及非空 text、整数 delta、unchanged:true 或 hidden:true 四选一');
        }
        if (expected === undefined && !(previous.get(testId) < inputs)) fail('比较须有同一目标的可见基线和后续主动输入');
        if (hidden) previous.delete(testId);
        else previous.set(testId, inputs);
        continue;
      }
      if (step?.kind === 'click' && step.testId !== undefined) {
        if (!only(step, ['kind', 'testId', 'button']) || !text(step.testId) ||
            validateAction({ kind: 'click', x: 0, y: 0, button: step.button })) fail('按 testId 点击的参数无效');
      } else if (typeof step?.kind !== 'string' || validateAction(step) || step.x >= viewport.width || step.y >= viewport.height ||
          (step.kind === 'wheel' && !step.dx && !step.dy)) {
        fail('物理输入无效或超出视口');
      }
      if (step.kind === 'wait') {
        waitMs += step.ms;
        if (waitMs > 60_000) fail('计划累计等待不能超过 60 秒');
      } else {
        if (!previous.size && !inputs) fail('输入前须先用 check 核对起点文字');
        if (step.kind !== 'move') inputs++;
      }
    }
    if (!inputs || entry.steps.at(-1)?.kind !== 'check') throw new Error(`回归用例 #${ids.size} 须有主动输入并以 check 核对结果`);
  }
  return viewport;
}

// A delta is meaningful only for one integer in an otherwise stable label. Do not
// silently pick the first number in e.g. a price/quantity pair or round currency.
function integerDelta(before, after) {
  const label = /^([^\d+−-]*)(-?\d+)(\D*)$/u;
  const a = label.exec(before), b = label.exec(after);
  if (!a || !b || a[1] !== b[1] || a[3] !== b[3]) return null;
  const from = Number(a[2]), to = Number(b[2]);
  return [from, to, to - from].every(Number.isSafeInteger) ? to - from : null;
}

// Test IDs are literal values, not selectors or snippets from the plan. Never
// scroll a covered/off-screen purchase button into view to make a check succeed.
function observe(page, testId) {
  return page.getByTestId(testId).evaluateAll(elements => {
    if (elements.length !== 1) return { state: elements.length ? 'ambiguous' : 'missing' };
    const el = elements[0];
    const rect = el.getBoundingClientRect();
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || !rect.width || !rect.height ||
        rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) return { state: 'hidden' };
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const center = document.elementFromPoint(x, y);
    const hit = el.contains(center);
    if (!center || (!hit && getComputedStyle(el).pointerEvents !== 'none')) return { state: 'obscured' };
    const text = el.innerText?.trim() ?? '';
    return { state: 'visible', text: text.length > 512 ? null : text, x, y, hit };
  });
}

function matches(step, actual, previous) {
  if (step.hidden) return actual.state === 'missing' || actual.state === 'hidden';
  if (actual.state !== 'visible' || !actual.text) return false;
  if (step.text !== undefined) return actual.text === step.text;
  if (step.unchanged) return actual.text === previous.text;
  actual.delta = integerDelta(previous.text, actual.text);
  return actual.delta === step.delta;
}

// Playwright's route.continue follows server redirects without another route
// callback. Fetch only same-origin resources and never follow a redirect here.
async function localOnly(context, target) {
  await context.route('**/*', async route => {
    if (new URL(route.request().url()).origin !== target.origin) return route.abort();
    const response = await route.fetch({ maxRedirects: 0, timeout: 10_000 }).catch(() => null);
    if (!response) return route.abort();
    try {
      if (response.status() >= 300 && response.status() < 400 && response.headers().location) return await route.abort();
      await route.fulfill({ response });
    } finally {
      await response.dispose();
    }
  });
  const socketOrigin = target.origin.replace(/^http/, 'ws');
  await context.routeWebSocket('**/*', socket => {
    if (new URL(socket.url()).origin === socketOrigin) socket.connectToServer();
    else return socket.close();
  });
}

async function runCase(browser, api, target, viewport, entry, caseIndex, frames, report) {
  const start = performance.now();
  const context = await browser.newContext({ viewport, acceptDownloads: false, serviceWorkers: 'block' });
  const result = { id: entry.id, ok: false, steps: [] };
  const previous = new Map();
  let page, stepIndex = 0, pageError = false;
  let reason = '无法加载本地游戏';
  async function capture() {
    const file = `${caseIndex}-${stepIndex}.png`;
    const image = await page.screenshot({ timeout: 5000 });
    writeFileSync(join(frames, file), image, { flag: 'wx' });
    const screenshot = `${basename(frames)}/${file}`;
    report.evidence.push({ caseId: entry.id, stepIndex, screenshot, sha256: hash(image) });
    return screenshot;
  }
  try {
    await localOnly(context, target);
    page = await context.newPage();
    page.on('pageerror', () => { pageError = true; });
    const response = await page.goto(target.href, { waitUntil: 'load', timeout: 15_000 });
    if (!response?.ok() || new URL(page.url()).origin !== target.origin) return result;
    await resumeWorkbench(page, target);
    const driver = await api.createCdpPlaytestDriver(page);
    let settle = false;
    for (const step of entry.steps) {
      stepIndex++;
      const record = { stepIndex, step, elapsedMs: elapsed(start), ok: false };
      result.steps.push(record);
      if (step.kind === 'check') {
        reason = '界面检查失败';
        if (stepIndex === 1) {
          await page.getByTestId(step.testId).waitFor({ state: 'visible', timeout: 3000 });
        }
        if (settle) await delay(100);
        settle = false;
        record.actual = await observe(page, step.testId);
        const baseline = previous.get(step.testId);
        if (baseline) record.baselineStep = baseline.stepIndex;
        record.observedMs = elapsed(start);
        const passed = matches(step, record.actual, baseline);
        record.screenshot = await capture();
        if (!passed) break;
        if (step.hidden) previous.delete(step.testId);
        else previous.set(step.testId, { stepIndex, text: record.actual.text });
      } else {
        reason = '物理输入失败';
        let action = step;
        if (step.kind === 'click' && step.testId !== undefined) {
          const observed = await observe(page, step.testId);
          if (!observed.hit) { reason = '点击目标不唯一、不可见或中心被遮挡'; break; }
          action = { kind: 'click', x: observed.x, y: observed.y, button: step.button };
          record.point = { x: observed.x, y: observed.y };
        }
        await driver.performInput(action);
        settle = step.kind !== 'wait';
      }
      if (pageError || new URL(page.url()).origin !== target.origin) { reason = '页面发生异常或离开本地游戏'; break; }
      record.ok = true;
    }
    result.ok = result.steps.at(-1)?.ok === true && stepIndex === entry.steps.length;
  } catch (error) {
    // File errors belong to the command, not the game's regression results.
    if (error.code && error.syscall) throw error;
    reason = `${reason}（浏览器操作或取证中断）`;
  } finally {
    if (!result.ok) {
      let screenshot = result.steps.at(-1)?.screenshot;
      if (!screenshot && page && !page.isClosed()) {
        try { screenshot = await capture(); } catch { reason += '，未能保存截图'; }
      }
      report.failures.push({ caseId: entry.id, stepIndex, reason, screenshot });
    }
    await context.close();
    result.durationMs = elapsed(start);
  }
  return result;
}

export async function runRegressionCommand(args) {
  const start = performance.now();
  const options = Object.fromEntries(['url', 'plan', 'out', 'channel'].map(key => [key, { type: 'string' }]));
  const { values, tokens } = parseArgs({ args, options, tokens: true });
  const { url, plan, out, channel = 'msedge' } = values;
  if (!url || !plan || !out || tokens.length !== Object.keys(values).length ||
      !/^(bundled|chromium|(?:msedge|chrome)(?:-beta|-dev|-canary)?)$/.test(channel)) {
    throw new Error(regressionUsage);
  }
  const target = URL.parse(url);
  if (!target || !['http:', 'https:'].includes(target.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) ||
      target.username || target.password) throw new Error('只允许无凭据的本机 HTTP(S) 游戏地址');
  const frames = `${resolve(out)}.frames`;
  if (lstatSync(out, { throwIfNoEntry: false }) || lstatSync(frames, { throwIfNoEntry: false })) throw new Error('报告文件或截图目录已存在');
  const bytes = readFileSync(plan);
  let data;
  try { data = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, '')); }
  catch { throw new Error('回归计划须为合法 JSON'); }
  const api = await loadApi();
  const viewport = validatePlan(data, api.validatePlaytestAction);
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
  const report = { version: 1, evidenceSource: 'scripted-regression', planSha256: hash(bytes), viewport,
    channel, browserVersion: browser.version(), cases: [], failures: [], evidence: [] };
  try {
    mkdirSync(dirname(frames), { recursive: true });
    mkdirSync(frames);
    for (const [index, entry] of data.cases.entries()) {
      report.cases.push(await runCase(browser, api, target, viewport, entry, index + 1, frames, report));
    }
  } finally {
    await browser.close();
  }
  report.ok = !report.failures.length;
  report.durationMs = elapsed(start);
  saveJson(out, report);
  return report;
}
