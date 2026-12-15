/**
 * Structural Playwright Page subset so `@game-kit/cli-guards` has zero hard runtime coupling to `@playwright/test`.
 */
export interface PlaywrightPageLike {
  evaluate<R>(fn: () => R | Promise<R>): Promise<R>;
  waitForTimeout(timeoutMs: number): Promise<void>;
  addInitScript<Arg>(script: (arg: Arg) => void, arg: Arg): Promise<void>;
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
