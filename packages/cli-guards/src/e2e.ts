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
export const BANNED_WEB_SYSTEM_FONTS: readonly string[] = [
  'jetbrains mono',
  'cascadia mono',
  'consolas',
  'fira code',
  'microsoft yahei',
  'microsoft yahei ui',
  'segoe ui',
  'system-ui',
  '-apple-system',
  'blinkmacsystemfont',
  'inter',
  'roboto',
  'arial',
  'helvetica',
  'helvetica neue',
  'pingfang sc',
  'simhei',
  'simsun',
  'sans-serif',
  'serif',
  'monospace',
];

export interface UiCraftAuditOptions {
  /** Max CJK characters on primary buttons before flagging verbosity (default 8). */
  readonly maxButtonCjkChars?: number;
  /** Max Latin characters on primary buttons before flagging verbosity (default 20). */
  readonly maxButtonLatinChars?: number;
  /** Minimum effective rendered font size in px after CSS transform scaling (default 9.5). */
  readonly minEffectiveFontPx?: number;
  /** Require compiled Visual Bible CSS tokens (`--gk-ui-surface`) on `:root` (default false). */
  readonly requireThemeTokens?: boolean;
  /** Forbid IDE/OS default system fonts on visible UI (auto-enabled when `:root` sets `--gk-font-grid`). */
  readonly forbidSystemFonts?: boolean;
  /** Require pixel 9-slice `border-image` on visible bordered UI chrome (auto-enabled when `--gk-chrome-style` is `pixel-9slice` with frame image). */
  readonly requirePixelFrame?: boolean;
  /** Detect SaaS card buttons and full-width HTML web navbars (default true). */
  readonly detectWebSlop?: boolean;
  /** Max CJK characters inside a single `<button>` before flagging a SaaS card wall (default 28). */
  readonly maxCardButtonCjkChars?: number;
  /** Viewport width ratio threshold for flagging full-width HTML web navbars (default 0.85). */
  readonly maxWebBarWidthRatio?: number;
}

export type UiCraftIssueCode =
  | 'TEXT_OVERFLOW'
  | 'VERBOSE_BUTTON'
  | 'MIDDOT_SAUSAGE'
  | 'MISSING_THEME_TOKENS'
  | 'MICRO_TEXT'
  | 'SYSTEM_FONT_IN_GAME_UI'
  | 'RAW_CSS_BOX_CHROME'
  | 'SAAS_CARD_BUTTON'
  | 'FULL_WIDTH_WEB_BAR';

export interface UiCraftIssue {
  readonly code: UiCraftIssueCode;
  readonly message: string;
  readonly selector?: string;
  readonly text?: string;
}

export interface UiCraftAuditReport {
  readonly ok: boolean;
  readonly hasThemeTokens: boolean;
  readonly issues: readonly UiCraftIssue[];
}

interface UiCraftEvalArg {
  readonly maxCjk: number;
  readonly maxLatin: number;
  readonly minFontPx: number;
  readonly requireTheme: boolean;
  readonly forbidSystemFonts: boolean;
  readonly requirePixelFrame: boolean;
  readonly detectWebSlop: boolean;
  readonly maxCardCjk: number;
  readonly maxWebBarWidthRatio: number;
  readonly bannedFonts: readonly string[];
}

/**
 * Inspects a live rendered page for anti-AI-slop / anti-Web UI craft defects:
 * text clipping/overflow, verbose action buttons, middot sausages (`· ... ·`),
 * Visual Bible theme tokens, IDE/OS system font leaks, raw 1px CSS boxes in pixel themes,
 * SaaS card-wall buttons, and full-width HTML admin navbars.
 */
