/**
 * P0 3D Technical Verification runner:
 * 1. Generates rigged GLB asset, typechecks and builds `experiments/3d-spike`.
 * 2. Measures 3D bundle size and verifies 2D starter-game bundle contains zero Three.js imports.
 * 3. Launches real browser (system Edge) via Playwright to verify:
 *    - Rigged GLB skeletal animation load (bones >= 2, clip >= 1)
 *    - Character WASD movement & camera Q/E orbit
 *    - Adjacent Zone A / Zone B load & exit with exact GPU memory disposal back to baseline
 *    - Frame time percentiles (P50 / P95 / P99) and visual screenshot capture.
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const spikeRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(spikeRoot, '../..');
const distDir = join(spikeRoot, 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json; charset=utf-8',
};

function runBin(binName, args, cwd) {
  const exe = process.platform === 'win32' ? `${binName}.cmd` : binName;
  const fullBin = join(repoRoot, 'node_modules', '.bin', exe);
  const res = spawnSync(fullBin, args, {
    cwd,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  if (res.status !== 0) {
    throw new Error(`${binName} ${args.join(' ')} failed:\n${res.stdout}\n${res.stderr}`);
  }
}

function sumDirBytes(dir) {
  let total = 0;
  const files = [];
  const walk = (cur) => {
    for (const entry of readdirSync(cur, { withFileTypes: true })) {
      const full = join(cur, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const size = statSync(full).size;
        total += size;
        files.push({ file: full.slice(dir.length + 1).replace(/\\/g, '/'), bytes: size });
      }
    }
  };
  walk(dir);
  return { total, files };
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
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
      const mime = MIME_TYPES[extname(fullPath)] ?? 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      res.end(readFileSync(fullPath));
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

async function main() {
  // 1. Generate rigged GLB + typecheck + build
  const gen = spawnSync(process.execPath, [join(spikeRoot, 'scripts', 'generate-rigged-glb.mjs')], {
    cwd: spikeRoot,
    stdio: 'inherit',
  });
  if (gen.status !== 0) throw new Error('generate-rigged-glb.mjs failed');

  runBin('tsc', ['--noEmit', '-p', join(spikeRoot, 'tsconfig.json')], spikeRoot);
  runBin('vite', ['build'], spikeRoot);

  const bundleStats = sumDirBytes(distDir);

  // 2. Verify pure 2D starter-game bundle has ZERO Three.js footprint
  const starterDist = join(repoRoot, 'templates', 'starter-game', 'dist');
  let starter2dClean = true;
  if (existsSync(starterDist)) {
    const walkCheck = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) walkCheck(full);
        else if (entry.isFile() && entry.name.endsWith('.js')) {
          const text = readFileSync(full, 'utf8');
          if (text.includes('THREE.WebGLRenderer') || text.includes('GLTFLoader')) {
            starter2dClean = false;
          }
        }
      }
    };
    walkCheck(starterDist);
  }
  if (!starter2dClean) {
    throw new Error('2D starter-game bundle unexpectedly contains Three.js code!');
  }

  // 3. Real browser verification via Playwright (system Edge)
  const { server, url } = await startStaticServer(distDir);
  const channel = process.env.E2E_CHANNEL ?? 'msedge';
  const browser = await chromium.launch({
    ...(channel === 'bundled' ? {} : { channel }),
    headless: true,
    args: ['--use-gl=angle', '--enable-webgl'],
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__SPIKE_3D__?.getReport().ready), { timeout: 15_000 });

    const baseline = await page.evaluate(() => {
      window.__SPIKE_3D__.renderNow();
      return window.__SPIKE_3D__.getReport();
    });
    if (baseline.error) throw new Error(`3D spike runtime error: ${baseline.error}`);
    if (baseline.skinnedMeshCount < 1 || baseline.boneCount < 2 || baseline.clipCount < 1) {
      throw new Error(`Rigged GLB verification failed: ${JSON.stringify(baseline)}`);
    }

    // Load Zone A, move character & orbit camera, capture visual proof
    const afterZoneA = await page.evaluate(() => {
      window.__SPIKE_3D__.loadZone('zoneA');
      for (let i = 0; i < 15; i += 1) {
        window.__SPIKE_3D__.stepControl({ forward: 1, right: 0.3, yawDelta: 0.04, dt: 1 / 60 });
      }
      window.__SPIKE_3D__.renderNow();
      return window.__SPIKE_3D__.getReport();
    });
    if (afterZoneA.heroPos.x === baseline.heroPos.x && afterZoneA.heroPos.z === baseline.heroPos.z) {
      throw new Error('Hero movement did not change position');
    }
    if (afterZoneA.cameraYaw === baseline.cameraYaw) {
      throw new Error('Camera orbit did not change yaw');
    }

    // Load adjacent Zone B concurrently (overlap streaming), capture screenshot
    const bothZones = await page.evaluate(() => {
      window.__SPIKE_3D__.loadZone('zoneB');
      window.__SPIKE_3D__.renderNow();
      return window.__SPIKE_3D__.getReport();
    });

    mkdirSync(join(spikeRoot, 'test-results'), { recursive: true });
    await page.screenshot({ path: join(spikeRoot, 'test-results', '3d-spike.png') });

    // Let animation loop run for ~60 frames to measure frame time distribution
    await page.waitForFunction(() => (window.__SPIKE_3D__?.getReport().frameCount ?? 0) >= 65, { timeout: 15_000 });

    // Exit Zone A and Zone B; verify GPU geometries & textures return to baseline
    const afterUnload = await page.evaluate(() => {
      window.__SPIKE_3D__.unloadZone('zoneA');
      window.__SPIKE_3D__.unloadZone('zoneB');
      window.__SPIKE_3D__.renderNow();
      return window.__SPIKE_3D__.getReport();
    });

    const leakedGeo = afterUnload.memory.geometries - baseline.memory.geometries;
    const leakedTex = afterUnload.memory.textures - baseline.memory.textures;
    if (leakedGeo !== 0 || leakedTex !== 0) {
      throw new Error(
        `GPU resource leak detected after zone unload: geometries delta=${leakedGeo}, textures delta=${leakedTex}`,
      );
    }

    const sortedFrames = [...afterUnload.frameTimesMs].sort((a, b) => a - b);
    const summary = {
      backend: 'three@0.174 (WebGL2)',
      glbLoadMs: baseline.glbLoadMs,
      skeletal: {
        skinnedMeshes: baseline.skinnedMeshCount,
        bones: baseline.boneCount,
        clips: baseline.clipNames,
      },
      bundleBytes: bundleStats.total,
      bundleKiB: Number((bundleStats.total / 1024).toFixed(1)),
      starter2dIsolated: starter2dClean,
      frameSamples: sortedFrames.length,
      frameTimeMs: {
        p50: percentile(sortedFrames, 50),
        p95: percentile(sortedFrames, 95),
        p99: percentile(sortedFrames, 99),
      },
      memoryGeometries: {
        baseline: baseline.memory.geometries,
        zoneA: afterZoneA.memory.geometries,
        bothZones: bothZones.memory.geometries,
        afterUnload: afterUnload.memory.geometries,
      },
      memoryTextures: {
        baseline: baseline.memory.textures,
        zoneA: afterZoneA.memory.textures,
        bothZones: bothZones.memory.textures,
        afterUnload: afterUnload.memory.textures,
      },
      heroMovedTo: afterZoneA.heroPos,
      cameraYaw: afterZoneA.cameraYaw,
    };

    console.log('[3d-spike:verified]', JSON.stringify(summary, null, 2));
  } finally {
    await browser.close();
    server.close();
  }
}

await main();
