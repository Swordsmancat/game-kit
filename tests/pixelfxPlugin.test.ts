import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { createGameHost } from '@game-kit/core';
import { PIXEL_STAGE_SERVICE } from '@game-kit/plugin-pixel-stage';
import {
  PIXELFX_CATALOG,
  PIXELFX_CATEGORIES,
  PIXELFX_UPSTREAM_PIN,
  getPixelfxCatalogEntry,
  searchPixelfxCatalog,
} from '@game-kit/plugin-pixelfx/catalog';
import {
  applyVisualBiblePalette,
  clearFrame,
  createActHitDispatcher,
  createFrame,
  createFx,
  extractActTiming,
  extractColorRgba,
  extractLightRgba,
  extractVisualBibleRamp,
  hasVisiblePixels,
} from '@game-kit/plugin-pixelfx/pure';
import { frostNova } from '@game-kit/plugin-pixelfx/fx/ice';
import { dashStrike } from '@game-kit/plugin-pixelfx/fx/moves';
import { PIXELFX_PLUGIN_ID, PIXELFX_SERVICE, createPixelfxPlugin } from '@game-kit/plugin-pixelfx';
import { exportPixelfxDualPlane } from '../tools/asset-pipelines/export_pixelfx.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR_DIR = join(REPO_ROOT, 'packages', 'plugin-pixelfx', 'vendor');
const DARK_AMBER_BIBLE = join(
  REPO_ROOT,
  'tools',
  'asset-pipelines',
  'presets',
  'dark-amber-pixel',
  'visual-bible.json',
);

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