export async function auditUiCraft(
  page: {
    evaluate<R>(fn: (arg: UiCraftEvalArg) => R | Promise<R>, arg: UiCraftEvalArg): Promise<R>;
  },
  options: UiCraftAuditOptions = {},
): Promise<UiCraftAuditReport> {
  return page.evaluate(
    (cfg) => {
      const issues: Array<{
        code: UiCraftIssueCode;
        message: string;
        selector?: string;
        text?: string;
      }> = [];
      type DomNodeLike = {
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
        querySelector?(sel: string): unknown;
        querySelectorAll?(sel: string): ArrayLike<DomNodeLike>;
      };
      const scope = globalThis as unknown as {
        innerWidth?: number;
        document?: {
          documentElement: unknown;
          fonts?: Iterable<{ family: string; status: string }>;
          querySelectorAll(sel: string): ArrayLike<DomNodeLike>;
        };
        getComputedStyle?: (el: unknown) => {
          display: string;
          visibility: string;
          overflowX: string;
          overflowY: string;
          fontSize?: string;
          fontFamily?: string;
          borderTopStyle?: string;
          borderTopWidth?: string;
          borderImageSource?: string;
          getPropertyValue(prop: string): string;
        };
      };
      const doc = scope.document;
      if (!doc || !scope.getComputedStyle) {
        return { ok: true, hasThemeTokens: false, issues };
      }

      const stripQuotes = (s: string): string => s.trim().replace(/^["']+|["']+$/g, '');
      const rootStyle = scope.getComputedStyle(doc.documentElement);
      const hasThemeTokens = Boolean(rootStyle.getPropertyValue('--gk-ui-surface').trim());
      const hasFontGrid = Boolean(rootStyle.getPropertyValue('--gk-font-grid').trim());
      const chromeStyle = stripQuotes(rootStyle.getPropertyValue('--gk-chrome-style') || '');
      const hasFrameImage = Boolean(rootStyle.getPropertyValue('--gk-ui-frame-image').trim());

      const enforceNoSystemFonts = cfg.forbidSystemFonts || hasFontGrid;
      const enforcePixelFrame = cfg.requirePixelFrame || (chromeStyle === 'pixel-9slice' && hasFrameImage);

      if (cfg.requireTheme && !hasThemeTokens) {
        issues.push({
          code: 'MISSING_THEME_TOKENS',
          message: 'Visual Bible CSS token --gk-ui-surface not found on :root',
        });
      }

      const loadedFamilies = new Set<string>();
      if (doc.fonts) {
        for (const face of doc.fonts) {
          if (face.status === 'loaded') {
            loadedFamilies.add(stripQuotes(face.family).toLowerCase());
          }
        }
      }
      const bannedSet = new Set(cfg.bannedFonts.map((f) => f.toLowerCase()));
      const cjkRe = /[\u3400-\u9fff\uf900-\ufaff]/;
      const cjkGlobalRe = /[\u3400-\u9fff\uf900-\ufaff]/g;
      const middotRe = /·[^·\n]+·/;

      const seenFontSelectors = new Set<string>();
      const seenRawChromeSelectors = new Set<string>();

      const nodes = Array.from(
        doc.querySelectorAll(
          'button, [role="button"], .gk-btn, .gk-panel, .gk-hud-badge, [data-testid], [class*="drawer"], [class*="card"], [class*="panel"], [class*="modal"], [class*="bezel"], [class*="chip"]',
        ),
      );
      for (const el of nodes) {
        const st = scope.getComputedStyle(el);
        if (st.display === 'none' || st.visibility === 'hidden') continue;
        const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        if (rect && (rect.width <= 0 || rect.height <= 0)) continue;

        const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        const id = el.getAttribute('data-testid') || el.className || el.tagName.toLowerCase();
        const exempt = (el.getAttribute('data-gk-exempt') ?? '').split(/\s+/).filter(Boolean);

        if (text && middotRe.test(text)) {
          issues.push({
            code: 'MIDDOT_SAUSAGE',
            selector: id,
            text,
            message: `Element "${id}" contains middot sausage string "${text}"`,
          });
        }

        if (enforceNoSystemFonts && text && !exempt.includes('system-font') && !seenFontSelectors.has(id)) {
          const rawFamily = st.fontFamily ?? '';
          const primary = stripQuotes(rawFamily.split(',')[0] ?? '').toLowerCase();
          if (!primary || bannedSet.has(primary)) {
            seenFontSelectors.add(id);
            issues.push({
              code: 'SYSTEM_FONT_IN_GAME_UI',
              selector: id,
              text: text.slice(0, 40),
              message: `Element "${id}" renders with banned IDE/OS font "${primary || 'none'}" (${rawFamily})`,
            });
          } else if (doc.fonts && loadedFamilies.size > 0 && !loadedFamilies.has(primary)) {
            seenFontSelectors.add(id);
            issues.push({
              code: 'SYSTEM_FONT_IN_GAME_UI',
              selector: id,
              text: text.slice(0, 40),
              message: `Element "${id}" declares custom font "${primary}" which is not loaded in document.fonts`,
            });
          }
        }

        if (enforcePixelFrame && !exempt.includes('raw-box') && !seenRawChromeSelectors.has(id)) {
          const bw = Number.parseFloat(st.borderTopWidth ?? '0');
          const bStyle = st.borderTopStyle ?? 'none';
          const bImg = st.borderImageSource ?? 'none';
          if (bStyle === 'solid' && Number.isFinite(bw) && bw > 0 && (!bImg || bImg === 'none')) {
            seenRawChromeSelectors.add(id);
            issues.push({
              code: 'RAW_CSS_BOX_CHROME',
              selector: id,
              message: `Element "${id}" uses raw CSS solid border (${bw}px) without pixel 9-slice border-image`,
            });
          }
        }

        if (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') {
          if (text) {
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
            if (cfg.detectWebSlop && !exempt.includes('card-button')) {
              const cjkCount = (text.match(cjkGlobalRe) ?? []).length;
              const blockKids = el.querySelectorAll
                ? Array.from(el.querySelectorAll('div, p, section, header')).filter(
                    (k) => (k.textContent ?? '').trim().length > 0,
                  ).length
                : 0;
              if (cjkCount >= cfg.maxCardCjk || blockKids >= 3) {
                issues.push({
                  code: 'SAAS_CARD_BUTTON',
                  selector: id,
                  text: text.slice(0, 60),
                  message: `Button "${id}" acts as a SaaS text-wall card (${cjkCount} CJK chars, ${blockKids} nested blocks); use compact icon node + inspector`,
                });
              }
            }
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
          const rectW = rect ? rect.width : 0;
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

      if (cfg.detectWebSlop && scope.innerWidth && scope.innerWidth > 0) {
        const barCandidates = Array.from(
          doc.querySelectorAll(
            'header, nav, [class*="bezel"], [class*="toolbar"], [class*="navbar"], [class*="topbar"], [class*="header"], [class*="strip-bar"]',
          ),
        );
        for (const bar of barCandidates) {
          const st = scope.getComputedStyle(bar);
          if (st.display === 'none' || st.visibility === 'hidden') continue;
          const exempt = (bar.getAttribute('data-gk-exempt') ?? '').split(/\s+/).filter(Boolean);
          if (exempt.includes('toolbar')) continue;
          if (bar.querySelector && bar.querySelector('canvas')) continue;
          const rect = bar.getBoundingClientRect ? bar.getBoundingClientRect() : null;
          if (!rect || rect.height < 20 || rect.height > 76) continue;
          if (rect.width < scope.innerWidth * cfg.maxWebBarWidthRatio) continue;
          const chipCount = bar.querySelectorAll
            ? bar.querySelectorAll('button, [role="button"], [class*="chip"], [class*="badge"], [class*="pill"]').length
            : 0;
          if (chipCount >= 4) {
            const id = bar.getAttribute('data-testid') || bar.className || bar.tagName.toLowerCase();
            issues.push({
              code: 'FULL_WIDTH_WEB_BAR',
              selector: id,
              message: `Container "${id}" is a full-width HTML web toolbar (${Math.round(rect.width)}x${Math.round(rect.height)}px, ${chipCount} controls); replace with compact corner/diegetic HUD`,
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
      forbidSystemFonts: options.forbidSystemFonts ?? false,
      requirePixelFrame: options.requirePixelFrame ?? false,
      detectWebSlop: options.detectWebSlop ?? true,
      maxCardCjk: options.maxCardButtonCjkChars ?? 28,
      maxWebBarWidthRatio: options.maxWebBarWidthRatio ?? 0.85,
      bannedFonts: BANNED_WEB_SYSTEM_FONTS,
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
