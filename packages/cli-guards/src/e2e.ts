/**
 * Structural Playwright Page subset so `@game-kit/cli-guards` has zero hard runtime coupling to `@playwright/test`.
 */
export interface VisualGuardEvalArg {
  readonly canvasSelector: string | null;
  readonly requiredTestIds: readonly string[];
}

export interface SeedSettingsArg {
  readonly key: string;
  readonly payload: string;
}

export interface PlaywrightPageLike {
  evaluate<R>(fn: () => R | Promise<R>): Promise<R>;
  evaluate<R>(fn: (arg: string) => R | Promise<R>, arg: string): Promise<R>;
  evaluate<R>(fn: (arg: VisualGuardEvalArg) => R | Promise<R>, arg: VisualGuardEvalArg): Promise<R>;
  waitForTimeout(timeoutMs: number): Promise<void>;
  addInitScript(script: (arg: SeedSettingsArg) => void, arg: SeedSettingsArg): Promise<unknown>;
}

interface ImgLike {
  complete: boolean;
  naturalWidth: number;
  className: string;
  getAttribute(name: string): string | null;
  getBoundingClientRect(): { width: number; height: number };
  addEventListener(event: string, cb: () => void, opts: { once: boolean }): void;
  decode?(): Promise<void>;
}

export interface WaitVisualsOptions {
  /** Extra settle wait (ms) after fonts and images finish decoding. Default: `80`. */
  readonly settleMs?: number;
  /** When true (default), throws an Error if any visible `<img>` failed to decode (`naturalWidth === 0`). */
  readonly throwOnBrokenImages?: boolean;
}

/**
 * Waits until web fonts (`document.fonts.ready`) and every visible `<img>` finish decoding,
 * returning (and by default asserting against) any broken visible images before taking visual screenshots.
 */
export async function waitVisualsReady(
  page: PlaywrightPageLike,
  options: WaitVisualsOptions = {},
): Promise<readonly string[]> {
  await page.evaluate(async () => {
    const doc = (
      globalThis as unknown as {
        document?: {
          fonts?: { ready: Promise<unknown> };
          querySelectorAll(sel: string): ArrayLike<ImgLike>;
        };
      }
    ).document;
    if (!doc) return;
    if (doc.fonts) await doc.fonts.ready;
    const imgs = Array.from(doc.querySelectorAll('img'));
    await Promise.all(
      imgs.map(async (img) => {
        const style = (
          globalThis as unknown as { getComputedStyle?: (el: ImgLike) => { display: string; visibility: string } }
        ).getComputedStyle?.(img);
        if (style && (style.display === 'none' || style.visibility === 'hidden')) return;
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
        }
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => {});
        }
      }),
    );
  });

  const settleMs = options.settleMs ?? 80;
  if (settleMs > 0) await page.waitForTimeout(settleMs);

  const broken = await page.evaluate(() => {
    const doc = (
      globalThis as unknown as { document?: { querySelectorAll(sel: string): ArrayLike<ImgLike> } }
    ).document;
    if (!doc) return [] as string[];
    const list: string[] = [];
    for (const img of Array.from(doc.querySelectorAll('img'))) {
      const rect = img.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && (!img.complete || img.naturalWidth === 0)) {
        list.push(img.className || img.getAttribute('src') || 'img');
      }
    }
    return list;
  });

  if (options.throwOnBrokenImages !== false && broken.length > 0) {
    throw new Error(`Visible images failed to decode: ${broken.join(', ')}`);
  }
  return broken;
}

/**
 * Seeds a JSON settings slot via `page.addInitScript` ONLY when absent, so tests pin a deterministic
 * starting locale/config across reloads while still letting mid-test persistence writes survive reload.
 */
export interface SceneVisualGuardOptions {
  /** CSS selector for the scene-ready marker (default: `[data-scene-ready="true"]`). */
  readonly readySelector?: string;
  /** Maximum wait for scene-ready signal in milliseconds (default: 5000). */
  readonly readyTimeoutMs?: number;
  /** Optional canvas selector to verify non-black rendering. */
  readonly canvasSelector?: string;
  /** Key `data-testid`s that must be visible and not occluded at their center point. */
  readonly requiredTestIds?: readonly string[];
  readonly settleMs?: number;
}

export interface SceneVisualGuardReport {
  readonly sceneReady: boolean;
  readonly brokenImages: readonly string[];
  readonly blackCanvas: boolean;
  readonly occludedTestIds: readonly string[];
}

