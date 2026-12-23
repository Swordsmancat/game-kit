import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DisplayPrefs } from '@game-kit/core';
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { applyAction } from '../src/core/actions';
import type { StarterGameState } from '../src/core/state';

interface StarterDebugPayload {
  readonly bootNonce: string;
  readonly actionEventCount: number;
  readonly displayChangeCount: number;
  readonly gameState: StarterGameState;
  readonly settings: DisplayPrefs & { readonly muted: boolean; readonly language: string };
}

async function readDebug(page: Page): Promise<StarterDebugPayload> {
  const text = await page.getByTestId('starter-debug').textContent();
  if (!text) throw new Error('Missing starter-debug payload');
  return JSON.parse(text) as StarterDebugPayload;
}

async function waitForWindowMode(page: Page, expected: string): Promise<StarterDebugPayload> {
  await expect
    .poll(async () => (await readDebug(page)).settings.windowMode, { timeout: 10_000 })
    .toBe(expected);
  return readDebug(page);
}

async function withStarter<T>(
  userDataDir: string,
  run: (app: ElectronApplication, win: Page) => Promise<T>,
): Promise<T> {
  const starterRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const app = await electron.launch({
    args: [starterRoot],
    env: {
      ...process.env,
      GAME_KIT_USER_DATA_DIR: userDataDir,
    },
  });

  try {
    const win = await app.firstWindow();
    await expect(win.getByTestId('starter-main')).toBeVisible({ timeout: 15_000 });

    return await run(app, win);
  } finally {
    await app.close();
  }
}

async function sendNativeKey(app: ElectronApplication, win: Page, keyCode: 'F11' | 'Return'): Promise<void> {
  const bw = await app.browserWindow(win);
  await bw.evaluate((browserWin, key) => {
    const input = { keyCode: key, ...(key === 'Return' ? { modifiers: ['alt' as const] } : {}) };
    browserWin.webContents.sendInputEvent({ type: 'keyDown', ...input });
    browserWin.webContents.sendInputEvent({ type: 'keyUp', ...input });
  }, keyCode);
}

const electronTest = test.extend<{ userDataDir: string }>({
  userDataDir: async ({}, use) => {
    const dir = await mkdtemp(join(tmpdir(), 'gamekit-r1-electron-'));
    try {
      await use(dir);
    } finally {
      await rm(dir, { recursive: true, force: true, maxRetries: 3 });
    }
  },
});

electronTest('Electron retains native resize → language and F11 → mute across restarts', async ({ userDataDir }) => {
  const localized = await withStarter(userDataDir, async (app, win) => {
    const initial = await readDebug(win);
    expect(initial.settings.language).toBe('zh-CN');
    // No resolution picker: exercise native resize and use the OS-adjusted content size.
    const bw = await app.browserWindow(win);
    await expect.poll(() => bw.evaluate((browserWin) => browserWin.isVisible())).toBe(true);
    const resolution = await bw.evaluate((browserWin) => {
      const before = browserWin.getContentBounds();
      browserWin.setContentSize(before.width + 64, before.height);
      const { width, height } = browserWin.getContentBounds();
      return { width, height };
    });
    expect(resolution).not.toEqual(initial.settings.resolution);
    await expect.poll(async () => (await readDebug(win)).settings.resolution).toEqual(resolution);
    await win.getByTestId('btn-lang').click();
    const expected = { resolution, language: 'en-US' };
    expect((await readDebug(win)).settings).toMatchObject(expected);
    return expected;
  });
  const mutedFullscreen = { ...localized, windowMode: 'fullscreen', muted: true };

  // Boot reads the persisted settings into a fresh preload cache before the second native change.
  await withStarter(userDataDir, async (app, win) => {
    expect((await readDebug(win)).settings).toMatchObject({ ...localized, windowMode: 'windowed', muted: false });
    await sendNativeKey(app, win, 'F11');
    await waitForWindowMode(win, 'fullscreen');
    await win.getByTestId('btn-mute').click();
    expect((await readDebug(win)).settings).toMatchObject(mutedFullscreen);
  });

  await withStarter(userDataDir, async (_app, win) => {
    expect((await readDebug(win)).settings).toMatchObject(mutedFullscreen);
    await expect(win.getByTestId('btn-mute')).toHaveText('Unmute');
  });
});

