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
export interface UiCraftAuditOptions {
  /** Max CJK characters on primary buttons before flagging verbosity (default 8). */
  readonly maxButtonCjkChars?: number;
  /** Max Latin characters on primary buttons before flagging verbosity (default 20). */
  readonly maxButtonLatinChars?: number;
  /** Minimum effective rendered font size in px after CSS transform scaling (default 9.5). */
  readonly minEffectiveFontPx?: number;
  /** Require compiled Visual Bible CSS tokens (`--gk-ui-surface`) on `:root` (default false). */
  readonly requireThemeTokens?: boolean;
}

export interface UiCraftIssue {
  readonly code: 'TEXT_OVERFLOW' | 'VERBOSE_BUTTON' | 'MIDDOT_SAUSAGE' | 'MISSING_THEME_TOKENS' | 'MICRO_TEXT';
  readonly message: string;
  readonly selector?: string;
  readonly text?: string;
}

export interface UiCraftAuditReport {
  readonly ok: boolean;
  readonly hasThemeTokens: boolean;
  readonly issues: readonly UiCraftIssue[];
}

/**
 * Inspects a live rendered page for anti-AI-slop UI craft defects:
 * text clipping/overflow, verbose action buttons, middot sausages (`· ... ·`),
 * and optional Visual Bible theme token presence.
 */
export async function auditUiCraft(
  page: {
    evaluate<R>(
      fn: (arg: { maxCjk: number; maxLatin: number; minFontPx: number; requireTheme: boolean }) => R | Promise<R>,
      arg: { maxCjk: number; maxLatin: number; minFontPx: number; requireTheme: boolean },
    ): Promise<R>;
  },
  options: UiCraftAuditOptions = {},
): Promise<UiCraftAuditReport> {
  return page.evaluate(
    (cfg) => {
      const issues: Array<{
        code: 'TEXT_OVERFLOW' | 'VERBOSE_BUTTON' | 'MIDDOT_SAUSAGE' | 'MISSING_THEME_TOKENS' | 'MICRO_TEXT';
        message: string;
        selector?: string;
        text?: string;
      }> = [];
      const scope = globalThis as unknown as {
        document?: {
          documentElement: unknown;
          querySelectorAll(sel: string): ArrayLike<{
            tagName: string;
            textContent: string | null;
            className: string;
            scrollWidth: number;
            clientWidth: number;
            scrollHeight: number;
            clientHeight: number;
            offsetWidth?: number;
            getBoundingClientRect?: () => { width: number; height: number };
            getAttribute(name: string): string | null;
          }>;
        };
        getComputedStyle?: (el: unknown) => {
          display: string;
          visibility: string;
          overflowX: string;
          overflowY: string;
          fontSize?: string;
          getPropertyValue(prop: string): string;
        };
      };
      const doc = scope.document;
      if (!doc || !scope.getComputedStyle) {
        return { ok: true, hasThemeTokens: false, issues };
      }

      const rootStyle = scope.getComputedStyle(doc.documentElement);
      const hasThemeTokens = Boolean(rootStyle.getPropertyValue('--gk-ui-surface').trim());
      if (cfg.requireTheme && !hasThemeTokens) {
        issues.push({
          code: 'MISSING_THEME_TOKENS',
          message: 'Visual Bible CSS token --gk-ui-surface not found on :root',
        });
      }

      const cjkRe = /[\u3400-\u9fff\uf900-\ufaff]/;
      const middotRe = /·[^·\n]+·/;

      const nodes = Array.from(doc.querySelectorAll('button, [role="button"], .gk-btn, .gk-panel, [data-testid]'));
      for (const el of nodes) {
        const st = scope.getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (!text) continue;
        const id = el.getAttribute('data-testid') || el.className || el.tagName.toLowerCase();

        if (middotRe.test(text)) {
          issues.push({
            code: 'MIDDOT_SAUSAGE',
            selector: id,
            text,
            message: `Element "${id}" contains middot sausage string "${text}"`,
          });
        }

        if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') {
          const isCjk = cjkRe.test(text);
          const limit = isCjk ? cfg.maxCjk : cfg.maxLatin;
          if (text.length > limit) {
            issues.push({
              code: 'VERBOSE_BUTTON',
              selector: id,
              text,
              message: `Button "${id}" copy "${text}" (${text.length} chars) exceeds ${limit}-char verb budget`,
            });
          }
          if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2 && st.overflowX !== 'visible') {
            issues.push({
              code: 'TEXT_OVERFLOW',
              selector: id,
              text,
              message: `Button "${id}" text overflows horizontally (${el.scrollWidth}px > ${el.clientWidth}px)`,
            });
          }
          const parsedFont = st.fontSize ? Number.parseFloat(st.fontSize) : Number.NaN;
          const rectW = el.getBoundingClientRect ? el.getBoundingClientRect().width : 0;
          const scale = el.offsetWidth && el.offsetWidth > 0 && rectW > 0 ? rectW / el.offsetWidth : 1;
          const effectiveFont = Number.isFinite(parsedFont) ? parsedFont * scale : Number.NaN;
          if (text.length >= 6 && Number.isFinite(effectiveFont) && effectiveFont < cfg.minFontPx) {
            issues.push({
              code: 'MICRO_TEXT',
              selector: id,
              text,
              message: `Button "${id}" renders micro-scaled text (${effectiveFont.toFixed(1)}px < ${cfg.minFontPx}px); use compact icon nodes + fixed inspector`,
            });
          }
        }
      }

      return { ok: issues.length === 0, hasThemeTokens, issues };
    },
    {
      maxCjk: options.maxButtonCjkChars ?? 8,
      maxLatin: options.maxButtonLatinChars ?? 20,
      minFontPx: options.minEffectiveFontPx ?? 9.5,
      requireTheme: options.requireThemeTokens ?? false,
    },
  );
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
