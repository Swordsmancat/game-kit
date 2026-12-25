import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { Container } from 'pixi.js';
import {
  COMPANION_PLUGIN_ID,
  computeCompanionBounds,
  createCompanionPreloadExtension,
  createHostPreloadBridge,
  registerCompanionIpc,
  type CompanionPreloadApi,
  type DesktopIpcMainLike,
  type DesktopIpcSyncEvent,
  type PreloadIpcRendererLike,
} from '@game-kit/desktop-host';
import { createPixelfxStageHost } from '@game-kit/plugin-pixelfx';
import type { PixelfxModule } from '@game-kit/plugin-pixelfx/pure';
import type { PixelStage, StageTickHandler } from '@game-kit/plugin-pixel-stage';
import { createKeyedList, createPanelBinder } from '@game-kit/plugin-ui-kit';
import { analyzeIncrementalPacing } from '@game-kit/sim-tools';
import { auditPixelCraft } from '../tools/asset-pipelines/audit_pixel_craft.mjs';

function makeLocalMockBus(): {
  readonly ipcMain: DesktopIpcMainLike;
  readonly ipcRenderer: PreloadIpcRendererLike;
  emitToRenderer(channel: string, ...args: unknown[]): void;
} {
  const syncHandlers = new Map<string, (event: DesktopIpcSyncEvent, ...args: unknown[]) => void>();
  const asyncHandlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const rendererListeners = new Map<string, Set<(event: unknown, ...args: unknown[]) => void>>();
  return {
    ipcMain: {
      on: (ch, fn) => { syncHandlers.set(ch, fn); },
      handle: (ch, fn) => { asyncHandlers.set(ch, fn); },
    },
    ipcRenderer: {
      sendSync: (ch, ...args) => {
        const event: DesktopIpcSyncEvent = {};
        syncHandlers.get(ch)?.(event, ...args);
        return event.returnValue;
      },
      invoke: async (ch, ...args) => await asyncHandlers.get(ch)?.({}, ...args),
      on: (ch, fn) => {
        const set = rendererListeners.get(ch) ?? new Set();
        set.add(fn);
        rendererListeners.set(ch, set);
      },
      removeListener: (ch, fn) => { rendererListeners.get(ch)?.delete(fn); },
    },
    emitToRenderer: (ch, ...args) => {
      for (const fn of rendererListeners.get(ch) ?? []) fn({}, ...args);
    },
  };
}

