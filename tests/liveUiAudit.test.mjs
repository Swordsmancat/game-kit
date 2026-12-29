import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import { afterAll, beforeAll, expect, it, onTestFinished } from 'vitest';
import { runLiveUiAudit } from '../scripts/audit-ui.mjs';

const hasBrowser = process.platform === 'win32' || Boolean(process.env.E2E_CHANNEL);
const browser = it.runIf(hasBrowser);
let edge;
// Edge process start and profile cleanup can each outlast the interaction checks.
beforeAll(async () => {
  if (!hasBrowser) return;
  const channel = process.env.E2E_CHANNEL ?? 'msedge';
  edge = await chromium.launch(channel === 'bundled' ? {} : { channel });
}, 60_000);
afterAll(async () => { await edge?.close(); }, 90_000);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sprite = name => ({ name, sha256: hash(png) });

function workspace() {
  const root = resolve('test-results');
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, '.live-ui-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  function review(items, failed = []) {
    const path = join(dir, 'review.json');
    writeFileSync(path, JSON.stringify({ format: 'game-kit/sprite-review/1', kind: 'offline', items, failed }));
    return path;
  }
  return { dir, review };
}

async function serve() {
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(`${req.method} ${req.url}`);
    if (req.url === '/game/scene.html') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.end(`<!doctype html><body><button id="move">Move</button>
        <canvas width="16" height="8" style="width:160px;height:80px"></canvas>
        <script>
          const canvas = document.querySelector('canvas');
          const ctx = canvas.getContext('2d');
          const images = ['idle','walk','wing'].map(name => {
            const img = new Image(); img.src = 'sprites/' + name + '.png?v=7'; return img;
          });
          let moved = false;
          function actor(id, image, left) {
            const bounds = [left, 2, 4, 2];
            return { id, src: image.currentSrc, bounds, contains(x,y) {
              return y >= 2 && y < 4 && x >= left && x < left+4 && (x < left+3 || y >= 3);
            }};
          }
          function paint() {
            const hero = actor('hero', images[+moved], moved ? -1 : 2);
            const wing = actor('wing', images[2], 4);
            ctx.clearRect(0,0,16,8);
            for (const [a,img] of [[hero,images[+moved]],[wing,images[2]]]) {
              ctx.drawImage(img,...a.bounds);
              ctx.clearRect(a.bounds[0]+3,2,1,1);
            }
            canvas.gameKitSpriteFrame = () => ({ width:16, height:8, actors:[hero,wing],
              pick(x,y) { return wing.contains(x,y) ? wing.id : hero.contains(x,y) ? hero.id : null; } });
          }
          Promise.all(images.map(img => img.decode())).then(paint);
          document.querySelector('button').onclick = e => { if (e.isTrusted) { moved = true; paint(); } };
        </script></body>`);
    }
    if (req.url !== '/game/index.html') {
      res.writeHead(req.url.endsWith('/error.png') ? 404 : 200, { 'Content-Type': 'image/png' });
      return res.end(png);
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(`<!doctype html><body>
      <button id="drop">Drop</button><button id="open">Open</button>
      <aside class="drawer" hidden>First</aside><aside class="drawer">Second</aside>
      <div class="gk-panel" id="old" hidden>Old</div>
      <div style="opacity:0"><div class="modal" id="faded">Faded</div></div>
      <aside role="dialog" id="away" style="position:absolute;left:150vw">Away</aside>
      <img src="sprites/actors/a%20b.png?v=3"><img id="lazy">
      <img src="/pack/right.png"><img src="/pack/old.png"><img src="/pack/other/twin.png">
      <script>
        fetch('/pack/post.png', { method: 'POST' });
        fetch('/pack/error.png');
        document.addEventListener('click', event => {
          if (!event.isTrusted) return;
          if (event.target.id === 'drop') {
            document.querySelector('#old').remove();
            document.querySelector('.drawer').remove();
          }
          if (event.target.id === 'open') {
            document.querySelector('#old').hidden = false;
            document.querySelector('.drawer').hidden = false;
            document.querySelector('#faded').parentElement.style.opacity = 1;
            document.querySelector('#away').style.left = '0';
            document.querySelector('#lazy').src = 'sprites/click.png';
          }
        });
      </script></body>`);
  });
  await new Promise(listening => server.listen(0, '127.0.0.1', listening));
  onTestFinished(() => new Promise(close => server.close(close)));
  return { url: `http://127.0.0.1:${server.address().port}/game/index.html`, requests };
}

it('rejects unpaired expectations and ambiguous or incomplete offline reviews before browsing', async () => {
  const { review } = workspace();
  const url = 'http://127.0.0.1/';
  await expect(runLiveUiAudit({ url, expectVisible: ['#old'] })).rejects.toThrow(/--click/);
  const hero = sprite('hero.png');
  for (const [items, failed] of [
    [[]], [[hero], ['other.png']], [[hero, hero]], [[sprite('../hero.png')]], [[{ ...hero, sha256: 'ab' }]],
  ]) {
    await expect(runLiveUiAudit({ url, spriteReview: review(items, failed) })).rejects.toThrow(/sprite/i);
  }
});