describe('@game-kit/plugin-pixelfx: compliance, pure dual-plane core, exporter, and plugin', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      await rm(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('enforces MIT-clean vendor compliance (244 effects, 21 categories, zero gallery/fonts)', () => {
    expect(existsSync(join(VENDOR_DIR, 'LICENSE'))).toBe(true);
    expect(existsSync(join(VENDOR_DIR, 'NOTICE.md'))).toBe(true);
    expect(existsSync(join(VENDOR_DIR, 'UPSTREAM_PIN.json'))).toBe(true);

    expect(PIXELFX_CATALOG.length).toBe(244);
    expect(PIXELFX_CATEGORIES.length).toBe(21);
    expect(PIXELFX_UPSTREAM_PIN.license).toBe('MIT');
    expect(PIXELFX_UPSTREAM_PIN.effectCount).toBe(244);

    const forbiddenExts = new Set(['.ttf', '.otf', '.woff', '.woff2', '.eot']);
    const files = walkFiles(VENDOR_DIR);
    for (const f of files) {
      const rel = relative(VENDOR_DIR, f).replace(/\\/g, '/');
      expect(rel).not.toMatch(/(?:^|\/)(?:gallery|\.claude-plugin)(?:\/|$)/i);
      expect(forbiddenExts.has(extname(rel).toLowerCase())).toBe(false);
    }
  });

  it('searches the metadata catalog accurately without bundling all effects', () => {
    const frostEntry = getPixelfxCatalogEntry('ice/frost-nova');
    expect(frostEntry).toBeDefined();
    expect(frostEntry?.category).toBe('ice');
    expect(frostEntry?.loop).toBe(false);

    const frostMatches = searchPixelfxCatalog('frost');
    expect(frostMatches.some((e) => e.id === 'ice/frost-nova')).toBe(true);

    const loopsInFire = searchPixelfxCatalog('', { category: 'fire', loop: true });
    expect(loopsInFire.length).toBeGreaterThan(0);
    expect(loopsInFire.every((e) => e.category === 'fire' && e.loop)).toBe(true);
  });

  it('renders deterministic dual-plane color + light buffers from tree-shakeable category imports', () => {
    const [w, h] = frostNova.meta.size;
    const [ox, oy] = frostNova.meta.origin;

    const runOnce = () => {
      const f = createFrame(w, h);
      const inst = createFx(frostNova, { x: ox, y: oy, seed: 7, actor: null });
      for (let i = 0; i < 12; i += 1) inst.update(1 / 24);
      clearFrame(f);
      inst.draw(f);
      return {
        color: extractColorRgba(f),
        light: extractLightRgba(f),
      };
    };

    const a = runOnce();
    const b = runOnce();
    expect(hasVisiblePixels(a.color)).toBe(true);
    expect(hasVisiblePixels(a.light)).toBe(true);
    expect(Buffer.from(a.color).equals(Buffer.from(b.color))).toBe(true);
    expect(Buffer.from(a.light).equals(Buffer.from(b.light))).toBe(true);
  });

  it('extracts sorted dark-to-bright ramps from visual-bible.json and applies them to play options', () => {
    const bible = JSON.parse(readFileSync(DARK_AMBER_BIBLE, 'utf8'));
    const tealRamp = extractVisualBibleRamp(bible, { tokenOrRole: 'fx_teal', steps: 5 });
    expect(tealRamp).not.toBeNull();
    expect(tealRamp!.length).toBe(5);
    expect(tealRamp!.every((c) => /^#[0-9a-f]{6}$/i.test(c))).toBe(true);

    const merged = applyVisualBiblePalette({ x: 10, y: 20 }, bible, { tokenOrRole: 'accent_amber' });
    expect(Array.isArray(merged.palette)).toBe(true);

    // Explicit caller palette is never overwritten.
    const explicit = applyVisualBiblePalette(
      { x: 10, y: 20, palette: ['#111111', '#ffffff'] },
      bible,
      { tokenOrRole: 'accent_amber' },
    );
    expect(explicit.palette).toEqual(['#111111', '#ffffff']);
  });

  it('extracts actTiming from moves/* and dispatches deterministic hit timestamps in order', () => {
    const timing = extractActTiming(dashStrike);
    expect(timing).not.toBeNull();
    expect(timing!.windup).toBeGreaterThanOrEqual(0);
    expect(timing!.hits.length).toBeGreaterThan(0);

    const dispatcher = createActHitDispatcher(timing);
    const allFired = [];
    for (let t = 0; t <= timing!.duration + 0.5; t += 1 / 60) {
      allFired.push(...dispatcher.advanceTo(t));
    }
    expect(allFired.length).toBe(timing!.hits.length);
    // Repeated advance past end yields zero duplicates.
    expect(dispatcher.advanceTo(99)).toEqual([]);
  });

  it('exports dual-plane PNG sprite sheets + TS manifest + valid asset-provenance.json', async () => {
    const outDir = await mkdtemp(join(tmpdir(), 'gamekit-pixelfx-export-'));
    tempDirs.push(outDir);
    const provPath = join(outDir, 'asset-provenance.json');

    const res = await exportPixelfxDualPlane({
      id: 'ice/frost-nova',
      outDir,
      biblePath: DARK_AMBER_BIBLE,
      ramp: 'fx_teal',
      fps: 12,
      provenancePath: provPath,
    });

    expect(res.manifest.license).toBe('MIT');
    expect(JSON.parse(readFileSync(provPath, 'utf8')).assets[0].license).toBe('MIT');
    expect(res.manifest.hasLight).toBe(true);
    expect(res.manifest.frameCount).toBeGreaterThan(10);
    expect(existsSync(res.files.colorPath)).toBe(true);
    expect(existsSync(res.files.lightPath!)).toBe(true);
    expect(existsSync(res.files.manifestJsonPath)).toBe(true);
    expect(existsSync(res.files.manifestTsPath)).toBe(true);
    expect(existsSync(provPath)).toBe(true);

    // Verify valid PNG signatures
    const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(readFileSync(res.files.colorPath).subarray(0, 8).equals(pngSig)).toBe(true);
    expect(readFileSync(res.files.lightPath!).subarray(0, 8).equals(pngSig)).toBe(true);

    // Verify asset-provenance.json passes validate_asset_manifest.py
    const pyCheck = spawnSync(
      'python',
      [join(REPO_ROOT, 'tools', 'asset-pipelines', 'validate_asset_manifest.py'), '--manifest', provPath],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    );
    expect(pyCheck.status).toBe(0);
  });

  it('does not infer permission from the exporter or let a file masquerade as a library effect', async () => {
    const outDir = await mkdtemp(join(tmpdir(), 'gamekit-pixelfx-file-'));
    tempDirs.push(outDir);
    const file = join(VENDOR_DIR, 'src/fx/ice/frost-nova.js');
    const provenancePath = join(outDir, 'asset-provenance.json');
    for (const license of [undefined, '  ']) {
      await expect(exportPixelfxDualPlane({ file, outDir, license })).rejects.toThrow(/--license/);
    }
    await expect(exportPixelfxDualPlane({ file, outDir, id: 'ice/frost-nova' })).rejects.toThrow(/exactly one/);
    await expect(exportPixelfxDualPlane({ id: 'ice/../ice/frost-nova', outDir })).rejects.toThrow(/built-in/);
    expect(readdirSync(outDir)).toEqual([]);
    const license = 'LicenseRef-Project';
    const result = await exportPixelfxDualPlane({ file, outDir, license, provenancePath });
    expect(JSON.parse(readFileSync(result.files.manifestJsonPath, 'utf8'))).toMatchObject({ license, source: expect.stringMatching(/^local:/) });
    expect(JSON.parse(readFileSync(provenancePath, 'utf8')).assets[0].license).toBe(license);
  });

  it('declares PIXEL_STAGE_SERVICE dependency and registers/disposes cleanly via GameHost', async () => {
    const plugin = createPixelfxPlugin({ autoEmissiveOverlay: false });
    expect(plugin.id).toBe(PIXELFX_PLUGIN_ID);
    expect(plugin.requires).toEqual([PIXEL_STAGE_SERVICE]);

    // Missing PIXEL_STAGE_SERVICE must fail fast on start.
    const hostMissing = createGameHost({ appId: 'pixelfx-missing', hostBridge: null, storage: null });
    hostMissing.use(plugin);
    await expect(hostMissing.start()).rejects.toThrow();

    // With a minimal mock stage service, plugin registers PIXELFX_SERVICE and disposes cleanly.
    let resizeListeners = 0;
    let tickListeners = 0;
    const mockLayer = () => ({
      addChild: () => {},
      removeChild: () => {},
      children: [],
    });
    const mockStage = {
      isSoftwareRenderer: true,
      reducedMotion: false,
      getLayout: () => ({ scale: 2, pixelExact: true }),
      getLayer: () => mockLayer(),
      trackPixelSource: () => {},
      onResize: () => {
        resizeListeners += 1;
        return () => {
          resizeListeners -= 1;
        };
      },
      onTick: () => {
        tickListeners += 1;
        return () => {
          tickListeners -= 1;
        };
      },
    };

    const host = createGameHost({ appId: 'pixelfx-test', hostBridge: null, storage: null });
    host.use({
      id: 'mock-pixel-stage',
      setup(ctx) {
        ctx.provide(PIXEL_STAGE_SERVICE, {
          stage: mockStage as never,
          createLightPass: (() => ({ destroy() {} })) as never,
          createEmissiveOverlay: (() => ({ destroy() {} })) as never,
          createPaletteSnapFilter: (() => ({ destroy() {} })) as never,
          createNormalLightFilter: (() => ({ destroy() {} })) as never,
        });
      },
    });
    host.use(createPixelfxPlugin({ autoEmissiveOverlay: false }));
    await host.start();

    const svc = host.require(PIXELFX_SERVICE);
    expect(svc.activeCount).toBe(0);
    expect(resizeListeners).toBe(1);
    expect(tickListeners).toBe(1);

    await host.dispose();
    expect(resizeListeners).toBe(0);
    expect(tickListeners).toBe(0);
  });
});
