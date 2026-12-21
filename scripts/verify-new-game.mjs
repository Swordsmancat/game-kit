// Opt-in real browser check: node scripts/verify-new-game.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { build, createServer, preview } from 'vite';
import { prepareGameKitBundle } from './gameKitBuild.mjs';

const repo = resolve(import.meta.dirname, '..');
const workspace = mkdtempSync(join(repo, '.scaffold-'));
const channel = process.env.E2E_CHANNEL ?? 'msedge';
const host = '127.0.0.1';
const game = 'with-tools';

function generate(slug, ...flags) {
  const root = join(workspace, 'games', slug);
  execFileSync(process.execPath, [join(repo, 'scripts/new-game.mjs'), slug, '--out', root, ...flags]);
  return root;
}

async function checkProduction(browser, root) {
  const config = { root, logLevel: 'error' };
  const result = await build(config);
  for (const chunk of result.output) {
    if (chunk.type === 'chunk') {
      for (const id of chunk.moduleIds) assert.doesNotMatch(id, /[\\/](src[\\/]dev|plugin-dev-console|plugin-dev-workbench)[\\/]/);
    }
  }
  const server = await preview({ ...config, preview: { host, port: 0 } });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    await page.goto(`${server.resolvedUrls.local[0]}?gameKitDev=1&stage=standard&sheet=audio&repro=standard`);
    await page.getByTestId('btn-roll').click();
    assert.equal(await page.getByTestId('stat-turn').textContent(), '第 2 回合');
    assert.equal(await page.evaluate(() => '__GAME_KIT_DEV__' in window), false);
    await page.close();
  } finally {
    await server.close();
  }
}

async function checkLive(browser, root) {
  const bundle = await prepareGameKitBundle(workspace, 'cli');
  const cli = (args, data) => JSON.parse(execFileSync(process.execPath, [bundle, ...args], {
    cwd: workspace, encoding: 'utf8', input: JSON.stringify(data),
  })).data;
  assert.deepEqual(cli(['inspect']).games.map(entry => entry.id), [game]);
  const server = await createServer({ root, logLevel: 'error', server: { host, port: 0 } });
  try {
    await server.listen();
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    const url = server.resolvedUrls.local[0];
    const storage = () => page.evaluate(() => JSON.stringify(localStorage));
    const roll = page.getByTestId('btn-roll');
    await page.goto(url);
    await roll.click();
    assert.equal(await page.evaluate(() => '__GAME_KIT_DEV__' in window), false);
    const saved = await storage();
    assert.notEqual(saved, '{}');

    await page.goto(`${url}?gameKitDev=1`);
    await page.waitForFunction(() => Boolean(window.__GAME_KIT_DEV__));
    const live = async (command, options = {}, expectedError) => {
      const response = await page.evaluate(req => window.__GAME_KIT_DEV__.dispatch(req), { command, game, ...options });
      assert.equal(response.ok, !expectedError, JSON.stringify(response.error));
      if (expectedError) assert.equal(response.error.code, expectedError);
      return response.data;
    };
    assert.equal((await live('inspect')).paused, true);
    assert.equal((await live('query.state')).turn, 1);
    await live('resume');
    await roll.click();
    await page.getByTestId('btn-lang').click();
    await live('pause');
    const state = await live('query.state');
    assert.equal(state.turn, 2);
    assert.equal(await page.getByTestId('stat-score').textContent(), `Score ${state.score}`);
    const record = await live('replay.record');
    assert.deepEqual(record.steps.map(step => step.input), [{ kind: 'roll' }]);
    assert.deepEqual(record.checkpoints.at(-1), { stepIndex: 1, value: state });
    const replay = cli(['replay', 'run', '--game', game, '--record', '-'], record);
    assert.equal(replay.verifiedCheckpoints, true);
    assert.deepEqual(replay.finalState, state);

    await live('resume');
    await page.getByTestId('btn-reset').click();
    await live('pause');
    const broken = structuredClone(record);
    broken.checkpoints.at(-1).value.gold += 1;
    await live('replay.run', { record: broken }, 'ASSERTION_FAILED');
    assert.equal((await live('query.state')).turn, 1);
    await live('replay.run', { record });
    assert.deepEqual(await live('query.state'), state);
    assert.equal(await page.getByTestId('stat-turn').textContent(), 'Turn 2');
    assert.equal(await storage(), saved);
    assert.deepEqual(errors, []);
    return { state, verifiedCheckpoints: replay.verifiedCheckpoints };
  } finally {
    await server.close();
  }
}

try {
  symlinkSync(join(repo, 'packages'), join(workspace, 'packages'), 'junction');
  const minimal = generate('minimal');
  const enabled = generate(game, '--dev-tools');
  const browser = await chromium.launch({ ...(channel === 'bundled' ? {} : { channel }) });
  try {
    process.env.NODE_ENV = 'production';
    await checkProduction(browser, minimal);
    await checkProduction(browser, enabled);
    process.env.NODE_ENV = 'development';
    const live = await checkLive(browser, enabled);
    console.log(JSON.stringify({ channel, version: browser.version(), production: ['minimal', game], live }));
  } finally {
    await browser.close();
  }
} finally {
  rmSync(workspace, { recursive: true, force: true, maxRetries: 3 });
}