/**
 * Waits for a scene-ready signal, verifies fonts/images, checks for black-screen canvases,
 * and detects occluded key UI elements via `document.elementFromPoint`.
 */
export async function verifySceneVisuals(
  page: PlaywrightPageLike,
  options: SceneVisualGuardOptions = {},
): Promise<SceneVisualGuardReport> {
  const readySelector = options.readySelector ?? '[data-scene-ready="true"]';
  const readyTimeoutMs = options.readyTimeoutMs ?? 5000;
  const deadline = Date.now() + readyTimeoutMs;

  let sceneReady = false;
  while (Date.now() <= deadline) {
    sceneReady = await page.evaluate((sel: string) => {
      const doc = (globalThis as unknown as { document?: { querySelector(s: string): unknown } }).document;
      return Boolean(doc?.querySelector(sel));
    }, readySelector);
    if (sceneReady) break;
    await page.waitForTimeout(50);
  }
  if (!sceneReady) {
    throw new Error(`Scene ready signal "${readySelector}" not found within ${readyTimeoutMs}ms`);
  }

  const brokenImages = await waitVisualsReady(page, {
    settleMs: options.settleMs ?? 50,
    throwOnBrokenImages: false,
  });

  const inspection = await page.evaluate(
    (arg: { canvasSelector: string | null; requiredTestIds: readonly string[] }) => {
      const doc = (
        globalThis as unknown as {
          document?: {
            querySelector(s: string): unknown;
            createElement(tag: string): unknown;
            elementFromPoint(x: number, y: number): unknown;
          };
        }
      ).document;
      if (!doc) return { blackCanvas: false, occludedTestIds: [] as string[] };

      let blackCanvas = false;
      if (arg.canvasSelector) {
        const canvas = doc.querySelector(arg.canvasSelector) as {
          width: number;
          height: number;
        } | null;
        if (canvas && canvas.width > 0 && canvas.height > 0) {
          const probe = doc.createElement('canvas') as {
            width: number;
            height: number;
            getContext(kind: '2d'): {
              drawImage(src: unknown, x: number, y: number, w: number, h: number): void;
              getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray };
            } | null;
          };
          probe.width = 16;
          probe.height = 16;
          const ctx = probe.getContext('2d');
          if (ctx) {
            ctx.drawImage(canvas, 0, 0, 16, 16);
            const data = ctx.getImageData(0, 0, 16, 16).data;
            let nonBlack = 0;
            for (let i = 0; i < data.length; i += 4) {
              if ((data[i] ?? 0) > 6 || (data[i + 1] ?? 0) > 6 || (data[i + 2] ?? 0) > 6) {
                nonBlack += 1;
              }
            }
            blackCanvas = nonBlack === 0;
          }
        } else {
          blackCanvas = true;
        }
      }

      const occludedTestIds: string[] = [];
      for (const id of arg.requiredTestIds) {
        const el = doc.querySelector(`[data-testid="${id}"]`) as {
          getBoundingClientRect(): { left: number; top: number; width: number; height: number };
          contains(other: unknown): boolean;
        } | null;
        if (!el) {
          occludedTestIds.push(id);
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
          occludedTestIds.push(id);
          continue;
        }
        const hit = doc.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        if (!hit || (hit !== el && !el.contains(hit))) {
          occludedTestIds.push(id);
        }
      }

      return { blackCanvas, occludedTestIds };
    },
    {
      canvasSelector: options.canvasSelector ?? null,
      requiredTestIds: options.requiredTestIds ?? [],
    },
  );

  return {
    sceneReady,
    brokenImages,
    blackCanvas: inspection.blackCanvas,
    occludedTestIds: inspection.occludedTestIds,
  };
}
export async function seedInitialSettings(
  page: PlaywrightPageLike,
  storageKey: string,
  initialSettings: Readonly<Record<string, unknown>>,
): Promise<void> {
  await page.addInitScript(
    ({ key, payload }) => {
      const scope = globalThis as unknown as {
        localStorage?: { getItem(k: string): string | null; setItem(k: string, v: string): void };
      };
      if (scope.localStorage && scope.localStorage.getItem(key) === null) {
        scope.localStorage.setItem(key, payload);
      }
    },
    { key: storageKey, payload: JSON.stringify(initialSettings) },
  );
}
