#!/usr/bin/env node
/**
 * Live browser UI Craft & Anti-Web-Slop Auditor for `game-kit` and external SDK projects.
 *
 * Launches Edge (or E2E_CHANNEL) via Playwright, inspects initial state plus optional `--click`
 * panel/drawer states using `@game-kit/cli-guards` (`auditUiCraft`) and CDP
 * `CSS.getPlatformFontsForNode` (catching silent fallback to Microsoft YaHei / system fonts),
 * and captures screenshots for human/agent red-team review.
 *
 * Usage:
 *   node scripts/audit-ui.mjs --url http://localhost:5178 --pixel --out test-results/ui-audit
 *   node scripts/audit-ui.mjs --url http://localhost:5178 --pixel --click "#btn-build" --click "#btn-tech"
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { auditUiCraft, waitVisualsReady } from '../packages/cli-guards/src/e2e.ts';

function parseViewport(raw) {
  const m = /^(\d+)x(\d+)$/i.exec(String(raw ?? '').trim());
  if (!m) throw new Error(`Invalid --viewport "${raw}" (expected WxH, e.g. 1440x820)`);
  return { width: Number(m[1]), height: Number(m[2]) };
}

function sanitizeStateName(sel, idx) {
  const clean = String(sel).replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase();
  return `state-${idx}-${clean || 'click'}`;
}

async function inspectPlatformFonts(page, forbidSystemFonts) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const selector = 'button, [role="button"], .gk-btn, .gk-panel, .gk-hud-badge, [class*="badge"], [class*="chip"], [class*="title"]';
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });

  const fontCounts = new Map();
  const cdpFontIssues = [];
  const sampled = nodeIds.slice(0, 60);

  for (const nodeId of sampled) {
    let fonts = [];
    try {
      const res = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      fonts = res.fonts ?? [];
    } catch {
      continue;
    }
    for (const f of fonts) {
      const key = `${f.familyName} (${f.isCustomFont ? 'custom' : 'system'})`;
      fontCounts.set(key, (fontCounts.get(key) ?? 0) + (f.glyphCount ?? 0));
      if (forbidSystemFonts && !f.isCustomFont && (f.glyphCount ?? 0) > 0) {
        cdpFontIssues.push({
          code: 'CDP_SYSTEM_FONT_GLYPHS',
          family: f.familyName,
          glyphCount: f.glyphCount,
          message: `Rendered ${f.glyphCount} glyphs via OS/system font "${f.familyName}" instead of a loaded custom game font`,
        });
      }
    }
  }

  // Deduplicate CDP issues by family name so output stays readable
  const deduped = [];
  const seen = new Set();
  for (const item of cdpFontIssues) {
    if (seen.has(item.family)) continue;
    seen.add(item.family);
    deduped.push(item);
  }

  return {
    platformFonts: Object.fromEntries(Array.from(fontCounts.entries()).sort((a, b) => b[1] - a[1])),
    cdpFontIssues: deduped,
  };
}

export async function runLiveUiAudit(options) {
  const viewport = parseViewport(options.viewport ?? '1440x820');
  const channel = process.env.E2E_CHANNEL ?? 'msedge';
  const pixel = Boolean(options.pixel);
  const forbidSystemFonts = Boolean(options.forbidSystemFonts || pixel);
  const requirePixelFrame = Boolean(options.requirePixelFrame || pixel);
  const requireThemeTokens = Boolean(options.requireTheme || pixel);
  const settleMs = Number(options.settleMs ?? 400);
  const clicks = options.clicks ?? [];
  const expectVisible = options.expectVisible ?? [];
  const failOnUncoveredPanels = Boolean(options.failOnUncoveredPanels);

  const outDir = options.out ? resolve(options.out) : null;
  if (outDir) mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch(channel === 'bundled' ? {} : { channel });
  try {
    const page = await browser.newPage({ viewport });
    await page.goto(options.url, { waitUntil: 'domcontentloaded' });
    await waitVisualsReady(page, { settleMs, throwOnBrokenImages: false });

    const seenVisiblePanels = new Set();
    const discoverPanels = async () =>
      page.evaluate(() => {
        const els = Array.from(
          document.querySelectorAll('.gk-panel, [class*="drawer"], [class*="modal"], [role="dialog"]'),
        );
        return els.map((el, idx) => {
          const id = el.id ? `#${el.id}` : el.getAttribute('data-testid') || el.className || `panel-${idx}`;
          const st = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const visible = st.display !== 'none' && st.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
          return { id, visible };
        });
      });

    const states = [];
    const captureState = async (name, expectedSel = null) => {
      const uiCraft = await auditUiCraft(page, {
        requireThemeTokens,
        forbidSystemFonts,
        requirePixelFrame,
        detectWebSlop: true,
      });
      const { platformFonts, cdpFontIssues } = await inspectPlatformFonts(page, forbidSystemFonts);
      const extraIssues = [];

      const panelSnap = await discoverPanels();
      for (const p of panelSnap) {
        if (p.visible) seenVisiblePanels.add(p.id);
      }

      if (expectedSel) {
        const isVis = await page.locator(expectedSel).first().isVisible().catch(() => false);
        if (!isVis) {
          extraIssues.push({
            code: 'EXPECTED_PANEL_NOT_VISIBLE',
            selector: expectedSel,
            message: `Expected "${expectedSel}" to be visible in state "${name}"`,
          });
        }
      }

      let screenshot = null;
      if (outDir) {
        screenshot = join(outDir, `${name}.png`);
        await page.screenshot({ path: screenshot });
      }
      const issues = [...uiCraft.issues, ...cdpFontIssues, ...extraIssues];
      states.push({
        name,
        screenshot,
        ok: issues.length === 0,
        hasThemeTokens: uiCraft.hasThemeTokens,
        issues,
        platformFonts,
      });
    };

    await captureState('initial');

    for (let i = 0; i < clicks.length; i += 1) {
      const sel = clicks[i];
      const locator = page.locator(sel).first();
      await locator.click({ timeout: 5000 });
      await page.waitForTimeout(200);
      await captureState(sanitizeStateName(sel, i + 1), expectVisible[i] ?? null);
    }

    const finalPanels = await discoverPanels();
    const uncoveredHiddenPanels = finalPanels.filter((p) => !seenVisiblePanels.has(p.id)).map((p) => p.id);
    const totalIssues =
      states.reduce((acc, s) => acc + s.issues.length, 0) +
      (failOnUncoveredPanels ? uncoveredHiddenPanels.length : 0);
    const report = {
      ok: totalIssues === 0,
      url: options.url,
      viewport,
      strictPixel: pixel,
      forbidSystemFonts,
      requirePixelFrame,
      requireThemeTokens,
      issueCount: totalIssues,
      uncoveredHiddenPanels,
      states,
    };

    if (outDir) {
      writeFileSync(join(outDir, 'ui-audit-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    }
    return report;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const { values } = parseArgs({
    options: {
      url: { type: 'string' },
      viewport: { type: 'string', default: '1440x820' },
      out: { type: 'string' },
      click: { type: 'string', multiple: true },
      'expect-visible': { type: 'string', multiple: true },
      'fail-on-uncovered': { type: 'boolean', default: false },
      pixel: { type: 'boolean', default: false },
      'require-theme': { type: 'boolean', default: false },
      'forbid-system-fonts': { type: 'boolean', default: false },
      'require-pixel-frame': { type: 'boolean', default: false },
      'settle-ms': { type: 'string', default: '400' },
    },
  });

  if (!values.url) {
    console.error(
      'Usage: node scripts/audit-ui.mjs --url <http://localhost:PORT> [--viewport 1440x820] [--pixel] [--require-theme] [--forbid-system-fonts] [--require-pixel-frame] [--click "#btn-build"] [--out test-results/ui-audit]',
    );
    process.exit(2);
  }

  const report = await runLiveUiAudit({
    url: values.url,
    viewport: values.viewport,
    out: values.out,
    clicks: values.click ?? [],
    expectVisible: values['expect-visible'] ?? [],
    failOnUncoveredPanels: values['fail-on-uncovered'],
    pixel: values.pixel,
    requireTheme: values['require-theme'],
    forbidSystemFonts: values['forbid-system-fonts'],
    requirePixelFrame: values['require-pixel-frame'],
    settleMs: Number(values['settle-ms']),
  });
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}