browser('marks an unavailable entry and its unvisited steps rather than leaving a stale success', async () => {
  const { dir } = workspace();
  const { url } = await serve();
  const file = join(dir, 'ui-audit-report.json');
  writeFileSync(file, '{"ok":true}');
  await runLiveUiAudit({ browser: edge, url: new URL('/error.png', url).href, out: dir, clicks: ['#open'] });
  expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ ok: false, incomplete: true, states: [],
    uncoveredStates: [{ reason: 'entry-failed', message: 'Game entry HTTP 404' }, { reason: 'skipped' }] });
}, 15000);

browser('retains removed and same-class hidden drawers without charging coverage gaps as craft issues', async () => {
  const { url } = await serve();
  const report = await runLiveUiAudit({ browser: edge, url, clicks: ['#drop'], failOnUncoveredPanels: true, settleMs: 0 });
  expect(report).toMatchObject({ ok: false, incomplete: true, issueCount: 0, uncoveredStates: [] });
  expect(report.uncoveredHiddenPanels).toEqual(expect.arrayContaining(['#old', '#away', '#faded']));
  const [initial, dropped] = report.states;
  const hidden = initial.hiddenPanels.find(id => id.includes('drawer'));
  expect(report.uncoveredHiddenPanels).toContain(hidden);
  expect(dropped.visiblePanels).toEqual(initial.visiblePanels);
  expect(dropped.visiblePanels).not.toContain(hidden);
}, 15000);

browser('records genuine clicks and exact default-directory GET bytes without claiming approval', async () => {
  const { review } = workspace();
  const { url, requests } = await serve();
  const spriteReview = review([sprite('actors/a b.png'), sprite('click.png')]);
  const report = await runLiveUiAudit({ browser: edge, url, spriteReview, clicks: ['#open'], expectVisible: ['#away'],
    failOnUncoveredPanels: true, settleMs: 0 });
  expect(report).toMatchObject({ ok: true, kind: 'live-browser', acceptance: 'not-evaluated', incomplete: false, issueCount: 0,
    uncoveredStates: [], uncoveredHiddenPanels: [], spriteReview: { items: [
      { name: 'actors/a b.png', status: 'matched' }, { name: 'click.png', status: 'matched' },
    ] } });
  expect(report.scope).toMatch(/not proof/);
  expect(requests.filter(s => s.includes('/sprites/'))).toEqual([
    'GET /game/sprites/actors/a%20b.png?v=3', 'GET /game/sprites/click.png',
  ]);
}, 15000);

browser('does not credit a same-basename sibling, stale bytes, failed response or POST, or fetch missing files', async () => {
  const { review } = workspace();
  const { url, requests } = await serve();
  const spriteReview = review([sprite('right.png'), { name: 'old.png', sha256: hash('new bytes') },
    ...['expected/twin.png', 'absent.png', 'post.png', 'error.png'].map(sprite)]);
  const report = await runLiveUiAudit({ browser: edge, url, spriteReview, spriteBase: '/pack', clicks: ['#open'], settleMs: 0 });
  expect(report).toMatchObject({ ok: false, incomplete: true, issueCount: 0, uncoveredHiddenPanels: [], uncoveredStates: [] });
  expect(report.spriteReview.items.map(item => item.status)).toEqual([
    'matched', 'mismatched', 'missing', 'missing', 'missing', 'missing',
  ]);
  expect(report.spriteReview.items[1].observedSha256).toEqual([hash(png)]);
  expect(requests.filter(s => s.includes('/pack/')).sort()).toEqual([
    'GET /pack/error.png', 'GET /pack/old.png', 'GET /pack/other/twin.png', 'GET /pack/right.png', 'POST /pack/post.png',
  ]);
}, 15000);

function sceneFiles() {
  const { dir, review } = workspace();
  const spriteReview = review(['idle.png', 'walk.png', 'wing.png'].map(sprite));
  const spriteScene = join(dir, 'scene.json');
  const plan = { canvas: 'canvas', actors: { hero: ['idle.png', 'walk.png'], wing: ['wing.png'] } };
  function configure(fields) { writeFileSync(spriteScene, JSON.stringify({ ...plan, ...fields })); }
  const folder = join(dir, 'sprites');
  mkdirSync(folder);
  for (const file of Object.values(plan.actors).flat()) writeFileSync(join(folder, file), png);
  return { options: { browser: edge, spriteReview, spriteScene, out: dir, settleMs: 0 }, folder, configure };
}

it('rejects remote preview, changed preview files and unknown scene poses before navigation', async () => {
  const { options, folder, configure } = sceneFiles();
  const url = 'http://127.0.0.1/';
  configure({ actors: { hero: ['other.png'] } });
  await expect(runLiveUiAudit({ ...options, url })).rejects.toThrow(/reviewed sprite/);
  await expect(runLiveUiAudit({ ...options, url: 'https://example.org/', spritePreview: true })).rejects.toThrow(/loopback/);
  writeFileSync(join(folder, 'walk.png'), 'different');
  await expect(runLiveUiAudit({ ...options, url, spritePreview: true })).rejects.toThrow(/changed/);
});

