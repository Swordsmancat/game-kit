import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const run = promisify(execFile);
const root = resolve(import.meta.dirname, '..');
const evidence = join(root, 'test-results', 'game-tools-live');
mkdirSync(evidence, { recursive: true });
const artifacts = mkdtempSync(join(evidence, 'run-'));
const profile = mkdtempSync(join(tmpdir(), 'game-kit-browser-'));
const outpost = 'p1-2d-outpost';
const explorer = 'p1-3d-explorer';
const channel = process.env.E2E_CHANNEL ?? 'msedge';

async function cli(args, input, expectedExit = 0) {
  const inputArgs = [];
  if (input) {
    const file = join(artifacts, `${input.name}.json`);
    writeFileSync(file, JSON.stringify(input.value));
    inputArgs.push(`--${input.name}`, file);
  }
  const { stdout } = await run(process.execPath, ['scripts/game-kit.mjs', ...args, ...inputArgs, '--artifact-dir', artifacts],
    { cwd: root, timeout: 15000 }).catch(err => {
    if (err.code !== expectedExit || !err.stdout) throw err;
    return err;
  });
  const response = JSON.parse(stdout);
  assert.equal(response.ok, !expectedExit, JSON.stringify(response.error));
  return response;
}

async function verifyScene(context, cdp, game, steps) {
  const server = await createServer({ root: join(root, game === explorer ? 'experiments' : 'games', game),
    server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.setDefaultTimeout(8000);
  const visual = (args, input, exit) => cli([...args, '--game', game, '--mode', 'visual', '--cdp', cdp], input, exit);
  try {
    await server.listen();
    const url = server.resolvedUrls.local[0];
    const plan = { name: 'plan', value: { steps } };
    const headless = await cli(['execute', '--game', game, '--include-repro'], plan);
    const record = { name: 'record', value: headless.data.repro };
    await page.goto(`${url}?gameKitDev=1`);
    await page.waitForFunction(() => Boolean(window.__GAME_KIT_DEV__));
    const storage = () => page.evaluate(() => JSON.stringify(localStorage));
    assert.equal(await storage(), '{}');
    const info = await visual(['inspect']);
    assert.equal(info.data.paused, true);
    assert.deepEqual(info.data.modes, ['visual']);
    assert(info.data.commands.some(command => command.id === 'capture'));
    await visual(['replay', 'run', '--expected-revision', String(info.revision)], record);
    const capture = await visual(['capture']);
    assert.equal(readFileSync(capture.artifacts.screenshot).toString('ascii', 1, 4), 'PNG');
    const before = capture.data;
    const broken = { ...record.value, configHash: 'wrong' };
    const refused = await visual(['replay', 'run'], { name: 'record', value: broken }, 2);
    assert.equal(refused.error.code, 'VERSION_MISMATCH');
    assert.deepEqual((await visual(['state'])).data, before);
    if (game === outpost) {
      const readHud = async () => JSON.parse(await page.getByTestId('outpost-debug').textContent());
      assert.equal((await readHud()).gold, 35);
      assert.deepEqual((await readHud()).bag, ['relic-compass']);
      await page.getByTestId('btn-buy-ember-flask').click();
      assert.equal((await readHud()).gold, 35);
      await visual(['resume']);
      await visual(['execute'], plan, 2);
      await page.getByTestId('btn-buy-ember-flask').click();
      await page.getByTestId('btn-lang').click();
      await visual(['pause']);
      assert.equal((await readHud()).gold, 15);
      const manual = await visual(['replay', 'record']);
      assert.equal(manual.data.steps.at(-1).input.itemId, 'ember-flask');
      const replay = await cli(['replay', 'run', '--game', game, '--record', manual.artifacts.repro]);
      assert.equal(replay.data.finalState.gold, 15);
      assert.equal(replay.data.verifiedCheckpoints, true);
      await visual(['execute'], { name: 'plan', value: { steps: [{ action: { kind: 'decide', decision: 'harvest' } }] } });
      assert.equal((await readHud()).turn, 2);
      assert.equal(await storage(), '{}');
      await page.goto(`${url}?repro=outpost-buy&record=${encodeURIComponent(JSON.stringify(manual.data))}`);
      assert.equal(JSON.parse(await page.getByTestId('repro-summary').textContent()).ok, true);
      assert.match(await page.getByTestId('repro-scene-bag').textContent(), /ember-flask/);
      assert.equal(await page.evaluate(() => '__GAME_KIT_DEV__' in window), false);
    } else {
      const hud = JSON.parse(await page.getByTestId('explorer-metrics').textContent());
      assert.equal(hud.state.zone, 'sanctum');
      assert(hud.loadedZones.includes('sanctum'));
      assert.deepEqual(hud.state.bag, ['sun-shard']);
      assert.equal(hud.sunShardVisible, false);
      assert.equal(hud.state.cameraYaw, 0.25);
      await visual(['resume']);
      await page.keyboard.down('KeyD');
      try {
        await page.waitForFunction(x => JSON.parse(document.querySelector('#metrics').textContent).state.x > x, hud.state.x);
      } finally {
        await page.keyboard.up('KeyD');
      }
      await visual(['pause']);
      const continued = await visual(['replay', 'record']);
      const replay = await cli(['replay', 'run', '--game', game, '--record', continued.artifacts.repro]);
      assert(replay.data.finalState.x > hud.state.x);
      assert.deepEqual(replay.data.finalState.bag, ['sun-shard']);
      assert.equal(await storage(), '{}');
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ game, screenshot: capture.artifacts.screenshot, headlessRepro: headless.artifacts.repro }));
  } finally {
    await page.close();
    await server.close();
  }
}

try {
  const context = await chromium.launchPersistentContext(profile, {
    ...(channel === 'bundled' ? {} : { channel }), headless: true,
    args: ['--remote-debugging-port=0', '--enable-webgl', '--use-gl=angle'],
  });
  try {
    const port = readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split(/\r?\n/)[0];
    const cdp = `http://127.0.0.1:${port}`;
    await verifyScene(context, cdp, outpost, [
      { tune: { 'opening.merchant.bonusGold': 30 } },
      { action: { kind: 'choose_opening', doctrine: 'merchant' } },
      { action: { kind: 'buy_item', itemId: 'relic-compass' } },
    ]);
    const move = { action: { kind: 'step', moveX: 1, moveZ: 0, yawDelta: 0, stepSec: .05 } };
    await verifyScene(context, cdp, explorer, [
      ...Array(10).fill(move), { action: { kind: 'interact' } }, ...Array(16).fill(move),
      { action: { ...move.action, yawDelta: .25 } },
    ]);
  } finally {
    await context.close();
  }
} finally {
  rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
}
