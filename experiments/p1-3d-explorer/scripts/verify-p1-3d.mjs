/**
 * P1 3D Zone Explorer real-browser WebGL2 E2E verification:
 * - Builds `experiments/p1-3d-explorer`
 * - Verifies camera occlusion handling, item pickup + mid-animation reload without respawn,
 *   cross-zone streaming with shared-resource refcount, zone turn-back late disposal,
 *   low-FPS no-double-trigger, quality toggle invariance, and objective completion.
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const sliceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(sliceRoot, '../..');
const distDir = join(sliceRoot, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function runBin(binName, args, cwd, extraEnv = {}) {
  const exe = process.platform === 'win32' ? `${binName}.cmd` : binName;
  const fullBin = join(repoRoot, 'node_modules', '.bin', exe);
  const res = spawnSync(fullBin, args, {
    cwd,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
  });
  if (res.status !== 0) {
    throw new Error(`${binName} ${args.join(' ')} failed:
${res.stdout}
${res.stderr}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(`[p1-3d-explorer] Assertion failed: ${msg}`);
}

function startStaticServer(rootDir) {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const reqPath = (req.url || '/').split('?')[0];
      const safeRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
      const fullPath = resolve(rootDir, safeRel);
      if (!fullPath.startsWith(rootDir) || !existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME_TYPES[extname(fullPath)] ?? 'application/octet-stream' });
      res.end(readFileSync(fullPath));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function main() {
  runBin('tsc', ['--noEmit', '-p', join(sliceRoot, 'tsconfig.json')], sliceRoot);
  // 0. Verify plain production build strips __EXPLORER_3D__ test hook
  runBin('vite', ['build'], sliceRoot, { VITE_ENABLE_TEST_API: '' });
  const prodAssets = readFileSync(join(distDir, 'index.html'), 'utf8');
  const jsMatch = prodAssets.match(/src="([^"]+\.js)"/);
  assert(Boolean(jsMatch), '3D prod index.html missing JS entry');
  const prodJs = readFileSync(join(distDir, jsMatch[1].replace(/^\.\//, '')), 'utf8');
  assert(!prodJs.includes('__EXPLORER_3D__'), 'Production 3D bundle leaked __EXPLORER_3D__ debug handle');
  assert(!prodJs.includes('__GAME_KIT_DEV__') && !prodJs.includes('gameKitDev'), 'Production 3D bundle leaked live controls');

  // Build with test hook enabled for headless WebGL2 E2E
  runBin('vite', ['build'], sliceRoot, { VITE_ENABLE_TEST_API: '1' });

  const { server, url } = await startStaticServer(distDir);
  const channel = process.env.E2E_CHANNEL ?? 'msedge';
  const browser = await chromium.launch({
    ...(channel === 'bundled' ? {} : { channel }),
    headless: true,
    args: ['--use-gl=angle', '--enable-webgl'],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    // A production build with the E2E hook still uses official saves, even with the dev query flag.
    await page.goto(`${url}?gameKitDev=1`, { waitUntil: 'networkidle' });
    assert(await page.evaluate(() => !('__GAME_KIT_DEV__' in window)), 'Production query enabled the live bridge');
    await page.waitForFunction(() => Boolean(window.__EXPLORER_3D__?.getReport().ready), { timeout: 15_000 });

    // 1. Camera occlusion handling at origin (occluder wall at z=3.5 pulls camera closer).
    const initial = await page.evaluate(() => window.__EXPLORER_3D__.getReport());
    assert(initial.cameraOccluded === true, `expected cameraOccluded=true at origin, got ${initial.cameraOccluded}`);
    assert(initial.cameraDistance < 7.0, `expected pulled-in cameraDistance < 7.0, got ${initial.cameraDistance}`);
    assert(initial.sunShardVisible === true, 'sun-shard should be visible before pickup');

    // 2. Move right to x=3.0 (sun-shard) & pick up -> pendingAnimCount >= 1, bag = ['sun-shard'].
    const afterPickup = await page.evaluate(() => {
      window.__EXPLORER_3D__.stepFrames(20, 25, { moveX: 1, moveZ: 0, yawDelta: 0 });
      window.__EXPLORER_3D__.interact();
      return window.__EXPLORER_3D__.getReport();
    });
    assert(afterPickup.state.bag.length === 1 && afterPickup.state.bag[0] === 'sun-shard', 'sun-shard not bagged');
    assert(afterPickup.pendingAnimCount >= 1, 'expected pickup animation still running before reload');
    assert(afterPickup.sunShardVisible === false, 'sun-shard mesh should hide after pickup');

    // 3. Unified repro client check: reload mid-animation -> item stays bagged & does NOT respawn.
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__EXPLORER_3D__?.getReport().ready), { timeout: 15_000 });
    const afterReload = await page.evaluate(() => {
      window.__EXPLORER_3D__.interact();
      return window.__EXPLORER_3D__.getReport();
    });
    assert(afterReload.state.bag.length === 1, `expected bag length 1 after reload, got ${afterReload.state.bag.length}`);
    assert(afterReload.sunShardVisible === false, 'sun-shard respawned after reload!');

    // 4. Cross-zone to sanctum at low FPS (80ms frames) -> shrine activates strictly once, shared tex refCount=2.
    const afterSanctum = await page.evaluate(async () => {
      window.__EXPLORER_3D__.stepFrames(80, 20, { moveX: 1, moveZ: 0, yawDelta: 0 });
      await new Promise((r) => setTimeout(r, 50));
      window.__EXPLORER_3D__.renderNow();
      return window.__EXPLORER_3D__.getReport();
    });
    assert(afterSanctum.state.zone === 'sanctum', `expected zone=sanctum, got ${afterSanctum.state.zone}`);
    assert(afterSanctum.state.shrineActivated === true, 'shrine should be activated');
    assert(afterSanctum.state.triggerCount === 1, `expected triggerCount=1, got ${afterSanctum.state.triggerCount}`);
    assert(afterSanctum.sharedTexRefCount === 2, `expected sharedTexRefCount=2, got ${afterSanctum.sharedTexRefCount}`);

    // 5. Unload courtyard while sanctum is active -> shared texture stays alive (refCount=1).
    const afterUnloadCourtyard = await page.evaluate(async () => {
      await window.__EXPLORER_3D__.unloadZone('courtyard');
      window.__EXPLORER_3D__.renderNow();
      return window.__EXPLORER_3D__.getReport();
    });
    assert(afterUnloadCourtyard.sharedTexRefCount === 1, `expected sharedTexRefCount=1, got ${afterUnloadCourtyard.sharedTexRefCount}`);

    // 6. Zone turn-back mid-load: start delayed courtyard load, immediately unload -> lateDisposeCount >= 1.
    const afterTurnBack = await page.evaluate(async () => {
      const p = window.__EXPLORER_3D__.loadZoneWithDelay('courtyard', 60).catch(() => {});
      await new Promise((r) => setTimeout(r, 15));
      await window.__EXPLORER_3D__.unloadZone('courtyard');
      await p;
      return window.__EXPLORER_3D__.getReport();
    });
    assert(afterTurnBack.lateDisposeCount >= 1, `expected lateDisposeCount>=1 on turn-back, got ${afterTurnBack.lateDisposeCount}`);

    // 7. Toggle quality tier (high -> low) must not alter simulation state.
    const afterQuality = await page.evaluate(() => {
      const before = JSON.stringify(window.__EXPLORER_3D__.getReport().state);
      window.__EXPLORER_3D__.setQuality('low');
      const after = JSON.stringify(window.__EXPLORER_3D__.getReport().state);
      return { same: before === after, quality: window.__EXPLORER_3D__.getReport().quality };
    });
    assert(afterQuality.same && afterQuality.quality === 'low', 'quality toggle altered simulation state');

    // 8. Return to courtyard altar (-3.0) and complete objective.
    const completed = await page.evaluate(async () => {
      await window.__EXPLORER_3D__.loadZoneWithDelay('courtyard', 0);
      window.__EXPLORER_3D__.stepFrames(20, 140, { moveX: -1, moveZ: 0, yawDelta: 0 });
      window.__EXPLORER_3D__.renderNow();
      return window.__EXPLORER_3D__.getReport();
    });
    assert(completed.state.zone === 'courtyard', 'expected return to courtyard');
    assert(completed.state.objectiveCompleted === true, 'expected objectiveCompleted=true');
    assert(completed.state.triggerCount === 2, `expected triggerCount=2, got ${completed.state.triggerCount}`);

    // 9. P2 3-zone expansion & 20-switch soak: load observatory (3rd zone, refCount=3), then 20 round-trip switches.
    const afterThreeZones = await page.evaluate(async () => {
      window.__EXPLORER_3D__.setQuality('high');
      await window.__EXPLORER_3D__.loadZoneWithDelay('observatory', 0);
      window.__EXPLORER_3D__.renderNow();
      return window.__EXPLORER_3D__.getReport();
    });
    assert(afterThreeZones.sharedTexRefCount === 3, `expected sharedTexRefCount=3 with 3 zones, got ${afterThreeZones.sharedTexRefCount}`);

    const baselineGeos = afterThreeZones.memory.geometries;
    const baselineTexs = afterThreeZones.memory.textures;
    for (let i = 0; i < 20; i += 1) {
      await page.evaluate(async () => {
        await window.__EXPLORER_3D__.unloadZone('observatory');
        await window.__EXPLORER_3D__.loadZoneWithDelay('observatory', 0);
      });
    }
    const afterSoak = await page.evaluate(() => {
      window.__EXPLORER_3D__.renderNow();
      return window.__EXPLORER_3D__.getReport();
    });
    assert(afterSoak.memory.geometries === baselineGeos, `geometry leak after 20 switches: ${baselineGeos} -> ${afterSoak.memory.geometries}`);
    assert(afterSoak.memory.textures === baselineTexs, `texture leak after 20 switches: ${baselineTexs} -> ${afterSoak.memory.textures}`);

    // 10. Peak frame-interval sampling (60 frames with 3 zones + high quality shadows + animated hero).
    const frameIntervals = await page.evaluate(async () => {
      const samples = [];
      await new Promise((resolve) => {
        let last = performance.now();
        const step = (now) => {
          samples.push(now - last);
          last = now;
          if (samples.length >= 60) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      return samples;
    });
    const sortedDt = [...frameIntervals].sort((a, b) => a - b);
    const p95 = sortedDt[Math.floor(0.95 * (sortedDt.length - 1))] ?? 0;
    const p99 = sortedDt[Math.floor(0.99 * (sortedDt.length - 1))] ?? 0;
    const spikesOver50Ms = frameIntervals.filter((dt) => dt > 50).length;

    mkdirSync(join(sliceRoot, 'test-results'), { recursive: true });
    writeFileSync(
      join(sliceRoot, 'test-results', 'p2-3d-perf-report.json'),
      JSON.stringify(
        {
          game: 'p1-3d-explorer',
          gameVersion: afterSoak.gameVersion,
          contentVersion: afterSoak.contentVersion,
          saveFormatVersion: afterSoak.saveFormatVersion,
          viewport: '1280x720',
          quality: afterSoak.quality,
          loadedZones: afterSoak.loadedZones,
          sharedTexRefCount: afterSoak.sharedTexRefCount,
          switchesCompleted: 20,
          geometriesBeforeAfter: [baselineGeos, afterSoak.memory.geometries],
          texturesBeforeAfter: [baselineTexs, afterSoak.memory.textures],
          drawCalls: afterSoak.drawCalls,
          framesSampled: frameIntervals.length,
          frameIntervalP95Ms: Number(p95.toFixed(2)),
          frameIntervalP99Ms: Number(p99.toFixed(2)),
          spikesOver50Ms,
        },
        null,
        2,
      ),
    );
    await page.screenshot({ path: join(sliceRoot, 'test-results', 'p1-3d-explorer.png') });

    console.log('[p1-3d-explorer:verified]', JSON.stringify({
      cameraOccludedAtOrigin: initial.cameraOccluded,
      cameraDistancePulledIn: initial.cameraDistance,
      bagAfterMidAnimReload: afterReload.state.bag,
      shrineActivated: afterSanctum.state.shrineActivated,
      sharedTexRefCountBothZones: afterSanctum.sharedTexRefCount,
      sharedTexRefCountOneZone: afterUnloadCourtyard.sharedTexRefCount,
      lateDisposeCountOnTurnBack: afterTurnBack.lateDisposeCount,
      qualityInvariant: afterQuality.same,
      objectiveCompleted: completed.state.objectiveCompleted,
      triggerCount: completed.state.triggerCount,
    }, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

await main();