browser('isolates candidate PNGs and measures clipped and covered pixels at the actual pose on each click', async () => {
  const { options, configure } = sceneFiles();
  const game = await serve();
  const url = new URL('scene.html', game.url).href;
  configure({ steps: [0,1], samples: 2, capture: true, minPickShare: 0.6, maxOverlapPx: 2 });
  const report = await runLiveUiAudit({ ...options, url, spritePreview: true, clicks: ['#move'] });
  expect(report).toMatchObject({ kind: 'browser-preview', ok: false, incomplete: false, acceptance: 'not-evaluated',
    spriteReview: { source: 'local-preview' }, spriteScene: { gaps: [], expected: [
      { name: 'idle.png', seen: 2 }, { name: 'walk.png', seen: 2 }, { name: 'wing.png', seen: 4 },
    ] } });
  expect(game.requests.filter(r => r.includes('/sprites/'))).toEqual([]);
  const { states, violations } = report.spriteScene;
  expect(states[0].frames[0].actors).toMatchObject([
    { id: 'hero', mask: 7, overlap: 3, clipped: 0, picked: 4 }, { id: 'wing', mask: 7, overlap: 3, picked: 7 },
  ]);
  expect(states[1].frames[1].actors[0]).toMatchObject({ name: 'walk.png', mask: 7, clipped: 2, picked: 5, overlap: 0 });
  expect(readFileSync(join(options.out, states[1].frames[1].image)).subarray(1,4).toString()).toBe('PNG');
  expect(violations).toContainEqual({ id: 'hero', step: 0, index: 0, reason: 'pick-share', actual: 4/7 });
  expect(violations).toContainEqual({ id: 'wing', step: 0, index: 1, reason: 'sprite-overlap', actual: 3 });
}, 15000);

browser('distinguishes a preloaded pose from a sampled pose and a missing scene adapter', async () => {
  const { options, configure } = sceneFiles();
  const game = await serve();
  const url = new URL('scene.html', game.url).href;
  configure({});
  const unseen = await runLiveUiAudit({ ...options, url });
  expect(unseen).toMatchObject({ ok: false, incomplete: true, spriteReview: { source: 'served' },
    spriteScene: { gaps: [{ id: 'hero', reason: 'pose-not-seen', name: 'walk.png' }] } });
  expect(unseen.spriteReview.items.every(item => item.status === 'matched')).toBe(true);
  configure({ actors: { hero: ['idle.png'], wing: ['wing.png'] } });
  const visible = await runLiveUiAudit({ ...options, url });
  expect(visible).toMatchObject({ kind: 'live-browser', ok: true, spriteScene: { ok: true, unplanned: ['walk.png'] } });
  const missing = await runLiveUiAudit({ ...options, url: game.url });
  expect(missing.spriteScene.gaps).toContainEqual(expect.objectContaining({ reason: 'scene-unavailable' }));
}, 20000);

browser('replaces stale CLI output with captured states, invisible expectations, failed and skipped steps', async () => {
  const { dir, review } = workspace();
  const { url } = await serve();
  const path = join(dir, 'ui-audit-report.json');
  writeFileSync(path, '{"ok":true}');
  // A malformed selector makes Playwright fail immediately instead of spending five seconds on a timeout.
  const result = await promisify(execFile)(process.execPath, ['--experimental-strip-types', 'scripts/audit-ui.mjs',
    '--url', url, '--out', dir, '--settle-ms', '0', '--click', '#drop', '--expect-visible', '#faded',
    '--click', '[broken', '--click', '#open', '--sprite-review', review([sprite('right.png')]),
    '--sprite-base', '/pack/']).catch(error => error);
  expect(result.code, result.stderr).toBe(1);
  const report = JSON.parse(readFileSync(path, 'utf8'));
  expect(JSON.parse(result.stdout)).toEqual(report);
  expect(report.spriteReview.items[0]).toMatchObject({ name: 'right.png', status: 'matched' });
  expect(report).toMatchObject({ ok: false, incomplete: true, uncoveredStates: [
    { reason: 'expectation-unmet', expectVisible: '#faded' },
    { reason: 'click-failed', click: '[broken', message: expect.any(String) },
    { reason: 'skipped', click: '#open' },
  ] });
  expect(report.states.map(state => state.name)).toEqual(['initial', 'state-1-drop']);
  expect(report.states[1].issues).toContainEqual(expect.objectContaining({ code: 'EXPECTED_PANEL_NOT_VISIBLE' }));
  expect(readFileSync(report.states[1].screenshot).subarray(1, 4).toString()).toBe('PNG');
}, 120_000); // Real CLI owns the whole browser lifecycle, including profile cleanup.
