import assert from 'node:assert/strict';
import { once } from 'node:events';
import { copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { createOrder, openPanel, panel } from './trial.mjs';
import { serve } from './play.mjs';
import { bundleGame, checkBaseline, repo, root, hash, json, save } from './stage.mjs';
import { fingerprint } from '../ablation/prepare.mjs';

// Only study.json and the six frozen builds enter the disposable browser test.
const dir = mkdtempSync(join(tmpdir(), 'field-trial-qa-'));
const out = mkdtempSync(join(root, 'browser-'));
let browser, server;
try {
  const baseline = checkBaseline();
  for (const [file, digest] of Object.entries(baseline.files)) {
    assert.equal(hash(readFileSync(join(root, 'baseline', file))), digest, file);
  }
  // Source tsconfigs resolve ../../tsconfig.* from a game exactly two levels under the repository.
  const scratch = mkdtempSync(join(repo, '.trial-rebuild-'));
  try {
    for (const row of json(join(panel, 'frozen', 'key.json')).rows) {
      const source = join(root, row.brief, row.group, 'source');
      const restored = join(scratch, `${row.brief}-${row.group}`);
      assert.equal(fingerprint(source), row.sourceDigest);
      cpSync(source, restored, { recursive: true });
      assert.equal(hash(await bundleGame(restored)), row.htmlDigest, row.brief);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  copyFileSync(join(panel, 'study.json'), join(dir, 'study.json'));
  cpSync(join(panel, 'frozen'), join(dir, 'frozen'), { recursive: true });
  createOrder(dir);
  const qa = openPanel(dir);
  const { revision, answer } = qa.current();
  assert.throws(() => qa.reveal(), /尚未锁票/);
  assert.throws(() => qa.apply({ revision, action: 'lock' }), /No games played/);
  assert.throws(() => qa.apply({ revision, action: 'pick', group: 0, metric: 'overall', pick: 'tie' }));
  assert.equal(qa.current().revision, revision);
  server = serve(dir, 0);
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  const errors = [], captures = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', req => { if (!req.url().startsWith(origin + '/')) errors.push('External request'); });
  const post = async action => {
    const response = page.waitForResponse(r => r.request().method() === 'POST' && r.url() === origin + '/answer');
    await action();
    assert.equal((await response).status(), 200);
    await expect(page.locator('form')).not.toHaveAttribute('inert', '');
  };
  const select = (metric, value) => post(() => page.locator(`[data-metric="${metric}"] button[value="${value}"]`).click());
  await page.goto(origin);
  await expect(page.locator('#count')).toHaveText('已玩 0 / 6');
  await page.click('#summary');
  await expect(page.locator('#lock')).toBeHidden();
  await page.click('#back');
  for (const [g, group] of answer.groups.entries()) {
    for (const [i, game] of group.games.entries()) {
      const url = origin + '/game/' + game.code;
      const pane = page.locator('iframe');
      await expect(pane).toHaveAttribute('src', '/game/' + game.code);
      await expect.poll(() => !!page.frame({ url })).toBe(true);
      const frame = page.frame({ url });
      await frame.waitForLoadState();
      await expect(page.locator('#title')).toHaveText(group.title);
      await expect(page.locator('#questions fieldset')).toHaveCount(6);
      await expect(page.locator('#choices button')).toHaveCount(0);
      await expect(frame.locator('canvas').first()).toBeVisible();
      assert.deepEqual(await frame.evaluate(() => [innerWidth, innerHeight]), [800, 560]);
      assert.equal(await frame.evaluate(() => '__GAME_KIT_DEV__' in window), false);
      const file = `${group.brief}-${i + 1}`;
      const before = await pane.screenshot({ path: join(out, file + '-opening.png') });
      if (!i && !g) {
        await page.screenshot({ path: join(out, 'room.png'), fullPage: true });
        await page.click('#expand');
        await expect(page.locator('#expand')).toHaveText('退出放大');
        await page.click('#expand');
        await expect(page.locator('#expand')).toHaveText('放大试玩');
      }
      await pane.scrollIntoViewIfNeeded();
      const rect = await pane.boundingBox();
      const x = u => rect.x + u * rect.width / 800;
      const y = v => rect.y + v * rect.height / 560;
      const tap = (u, v) => page.mouse.click(x(u), y(v));
      if (group.brief === 'night-line') {
        await tap(155, 475);
        await expect(frame.locator('.go')).toBeEnabled();
        await tap(681, 478);
        await expect(frame.locator('.offer').first()).toBeEnabled();
        await tap(410, 475);
        await expect(frame.locator('.summary b')).toHaveText('车况 −6');
      } else if (group.brief === 'glass-season') {
        await tap(392, 195);
        await expect(frame.getByTestId('undo')).toBeEnabled();
        await tap(123, 402);
        await page.mouse.move(x(392), y(195));
        await page.mouse.down();
        await page.mouse.move(x(603), y(212), { steps: 12 });
        await page.mouse.up();
        await tap(123, 518);
        await expect(frame.getByTestId('open')).toBeVisible();
        await tap(707, 507);
        await expect(frame.getByTestId('undo')).toBeEnabled();
      } else {
        assert.equal(group.brief, 'sky-post');
        await tap(400, 485);
        await page.mouse.move(x(361), y(295));
        await page.mouse.down();
        await page.waitForTimeout(680);
        await page.mouse.up();
        await page.waitForTimeout(340);
        await tap(698, 38);
      }
      const after = await pane.screenshot({ path: join(out, file + '-input.png') });
      assert.ok(!after.equals(before));
      captures.push({ brief: group.brief, sample: i + 1, htmlDigest: hash(qa.games.get('/game/' + game.code)),
        opening: hash(before), input: hash(after) });
      const loaded = page.waitForEvent('framenavigated', f => f.url() === url);
      await page.click('#reload');
      await loaded;
      if (!i) {
        await page.click('#again [value=yes]');
        await page.click('#save');
        await expect(page.locator('#reason')).toBeFocused();
        await page.fill('#reason', '自动化流程验证，仅用于本次临时答卷');
        await page.click('#polish [value=no]');
        await page.click('#play [value=unsure]');
      }
      await post(() => page.click('#save'));
      await expect(page.locator('#count')).toHaveText(`已玩 ${g * 2 + i + 1} / 6`);
      if (!i && !g) {
        assert.equal(qa.apply({ action: 'lock', revision }), null);
        assert.throws(() => qa.apply({ group: 0, action: 'pick', metric: 'play', pick: 'none', revision: qa.current().revision }));
        await page.reload();
        await expect(page.locator('#count')).toHaveText('已玩 1 / 6');
      } else if (!i) await page.click('#next');
    }
    await expect(page.locator('#choices [role=group]')).toHaveCount(7);
    await select('overall', ['02', 'tie', 'none'][g]);
    await select('novelty', '01');
    await select('polish', 'tie');
    await select('play', 'none');
    await select('again', '02');
    await select('again', 'unset');
    if (g === 0) {
      await page.screenshot({ path: join(out, 'choices.png'), fullPage: true });
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.screenshot({ path: join(out, 'narrow.png'), fullPage: true });
      await page.setViewportSize({ width: 1366, height: 850 });
    }
    await page.click('#next');
  }
  await expect(page.locator('dialog')).toBeVisible();
  await expect(page.locator('#recap section')).toHaveCount(3);
  await page.screenshot({ path: join(out, 'recap.png') });
  await post(() => page.click('#lock'));
  await page.reload();
  await expect(page.locator('#count')).toHaveText('已锁票');
  await expect(page.locator('#save')).toBeDisabled();
  await expect(page.locator('#again [value=yes]')).toHaveAttribute('aria-pressed', 'true');
  const reopened = openPanel(dir);
  assert.equal(reopened.apply({ action: 'pick', group: 0, metric: 'overall', pick: null, revision: reopened.current().revision }), null);
  const result = reopened.reveal();
  for (const [i, group] of answer.groups.entries()) {
    const brief = result.briefs.find(row => row.id === group.brief);
    assert.equal(brief.overall, [brief.order[1], 'tie', 'none'][i]);
    assert.equal(brief.preferences.again.unanswered, 1);
    assert.equal(brief.preferences.polish.ties, 1);
    assert.equal(brief.preferences.play.none, 1);
    const first = brief.treatments.find(t => t.group === brief.order[0]);
    assert.equal(first.preferred.novelty, 1);
    assert.equal(first.ratings.again.yes, 1);
    assert.equal(first.ratings.polish.no, 1);
    assert.equal(first.ratings.play.unsure, 1);
  }
  assert.equal(new Set(captures.map(capture => capture.htmlDigest)).size, 6);
  assert.deepEqual(errors, []);
  // Exercise the known short-stroke defect in isolation, then verify the outer room remains usable.
  const recovery = await browser.newPage({ viewport: { width: 1366, height: 850 } });
  const shortStroke = [];
  const beforeReload = reopened.current().revision;
  const original = json(join(root, 'glass-season', 'V1.json')).digest;
  const glass = answer.groups.find(g => g.brief === 'glass-season');
  await recovery.goto(origin);
  await recovery.locator('#topics').getByText(glass.title).click();
  for (const [i, game] of glass.games.entries()) {
    if (i) await recovery.locator('#items button').nth(i).click();
    const pane = recovery.locator('iframe');
    await expect(pane).toHaveAttribute('src', '/game/' + game.code);
    const gameFrame = recovery.frameLocator('iframe');
    const gameUrl = origin + '/game/' + game.code;
    await expect.poll(() => !!recovery.frame({ url: gameUrl })).toBe(true);
    await recovery.frame({ url: gameUrl }).waitForLoadState('load');
    const undo = gameFrame.getByTestId('undo');
    await expect(undo).toBeDisabled();
    const box = await pane.boundingBox();
    const x = u => box.x + u * box.width / 800;
    const y = v => box.y + v * box.height / 560;
    const faults = [];
    const record = error => faults.push(error.message);
    recovery.on('pageerror', record);
    await recovery.mouse.move(x(430), y(402));
    await recovery.mouse.down();
    await recovery.mouse.move(x(430), y(410));
    await recovery.mouse.up();
    await recovery.mouse.click(x(392), y(195));
    await recovery.screenshot({ path: join(out, `short-${i}.png`) });
    const digest = hash(qa.games.get('/game/' + game.code));
    if (original === digest) {
      assert.ok(faults.length && faults.every(message => message.includes("reading 'y'")));
    } else assert.deepEqual(faults, []);
    const loaded = recovery.waitForEvent('framenavigated', f => f.url() === origin + '/game/' + game.code);
    await recovery.click('#reload');
    const reloaded = await loaded;
    await reloaded.waitForLoadState('load');
    const initialErrors = faults.length;
    await expect(undo).toBeDisabled();
    await gameFrame.getByTestId('bottle').click({ position: { x: 392, y: 195 } });
    await expect(undo).toBeEnabled();
    await gameFrame.getByTestId('seal').click();
    await expect(gameFrame.getByTestId('open')).toBeVisible();
    recovery.off('pageerror', record);
    assert.equal(faults.length, initialErrors);
    assert.equal(reopened.current().revision, beforeReload);
    shortStroke.push({ digest, faults, recovered: true });
  }
  save(join(out, 'verification.json'), { source: 'isolated-browser-qa', build: answer.build, browser: browser.version(), captures, errors, shortStroke });
  console.log({ out, build: answer.build, browser: browser.version(), samples: captures.length, errors, lockedTemporaryBallot: true });
} finally {
  await browser?.close();
  server?.close();
  rmSync(dir, { recursive: true, force: true });
}
