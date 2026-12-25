import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { runRegressionCommand } from '../scripts/play-evidence/persona-regression.mjs';

const check = (testId, text) => ({ kind: 'check', testId, text });
const coins = check('coins', '金币 100');
const buy = { kind: 'click', testId: 'buy' };
const debit = { kind: 'check', testId: 'coins', delta: -15 };
const unchanged = { kind: 'check', testId: 'coins', unchanged: true };
const plan = { cases: [{ id: '购买', steps: [coins, buy, debit, check('items', '已有 1')] }] };

function workspace() {
  const root = resolve('test-results');
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, '.regression-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'plan.json'), out = join(dir, 'result.json');
  function run(data, url = 'http://localhost:3000/') {
    writeFileSync(file, JSON.stringify(data));
    return runRegressionCommand(['--url', url, '--plan', file, '--out', out, '--channel', process.env.E2E_CHANNEL ?? 'msedge']);
  }
  return { dir, out, run };
}

async function serve(handler) {
  const server = createServer(handler);
  await new Promise(listening => server.listen(0, '127.0.0.1', listening));
  onTestFinished(() => new Promise(close => server.close(close)));
  return `http://127.0.0.1:${server.address().port}/`;
}

// Both purchase variants issue the same success receipt. Only an independent
// balance check distinguishes a single charge from a double charge.
function shop(_req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><body>
    <output data-testid="coins" id="cash"></output><output data-testid="items" id="stock"></output>
    <button data-testid="buy" id="buy">购买</button><button data-testid="double" id="double">购买</button>
    <output data-testid="prompt" id="menu" hidden>确认</output>
    <output data-testid="scroll" id="scrollState">未滚动</output>
    <output data-testid="pair">库存 1/3</output><output data-testid="hidden" style="opacity:0">成功</output>
    <script>
      const cash = document.getElementById('cash'), stock = document.getElementById('stock');
      const menu = document.getElementById('menu');
      cash.textContent = '金币 ' + (localStorage.coins ?? 100);
      stock.textContent = '已有 0';
      document.addEventListener('click', event => {
        if (!event.isTrusted || !['buy','double'].includes(event.target.id)) return;
        localStorage.coins = event.target.id === 'double' ? 70 : 85;
        cash.textContent = '金币 ' + localStorage.coins;
        stock.textContent = '已有 1';
      });
      oncontextmenu = event => { event.preventDefault(); if (event.isTrusted && event.clientX === 100) menu.hidden = false; };
      onkeydown = event => { if (event.isTrusted && event.key === 'Escape') menu.hidden = true; };
      onwheel = event => {
        if (event.isTrusted && event.clientX === 120 && event.deltaY > 0) document.getElementById('scrollState').textContent = '已滚动';
      };
    </script></body>`);
}

const realBrowser = it.runIf(process.platform === 'win32' || process.env.E2E_CHANNEL);

describe('本地脚本回归', () => {
  it('拒绝外部地址、伪造结果、脚本字段和缺少有效前后检查的路径，不执行计划指定的代码', async () => {
    const { run, dir, out } = workspace();
    const marker = join(dir, 'executed'), code = join(dir, 'controller.mjs');
    writeFileSync(code, `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'executed');`);
    for (const url of ['https://localhost.invalid/', 'http://x@127.0.0.1/', 'file:///tmp/game.html']) {
      await expect(run(plan, url)).rejects.toThrow(/本机/);
    }
    await expect(run({ ...plan, controller: code })).rejects.toThrow(/回归计划/);
    await expect(run({ cases: [plan.cases[0], plan.cases[0]] })).rejects.toThrow(/唯一/);
    for (const steps of [[], [buy], [coins], [coins, buy], [coins, { kind: 'wait', ms: 1 }, coins],
      [coins, buy, { ...debit, ok: true }], [coins, buy, { ...debit, text: '金币 100' }],
      [coins, buy, { kind: 'check', testId: 'unknown', hidden: true }], [coins, buy, coins, unchanged],
      [coins, { kind: 'click', x: 1280, y: 1 }, coins], [coins, { kind: 'evaluate', script: code }, coins]]) {
      await expect(run({ cases: [{ id: '伪造', steps }] })).rejects.toThrow(/回归用例/);
    }
    expect(existsSync(marker)).toBe(false);
    expect(existsSync(out)).toBe(false);
    expect(existsSync(`${out}.frames`)).toBe(false);
  });

  it('保留已有报告和截图目录中的原始证据', async () => {
    const occupied = workspace();
    writeFileSync(occupied.out, 'original');
    await expect(occupied.run(plan)).rejects.toThrow(/已存在/);
    expect(readFileSync(occupied.out, 'utf8')).toBe('original');
    const { run, out } = workspace();
    const folder = `${out}.frames`;
    mkdirSync(folder);
    writeFileSync(join(folder, '1-1.png'), 'original');
    await expect(run(plan)).rejects.toThrow(/已存在/);
    expect(readFileSync(join(folder, '1-1.png'), 'utf8')).toBe('original');
    expect(existsSync(out)).toBe(false);
  });

  realBrowser('用新档分别核对成交、右键后取消不扣款、滚轮响应，并保存逐次实拍和耗时', async () => {
    const { run, out, dir } = workspace();
    const url = await serve(shop);
    const report = await run({ cases: [...plan.cases, { id: '取消', steps: [coins,
      { kind: 'click', button: 'right', x: 100, y: 160 }, check('prompt', '确认'), { kind: 'press', key: 'Escape' },
      { kind: 'check', testId: 'prompt', hidden: true }, unchanged, { kind: 'move', x: 120, y: 160 },
      { kind: 'wheel', dx: 0, dy: 200 }, check('scroll', '已滚动')] }] }, url);
    expect(report).toMatchObject({ ok: true, evidenceSource: 'scripted-regression', failures: [] });
    expect(report.durationMs).toBeGreaterThan(0);
    expect(report.cases.every(entry => entry.ok && entry.durationMs > 0)).toBe(true);
    expect(report.cases[0].steps[2]).toMatchObject({ baselineStep: 1, actual: { text: '金币 85', delta: -15 } });
    expect(report.cases[1].steps[5]).toMatchObject({ baselineStep: 1, actual: { text: '金币 100' } });
    expect(report.evidence).toHaveLength(8);
    for (const { screenshot, sha256 } of report.evidence) {
      const bytes = readFileSync(join(dir, screenshot));
      expect(bytes.subarray(1, 4).toString()).toBe('PNG');
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha256);
    }
    await expect(run(plan, url)).rejects.toThrow(/已存在/);
    expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual(report);
  }, 20_000);

  realBrowser('识别同回执多扣、取消误扣、歧义数字和不可见文字，保留失败画面并继续后续用例', async () => {
    const { run, dir } = workspace();
    const url = await serve(shop);
    const report = await run({ cases: [
      { id: '双扣', steps: [coins, { ...buy, testId: 'double' }, check('items', '已有 1'), debit] },
      { id: '误扣', steps: [coins, buy, unchanged] },
      { id: '歧义', steps: [check('pair', '库存 1/3'), buy, { ...debit, testId: 'pair', delta: 0 }] },
      { id: '不可见', steps: [coins, buy, check('hidden', '成功')] },
      ...plan.cases,
    ] }, url);
    expect(report.ok).toBe(false);
    expect(report.failures.map(f => [f.caseId, f.stepIndex])).toEqual([['双扣', 4], ['误扣', 3], ['歧义', 3], ['不可见', 3]]);
    expect(report.cases[0].steps.at(-1).actual).toMatchObject({ text: '金币 70', delta: -30 });
    expect(report.cases[1].steps.at(-1).actual.text).toBe('金币 85');
    expect(report.cases[2].steps.at(-1).actual.delta).toBeNull();
    expect(report.cases[3].steps.at(-1).actual.state).toBe('hidden');
    expect(report.cases.at(-1).ok).toBe(true);
    for (const failure of report.failures) expect(readFileSync(join(dir, failure.screenshot)).subarray(1, 4).toString()).toBe('PNG');
  }, 20_000);

  realBrowser('本机重定向不能带着浏览器访问其他来源', async () => {
    const { run } = workspace();
    let contacted = false;
    const other = await serve((req, res) => { contacted = true; shop(req, res); });
    const url = await serve((_req, res) => { res.writeHead(302, { location: other }); res.end(); });
    const report = await run(plan, url);
    expect(report.ok).toBe(false);
    expect(report.failures[0]).toMatchObject({ stepIndex: 0, caseId: '购买' });
    expect(contacted).toBe(false);
  }, 15_000);
});