const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('Session 0c92afcb Batches 1-3 framework upgrades', () => {
  it('Batch 1: auto-stops looping pixelfx via playOneShot/durationSec so VFX never stick permanently', () => {
    const tickListeners = new Set<StageTickHandler>();
    const layers = new Map<string, Container>([
      ['fx', new Container()],
      ['units', new Container()],
      ['lighting', new Container()],
    ]);
    const mockStage = {
      isSoftwareRenderer: true,
      reducedMotion: false,
      getLayer: (name: string) => layers.get(name) ?? new Container(),
      getLayout: () => ({
        scale: 2,
        pixelExact: true,
        offsetX: 0,
        offsetY: 0,
        displayWidth: 640,
        displayHeight: 160,
        artWidth: 320,
        artHeight: 80,
      }),
      onResize: () => () => {},
      onTick: (h: StageTickHandler) => {
        tickListeners.add(h);
        return () => tickListeners.delete(h);
      },
      trackPixelSource: () => {},
    } as unknown as PixelStage<string>;

    // Minimal looping effect whose done() only becomes true after stop() is called + 0.1s fade
    const loopingMod: PixelfxModule = {
      meta: {
        name: 'testLoop',
        size: [8, 8],
        origin: [4, 4],
        fps: 24,
        loop: true,
        duration: 0.3,
        category: 'ambient',
      },
      init() {
        return { stoppedAt: -1 };
      },
      update(s: Record<string, unknown>, _dt: number, t: number, _o: unknown, stopped?: boolean) {
        if (stopped && (s.stoppedAt as number) < 0) s.stoppedAt = t;
      },
      draw() {},
      done(s: Record<string, unknown>, t: number) {
        const sa = s.stoppedAt as number;
        return sa >= 0 && t - sa >= 0.1;
      },
    } as unknown as PixelfxModule;

    // Stub document.createElement('canvas') in Node
    const prevDoc = (globalThis as Record<string, unknown>).document;
    (globalThis as Record<string, unknown>).document = {
      createElement: () => ({
        width: 8,
        height: 8,
        getContext: () => ({
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: () => {},
        }),
      }),
    };

    try {
      const host = createPixelfxStageHost(mockStage);
      const onComplete = vi.fn();
      const handle = host.playOneShot(loopingMod, { x: 10, y: 10, onComplete });
      expect(host.activeCount).toBe(1);
      expect(handle.isDone()).toBe(false);

      const layout = mockStage.getLayout();
      for (let i = 0; i < 12; i += 1) {
        for (const h of tickListeners) h(0.05, (i + 1) * 0.05, layout);
      }

      expect(handle.isDone()).toBe(true);
      expect(host.activeCount).toBe(0);
      expect(onComplete).toHaveBeenCalledTimes(1);
      host.destroy();
    } finally {
      (globalThis as Record<string, unknown>).document = prevDoc;
    }
  });

  it('Batch 1: routes pxl_cli default previews to caller cwd and supports --role foliage in audit_pixel_craft', () => {
    const extDir = makeTempDir('gk-ext-pxl-');
    writeFileSync(
      join(extDir, 'tree.px.js'),
      `pal({ k: '#0e1118', g: '#3b7a57', l: '#62e0b6' })
sprite('canopy', \`
  ..kkkkkkkk..
  .kggggggggk.
  kgg.gggg.ggk
  kggggllggggk
  kggggllggggk
  .kggggggggk.
  ..kkkkkkkk..
\`)
`,
      'utf8',
    );

    const pxlCli = resolve('tools/asset-pipelines/pxl_cli.mjs');
    const out = execFileSync(process.execPath, [pxlCli, 'build', 'tree.px.js', '--out', 'public'], {
      cwd: extDir,
      encoding: 'utf8',
    });
    expect(out).toContain(join(extDir, '.local', 'pxl-previews', 'tree'));
    expect(existsSync(join(extDir, '.local', 'pxl-previews', 'tree', 'canopy.png'))).toBe(true);

    const spritePng = join(extDir, 'public', 'sprites', 'canopy.png');
    expect(existsSync(spritePng)).toBe(true);

    // Character role stays strict (0 holes) while foliage role allows canopy sky holes
    const strictRes = auditPixelCraft(spritePng, { role: 'character' });
    expect(strictRes.passed).toBe(false);
    expect(strictRes.issues.some((i) => i.code === 'SILHOUETTE_HOLES')).toBe(true);

    const foliageRes = auditPixelCraft(spritePng, { role: 'foliage' });
    expect(foliageRes.passed).toBe(true);
  });

  it('Batch 2: forges multi-channel HD-Pixel diffuse + normal + emissive plates from magenta-keyed source', () => {
    const dir = makeTempDir('gk-forge-hd-');
    const srcPath = join(dir, 'raw_lantern_tree.png');

    execFileSync(
      pythonBin,
      [
        '-c',
        `
from PIL import Image, ImageDraw
im = Image.new('RGB', (96, 96), (255, 0, 255))
d = ImageDraw.Draw(im)
# Foliage body + trunk
d.ellipse((14, 10, 82, 66), fill=(42, 108, 76))
d.rectangle((42, 56, 54, 92), fill=(92, 58, 36))
# Bright warm glowing lantern in center
d.ellipse((40, 28, 56, 44), fill=(255, 208, 72))
im.save(${JSON.stringify(srcPath)})
`,
      ],
      { stdio: 'pipe' },
    );

    const outDiffuse = join(dir, 'out', 'tree.png');
    const outNormal = join(dir, 'out', 'tree_n.png');
    const outEmissive = join(dir, 'out', 'tree_emissive.png');
    const outPreview = join(dir, 'out', 'tree_3x.png');

    const stdout = execFileSync(
      pythonBin,
      [
        'tools/asset-pipelines/forge_hd_pixel.py',
        '--input', srcPath,
        '--out', outDiffuse,
        '--chroma-key', 'magenta',
        '--trim',
        '--target-height', '32',
        '--bible', 'tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json',
        '--emit-normal', outNormal,
        '--emit-emissive', outEmissive,
        '--preview-out', outPreview,
        '--preview-scale', '3',
      ],
      { encoding: 'utf8' },
    );

    const report = JSON.parse(stdout) as { ok: boolean; size: [number, number]; opaquePixels: number; emissivePixels: number };
    expect(report.ok).toBe(true);
    expect(report.size[1]).toBe(32);
    expect(report.opaquePixels).toBeGreaterThan(200);
    expect(report.emissivePixels).toBeGreaterThan(8);
    expect(existsSync(outDiffuse)).toBe(true);
    expect(existsSync(outNormal)).toBe(true);
    expect(existsSync(outEmissive)).toBe(true);
    expect(existsSync(outPreview)).toBe(true);
  });

  it('Batch 2: detects runaway incremental inflation vs healthy idle/active pacing via analyzeIncrementalPacing', () => {
    const runaway = analyzeIncrementalPacing({
      idle: [
        { elapsedSec: 0, currency: 0, ratePerSec: 1, unlockedNodes: 0, totalNodes: 10 },
        { elapsedSec: 120, currency: 500, ratePerSec: 50, unlockedNodes: 2, totalNodes: 10 },
        { elapsedSec: 180, currency: 999999, ratePerSec: 50000, unlockedNodes: 10, totalNodes: 10 },
      ],
      active: [
        { elapsedSec: 0, currency: 0, ratePerSec: 1, unlockedNodes: 0, totalNodes: 10 },
        { elapsedSec: 90, currency: 1000000, ratePerSec: 90000, unlockedNodes: 10, totalNodes: 10 },
      ],
    });
    expect(runaway.ok).toBe(false);
    const codes = new Set(runaway.findings.map((f) => f.code));
    expect(codes.has('RUNAWAY_INFLATION')).toBe(true);
    expect(codes.has('UNLOCK_BURST_COLLAPSE')).toBe(true);

    const healthy = analyzeIncrementalPacing({
      idle: [
        { elapsedSec: 0, currency: 0, ratePerSec: 1, unlockedNodes: 0, totalNodes: 10 },
        { elapsedSec: 90, currency: 100, ratePerSec: 3, unlockedNodes: 1, totalNodes: 10 },
        { elapsedSec: 600, currency: 900, ratePerSec: 12, unlockedNodes: 3, totalNodes: 10 },
        { elapsedSec: 1500, currency: 4500, ratePerSec: 36, unlockedNodes: 5, totalNodes: 10 },
        { elapsedSec: 2500, currency: 13000, ratePerSec: 78, unlockedNodes: 7, totalNodes: 10 },
        { elapsedSec: 3600, currency: 25000, ratePerSec: 120, unlockedNodes: 8, totalNodes: 10 },
      ],
      active: [
        { elapsedSec: 0, currency: 0, ratePerSec: 1, unlockedNodes: 0, totalNodes: 10 },
        { elapsedSec: 60, currency: 140, ratePerSec: 5, unlockedNodes: 1, totalNodes: 10 },
        { elapsedSec: 600, currency: 2400, ratePerSec: 32, unlockedNodes: 4, totalNodes: 10 },
        { elapsedSec: 1500, currency: 13500, ratePerSec: 110, unlockedNodes: 6, totalNodes: 10 },
        { elapsedSec: 2500, currency: 38000, ratePerSec: 220, unlockedNodes: 8, totalNodes: 10 },
        { elapsedSec: 3600, currency: 72000, ratePerSec: 340, unlockedNodes: 10, totalNodes: 10 },
      ],
    });
    expect(healthy.ok).toBe(true);
    expect(healthy.activeLeverageRatio).toBeGreaterThan(2);
    expect(healthy.activeLeverageRatio).toBeLessThan(6);
  });

  it('Batch 2: preserves live DOM button identity across 60Hz patches in createKeyedList and createPanelBinder', () => {
    const makeFakeEl = (tag: string) => {
      const node = {
        tag,
        textContent: '',
        children: [] as unknown[],
        parent: null as unknown,
        insertBefore(child: { parent: unknown }, ref: unknown) {
          const idx = this.children.indexOf(child);
          if (idx >= 0) this.children.splice(idx, 1);
          const refIdx = ref ? this.children.indexOf(ref) : -1;
          if (refIdx >= 0) this.children.splice(refIdx, 0, child);
          else this.children.push(child);
          child.parent = this;
        },
        remove() {
          const p = this.parent as { children: unknown[] } | null;
          if (!p) return;
          const idx = p.children.indexOf(this);
          if (idx >= 0) p.children.splice(idx, 1);
          this.parent = null;
        },
      };
      return node;
    };

    const container = makeFakeEl('div');
    let createdCount = 0;
    const list = createKeyedList<{ id: string; cost: number }, { element: HTMLElement; label: string }>(
      container as unknown as HTMLElement,
      {
        keyOf: (item) => item.id,
        create: (item) => {
          createdCount += 1;
          return { element: makeFakeEl('button') as unknown as HTMLElement, label: item.id };
        },
        patch: (view, item) => {
          view.element.textContent = `${item.id}:${item.cost}`;
        },
      },
    );

    list.sync([
      { id: 'tree', cost: 100 },
      { id: 'spring', cost: 200 },
    ]);
    const treeNodeBefore = list.get('tree')?.element;
    expect(createdCount).toBe(2);

    // 60Hz cost/currency updates reuse exact same DOM element (never destroys mid-click!)
    list.sync([
      { id: 'tree', cost: 105 },
      { id: 'spring', cost: 210 },
    ]);
    expect(list.get('tree')?.element).toBe(treeNodeBefore);
    expect(createdCount).toBe(2);
    expect(treeNodeBefore?.textContent).toBe('tree:105');

    // PanelBinder only rebuilds on structural key change, patches on rolling currency ticks
    let rebuilds = 0;
    let patches = 0;
    const binder = createPanelBinder<{ tier: number; stones: number }>({
      structureKey: (s) => `tier:${s.tier}`,
      rebuild: () => {
        rebuilds += 1;
      },
      patch: () => {
        patches += 1;
      },
    });
    expect(binder.update({ tier: 1, stones: 10 })).toBe(true);
    expect(binder.update({ tier: 1, stones: 11 })).toBe(false);
    expect(binder.update({ tier: 1, stones: 12 })).toBe(false);
    expect(binder.update({ tier: 2, stones: 12 })).toBe(true);
    expect(rebuilds).toBe(2);
    expect(patches).toBe(4);
  });

  it('Batch 3: computes docked companion bounds and wires click-through / dock / tray IPC cleanly', async () => {
    const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
    expect(computeCompanionBounds(workArea, { dock: 'bottom', stripThicknessPx: 220 })).toEqual({
      x: 0,
      y: 820,
      width: 1920,
      height: 220,
    });
    expect(computeCompanionBounds(workArea, { dock: 'top', stripThicknessPx: 180, fullSpan: false, width: 1200 })).toEqual({
      x: 360,
      y: 0,
      width: 1200,
      height: 180,
    });
    expect(computeCompanionBounds(workArea, { dock: 'right', stripThicknessPx: 300 })).toEqual({
      x: 1620,
      y: 0,
      width: 300,
      height: 1040,
    });

    const bus = makeLocalMockBus();
    const calls: unknown[] = [];
    registerCompanionIpc({
      ipcMain: bus.ipcMain,
      ipcPrefix: 'pet',
      onSetClickThrough: (ignore, forward) => {
        calls.push(['clickThrough', ignore, forward]);
        return true;
      },
      onSetAlwaysOnTop: (onTop) => {
        calls.push(['onTop', onTop]);
        return true;
      },
      onSetDock: (dock, thickness) => {
        calls.push(['dock', dock, thickness]);
        return true;
      },
      onQuit: () => {
        calls.push(['quit']);
      },
    });

    const bridge = createHostPreloadBridge({
      ipcRenderer: bus.ipcRenderer,
      ipcPrefix: 'pet',
      plugins: [createCompanionPreloadExtension()],
    });
    const companion = bridge.plugins[COMPANION_PLUGIN_ID] as CompanionPreloadApi;

    expect(await companion.setClickThrough(true, true)).toBe(true);
    expect(await companion.setClickThrough(false)).toBe(true);
    expect(await companion.setAlwaysOnTop(false)).toBe(true);
    expect(await companion.setDock('top', 200)).toBe(true);
    await companion.quit();

    const trayEvents: string[] = [];
    const unsub = companion.onTrayAction((id) => trayEvents.push(id));
    bus.emitToRenderer('pet:companion:tray-action', 'toggle-hud');
    unsub();
    bus.emitToRenderer('pet:companion:tray-action', 'ignored-after-unsub');

    expect(calls).toEqual([
      ['clickThrough', true, true],
      ['clickThrough', false, true],
      ['onTop', false],
      ['dock', 'top', 200],
      ['quit'],
    ]);
    expect(trayEvents).toEqual(['toggle-hud']);
  });
});
