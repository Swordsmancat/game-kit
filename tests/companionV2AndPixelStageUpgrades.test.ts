import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  COMPANION_PLUGIN_ID,
  applyCompanionPlacementPreset,
  clampCompanionDockLayout,
  computeCompanionTargetFps,
  computeCompanionWorkAreaBounds,
  createCompanionClickThroughController,
  createCompanionPreloadExtension,
  createHostPreloadBridge,
  registerCompanionIpc,
  type CompanionLayoutGeo,
  type CompanionPreloadApi,
  type DesktopIpcMainLike,
  type DesktopIpcSyncEvent,
  type PreloadIpcRendererLike,
} from '@game-kit/desktop-host';
import { UI_KIT_BASE_STYLES } from '@game-kit/plugin-ui-kit';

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
      on: (ch, fn) => {
        syncHandlers.set(ch, fn);
      },
      handle: (ch, fn) => {
        asyncHandlers.set(ch, fn);
      },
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
      removeListener: (ch, fn) => {
        rendererListeners.get(ch)?.delete(fn);
      },
    },
    emitToRenderer: (ch, ...args) => {
      for (const fn of rendererListeners.get(ch) ?? []) fn({}, ...args);
    },
  };
}

describe('MyUpGame v2 upstream feedback upgrades', () => {
  it('computes safe zero-flash workArea bounds (2px trimmed to avoid Windows fullscreen exclusive mode)', () => {
    const bounds = computeCompanionWorkAreaBounds({ x: 0, y: 0, width: 1920, height: 1040 });
    expect(bounds).toEqual({ x: 0, y: 2, width: 1920, height: 1038 });
  });

  it('clamps free-positioned aspect-locked companion strips and computes placement presets accurately', () => {
    const workArea = { x: 1920, y: 0, width: 1920, height: 1040 };
    const displays = [
      { id: 1, label: 'Primary 1920x1040', width: 1920, height: 1040, primary: true },
      { id: 2, label: 'Display 2 1920x1040', width: 1920, height: 1040, primary: false },
    ];

    const initial = clampCompanionDockLayout(
      workArea,
      { displayId: null, stripW: 960, anchorX: 0, anchorBottomY: 0, initialized: false },
      2,
      displays,
      { aspectRatio: 4, minStripWidth: 480 },
    );
    expect(initial.geo.stripW).toBe(1920);
    expect(initial.geo.stripH).toBe(480);
    expect(initial.geo.stripOffsetX).toBe(0);
    expect(initial.geo.stripOffsetBottom).toBe(0);
    expect(initial.geo.hudAbove).toBe(true);

    // Out-of-bounds drag near top flips HUD below when space above < 220px
    const clampedTop = clampCompanionDockLayout(
      workArea,
      { displayId: 2, stripW: 960, anchorX: 9999, anchorBottomY: 100, initialized: true },
      2,
      displays,
      { aspectRatio: 4, minStripWidth: 480 },
    );
    expect(clampedTop.geo.stripW).toBe(960);
    expect(clampedTop.geo.stripH).toBe(240);
    expect(clampedTop.geo.anchorX).toBe(1920 + 1920 - 960);
    expect(clampedTop.geo.anchorBottomY).toBe(2 + 240);
    expect(clampedTop.geo.hudAbove).toBe(false);

    const bl = applyCompanionPlacementPreset(workArea, 'bottom-left', 1280, 2);
    expect(bl.stripW).toBe(960);
    expect(bl.anchorX).toBe(1920 + 12);

    const br = applyCompanionPlacementPreset(workArea, 'bottom-right', 1280, 2);
    expect(br.stripW).toBe(960);
    expect(br.anchorX).toBe(1920 + 1920 - 960 - 12);
  });

  it('deduplicates pure-CPU click-through transitions and enforces global lock + drag override', () => {
    const calls: boolean[] = [];
    const ctrl = createCompanionClickThroughController({
      initialIgnore: true,
      isPointInteractive: (x, y) => x >= 100 && x <= 300 && y >= 50,
      setClickThrough: (ignore) => calls.push(ignore),
    });

    // Empty sky -> already ignoring, zero redundant IPC calls
    expect(ctrl.updatePointer(10, 10)).toBe(true);
    expect(calls).toEqual([]);

    // Hover entity -> transitions to interactive once
    expect(ctrl.updatePointer(150, 80)).toBe(false);
    expect(ctrl.updatePointer(180, 90)).toBe(false);
    expect(calls).toEqual([false]);

    // Global lock overrides hover immediately
    ctrl.setLocked(true);
    expect(ctrl.isLocked()).toBe(true);
    expect(ctrl.updatePointer(150, 80)).toBe(true);
    expect(calls).toEqual([false, true]);

    // Force-interactive drag gesture takes precedence even while active
    ctrl.setForceInteractive(true);
    expect(ctrl.updatePointer(10, 10)).toBe(false);
    ctrl.setForceInteractive(false);
    expect(ctrl.updatePointer(150, 80)).toBe(true);

    // Unlock restores normal CPU hit-testing
    ctrl.setLocked(false);
    expect(ctrl.updatePointer(150, 80)).toBe(false);
    expect(ctrl.updatePointer(10, 10)).toBe(true);
    expect(calls).toEqual([false, true, false, true, false, true]);
  });

  it('throttles unfocused idle desktop companions to 30fps and restores 60fps on any interaction', () => {
    expect(
      computeCompanionTargetFps({ lowPowerIdle: true, hasFocus: false, pointerInside: false }),
    ).toBe(30);
    expect(
      computeCompanionTargetFps({ lowPowerIdle: true, hasFocus: false, pointerInside: true }),
    ).toBe(60);
    expect(
      computeCompanionTargetFps({ lowPowerIdle: true, hasFocus: true, pointerInside: false }),
    ).toBe(60);
    expect(
      computeCompanionTargetFps({ lowPowerIdle: true, hasFocus: false, pointerInside: false, uiOpen: true }),
    ).toBe(60);
    expect(
      computeCompanionTargetFps({ lowPowerIdle: false, hasFocus: false, pointerInside: false }),
    ).toBe(60);
  });

  it('wires workarea layout, presets, monitor selection, and lock events across companion IPC & preload', async () => {
    const bus = makeLocalMockBus();
    const fakeGeo: CompanionLayoutGeo = {
      winX: 0,
      winY: 2,
      winW: 1920,
      winH: 1038,
      stripW: 960,
      stripH: 240,
      anchorX: 480,
      anchorBottomY: 1040,
      stripOffsetX: 480,
      stripOffsetBottom: 0,
      hudAbove: true,
      workAreaX: 0,
      workAreaY: 2,
      workAreaW: 1920,
      workAreaH: 1038,
      currentDisplayId: 1,
      displays: [{ id: 1, label: 'Primary 1920x1040', width: 1920, height: 1040, primary: true }],
    };

    const onLock = vi.fn(() => true);
    const onUpdateLayout = vi.fn(() => fakeGeo);
    const onApplyPreset = vi.fn(() => fakeGeo);
    const onSelectDisplay = vi.fn(() => ({ ...fakeGeo, currentDisplayId: 2 }));
    const onRequestLayout = vi.fn(() => fakeGeo);

    registerCompanionIpc({
      ipcMain: bus.ipcMain,
      onSetClickThrough: () => true,
      onSetClickThroughLocked: onLock,
      onSetAlwaysOnTop: () => true,
      onSetDock: () => true,
      onUpdateLayout,
      onApplyPreset,
      onSelectDisplay,
      onRequestLayout,
      onQuit: () => {},
    });

    const bridge = createHostPreloadBridge({
      ipcRenderer: bus.ipcRenderer,
      plugins: [createCompanionPreloadExtension()],
    });
    const companion = bridge.plugins[COMPANION_PLUGIN_ID] as CompanionPreloadApi;

    expect(await companion.setClickThroughLocked(true)).toBe(true);
    expect(onLock).toHaveBeenCalledWith(true);

    expect(await companion.updateLayout({ stripW: 960, anchorX: 480, persist: true })).toEqual(fakeGeo);
    expect(onUpdateLayout).toHaveBeenCalledWith({ stripW: 960, anchorX: 480, persist: true });

    expect(await companion.applyPreset('bottom-center')).toEqual(fakeGeo);
    expect(onApplyPreset).toHaveBeenCalledWith('bottom-center');

    expect((await companion.selectDisplay(2))?.currentDisplayId).toBe(2);
    expect(onSelectDisplay).toHaveBeenCalledWith(2);

    expect(await companion.requestLayout()).toEqual(fakeGeo);

    const seenLayouts: CompanionLayoutGeo[] = [];
    const seenLocks: boolean[] = [];
    const unsubLayout = companion.onLayoutChange((g) => seenLayouts.push(g));
    const unsubLock = companion.onClickThroughLockChange((l) => seenLocks.push(l));

    bus.emitToRenderer('gk:companion:layout-change', fakeGeo);
    bus.emitToRenderer('gk:companion:click-through-lock-change', true);
    unsubLayout();
    unsubLock();
    bus.emitToRenderer('gk:companion:click-through-lock-change', false);

    expect(seenLayouts).toEqual([fakeGeo]);
    expect(seenLocks).toEqual([true]);
  });

  it('wraps UI_KIT_BASE_STYLES in @layer gk-ui-kit and keeps pixel-stage resize buffer sync', () => {
    expect(UI_KIT_BASE_STYLES.trimStart().startsWith('@layer gk-ui-kit {')).toBe(true);
    expect(UI_KIT_BASE_STYLES.trimEnd().endsWith('}')).toBe(true);

    const stageSrc = readFileSync(resolve('packages/plugin-pixel-stage/src/stage.ts'), 'utf8');
    expect(stageSrc).toContain('app.renderer.resize(rw, rh)');
    expect(stageSrc).toContain('defaultFractionalScaleMode');

    const uiCompSrc = readFileSync(resolve('packages/plugin-ui-kit/src/components.ts'), 'utf8');
    expect(uiCompSrc).toContain("chrome !== 'pixel-9slice'");
  });
});