electronTest('Electron preserves in-run progress across F11, Alt+Enter, settings toggle, and borderless recreate', async ({ userDataDir }) => {
  await withStarter(userDataDir, async (app, win) => {
    // Advance 3 turns so we have non-trivial in-run progress.
    for (let i = 0; i < 3; i += 1) {
      await win.getByTestId('btn-roll').click();
    }
    await expect(win.getByTestId('stat-turn')).toContainText('4');

    const baseline = await readDebug(win);
    const expectedAfterNextRoll = applyAction(baseline.gameState, { kind: 'roll' }).state;
    const startDisplayChanges = baseline.displayChangeCount;

    // 1. F11 round-trip (windowed -> fullscreen -> windowed)
    await sendNativeKey(app, win, 'F11');
    const afterF11On = await waitForWindowMode(win, 'fullscreen');
    expect(afterF11On.bootNonce).toBe(baseline.bootNonce);
    expect(afterF11On.gameState).toEqual(baseline.gameState);

    await sendNativeKey(app, win, 'F11');
    const afterF11Off = await waitForWindowMode(win, 'windowed');
    expect(afterF11Off.bootNonce).toBe(baseline.bootNonce);
    expect(afterF11Off.gameState).toEqual(baseline.gameState);

    // 2. Alt+Enter round-trip (windowed -> fullscreen -> windowed)
    await sendNativeKey(app, win, 'Return');
    const afterAltEnterOn = await waitForWindowMode(win, 'fullscreen');
    expect(afterAltEnterOn.bootNonce).toBe(baseline.bootNonce);
    expect(afterAltEnterOn.gameState).toEqual(baseline.gameState);

    await sendNativeKey(app, win, 'Return');
    const afterAltEnterOff = await waitForWindowMode(win, 'windowed');
    expect(afterAltEnterOff.bootNonce).toBe(baseline.bootNonce);
    expect(afterAltEnterOff.gameState).toEqual(baseline.gameState);

    // 3. Settings button round-trip (windowed -> fullscreen -> windowed)
    await win.getByTestId('btn-fullscreen').click();
    const afterBtnOn = await waitForWindowMode(win, 'fullscreen');
    expect(afterBtnOn.bootNonce).toBe(baseline.bootNonce);
    expect(afterBtnOn.gameState).toEqual(baseline.gameState);

    await win.getByTestId('btn-fullscreen').click();
    const afterBtnOff = await waitForWindowMode(win, 'windowed');
    expect(afterBtnOff.bootNonce).toBe(baseline.bootNonce);
    expect(afterBtnOff.gameState).toEqual(baseline.gameState);

    // Listeners must not duplicate: 6 toggles -> exactly 6 display-change notifications.
    expect(afterBtnOff.displayChangeCount - startDisplayChanges).toBe(6);

    // Next roll must match an uninterrupted same-seed run and fire exactly 1 action event.
    await win.getByTestId('btn-roll').click();
    await expect(win.getByTestId('stat-turn')).toContainText('5');
    const afterRoll = await readDebug(win);
    expect(afterRoll.gameState).toEqual(expectedAfterNextRoll);
    expect(afterRoll.actionEventCount - baseline.actionEventCount).toBe(1);

    // 4. Borderless recreate path: even when OS frame changes, saved in-run state survives.
    const expectedAfterBorderlessRoll = applyAction(afterRoll.gameState, { kind: 'roll' }).state;
    const nextWindowPromise = app.waitForEvent('window');
    await win.evaluate(async () => {
      const g: unknown = window;
      if (typeof g !== 'object' || g === null || !('__GAME_KIT_HOST__' in g)) return;
      const host = g.__GAME_KIT_HOST__;
      if (typeof host !== 'object' || host === null || !('display' in host)) return;
      const display = host.display;
      if (typeof display !== 'object' || display === null || !('apply' in display)) return;
      if (typeof display.apply === 'function') {
        await display.apply({ windowMode: 'borderless' });
      }
    });
    const borderlessWin = await nextWindowPromise;
    await expect(borderlessWin.getByTestId('starter-main')).toBeVisible({ timeout: 15_000 });
    const borderlessState = await waitForWindowMode(borderlessWin, 'borderless');
    expect(borderlessState.gameState).toEqual(afterRoll.gameState);

    await borderlessWin.getByTestId('btn-roll').click();
    await expect(borderlessWin.getByTestId('stat-turn')).toContainText('6');
    const afterBorderlessRoll = await readDebug(borderlessWin);
    expect(afterBorderlessRoll.gameState).toEqual(expectedAfterBorderlessRoll);
  });
});
