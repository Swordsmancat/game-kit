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
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { auditUiCraft, waitVisualsReady } from '../packages/cli-guards/src/e2e.ts';
import { spriteResponseAudit } from './audit-sprite-responses.mjs';
import { spriteSceneAudit } from './audit-sprite-scene.mjs';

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

  await cdp.detach();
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

// Runs in the page. The registry is a private Playwright handle, not a DOM attribute
// or game global. It follows individual drawers through reordering and class changes.
async function panelSnapshot([expected], registry) {
  const panels = document.querySelectorAll('.gk-panel, [class*="drawer"], [class*="modal"], [role="dialog"]');
  const pending = new Set(panels);
  if (expected) pending.add(expected);
  const visible = new Set();
  if (pending.size) {
    // Playwright's isVisible alone accepts transparent and offscreen elements.
    await new Promise(resolve => {
      const observer = new IntersectionObserver(entries => {
        for (const { target, intersectionRect } of entries) {
          if (intersectionRect.width > 0 && intersectionRect.height > 0 &&
              target.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, contentVisibilityAuto: true })) {
            visible.add(target);
          }
          pending.delete(target);
        }
        if (!pending.size) {
          observer.disconnect();
          resolve();
        }
      });
      for (const el of pending) observer.observe(el);
    });
  }
  const visiblePanels = [], hiddenPanels = [];
  for (const el of panels) {
    let id = registry.ids.get(el);
    if (!id) {
      const label = el.id ? `#${el.id}` : el.getAttribute('data-testid') || el.getAttribute('class') || 'dialog';
      const count = (registry.counts.get(label) ?? 0) + 1;
      registry.counts.set(label, count);
      id = registry.prefix + label + (count === 1 ? '' : ` (${count})`);
      registry.ids.set(el, id);
    }
    (visible.has(el) ? visiblePanels : hiddenPanels).push(id);
  }
  return { visiblePanels, hiddenPanels, expectedVisible: visible.has(expected) };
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
  if (expectVisible.length > clicks.length || expectVisible.some(sel => sel != null && !sel.trim())) {
    throw new Error('Each --expect-visible needs a nonempty selector and a corresponding --click');
  }
  if (options.spriteBase !== undefined && !options.spriteReview) throw new Error('--sprite-base requires --sprite-review');
  if ((options.spriteScene !== undefined || options.spritePreview) && !options.spriteReview) {
    throw new Error('--sprite-scene and --sprite-preview require --sprite-review');
  }
  const sprites = options.spriteReview === undefined ? null : spriteResponseAudit(options);

  const outDir = options.out ? resolve(options.out) : null;
  const scene = options.spriteScene === undefined ? null : spriteSceneAudit(options.spriteScene, sprites.urls, clicks.length, outDir);
  if (outDir) mkdirSync(outDir, { recursive: true });

  // A caller can reuse its browser process, never its page, cookies or cache.
  const browser = options.browser ?? await chromium.launch(channel === 'bundled' ? {} : { channel });
  let page;
  try {
    page = await browser.newPage({ viewport, ...(options.spritePreview && { serviceWorkers: 'block' }) });
    await sprites?.start(page);
    let registry;
    let documentNumber = 0;
    page.on('domcontentloaded', () => {
      documentNumber++;
      registry = undefined;
    });
    const states = [];
    const uncoveredStates = [];
    const captureState = async (step) => {
      const { name, expectVisible: expectedSel } = step;
      const uiCraft = await auditUiCraft(page, {
        requireThemeTokens,
        forbidSystemFonts,
        requirePixelFrame,
        detectWebSlop: true,
      });
      const { platformFonts, cdpFontIssues } = await inspectPlatformFonts(page, forbidSystemFonts);
      const extraIssues = [];

      registry ??= await page.evaluateHandle(number => ({
        ids: new WeakMap(), counts: new Map(), prefix: number > 1 ? `document ${number}: ` : '',
      }), documentNumber);
      const { visiblePanels, hiddenPanels, expectedVisible } = await page.locator(expectedSel ?? ':root')
        .first().evaluateAll(panelSnapshot, registry);
      if (expectedSel && !expectedVisible) {
        extraIssues.push({
          code: 'EXPECTED_PANEL_NOT_VISIBLE',
          selector: expectedSel,
          message: `Expected "${expectedSel}" to be visible in the viewport in state "${name}"`,
        });
      }

      let screenshot = null;
      if (outDir) {
        screenshot = join(outDir, `${name}.png`);
        await page.screenshot({ path: screenshot });
      }
      if (expectedSel && !expectedVisible) uncoveredStates.push({ ...step, reason: 'expectation-unmet' });
      const issues = [...uiCraft.issues, ...cdpFontIssues, ...extraIssues];
      await scene?.sample(page, states.length);
      states.push({
        ...step,
        visiblePanels,
        hiddenPanels,
        screenshot,
        ok: issues.length === 0,
        hasThemeTokens: uiCraft.hasThemeTokens,
        issues,
        platformFonts,
      });
    };

    let interrupted = false;
    try {
      const response = await page.goto(options.url, { waitUntil: 'domcontentloaded' });
      if (response && !response.ok()) throw new Error(`Game entry HTTP ${response.status()}`);
      await waitVisualsReady(page, { settleMs, throwOnBrokenImages: false });
      await captureState({ name: 'initial' });
    } catch (error) {
      uncoveredStates.push({ name: 'initial', reason: 'entry-failed', message: error.message });
      interrupted = true;
    }
    const steps = clicks.map((click, i) => ({
      name: sanitizeStateName(click, i + 1), click, expectVisible: expectVisible[i] ?? null,
    }));
    for (const step of steps) {
      if (interrupted) {
        uncoveredStates.push({ ...step, reason: 'skipped' });
        continue;
      }
      let reason = 'click-failed';
      try {
        await page.locator(step.click).first().click({ timeout: 5000 });
        reason = 'capture-failed';
        await page.waitForTimeout(200);
        await captureState(step);
      } catch (error) {
        uncoveredStates.push({ ...step, reason, message: error.message });
        interrupted = true;
      }
    }

    const seen = new Set(states.flatMap(s => s.visiblePanels));
    const uncoveredHiddenPanels = [...new Set(states.flatMap(s => s.hiddenPanels))].filter(id => !seen.has(id));
    const totalIssues = states.reduce((acc, s) => acc + s.issues.length, 0);
    const spriteReview = await sprites?.finish(page);
    const unverifiedSprites = spriteReview?.items.some(item => item.status !== 'matched') ?? false;
    const spriteScene = scene?.finish();
    const incomplete = uncoveredStates.length > 0 || uncoveredHiddenPanels.length > 0 || unverifiedSprites || Boolean(spriteScene?.incomplete);
    const report = {
      kind: options.spritePreview ? 'browser-preview' : 'live-browser',
      acceptance: 'not-evaluated',
      scope: (options.spritePreview ? 'Local PNG overrides, not deployed assets. ' : '') + (spriteScene
        ? 'Sampled UI, GET bytes and game-reported texture, mask and picking data. No visual or human acceptance.'
        : 'Sampled UI states and observed GET bytes only; not proof of sprite rendering or formal acceptance.'),
      ok: totalIssues === 0 && !interrupted && !unverifiedSprites && spriteScene?.ok !== false && !(failOnUncoveredPanels && incomplete),
      incomplete,
      url: options.url,
      viewport,
      strictPixel: pixel,
      forbidSystemFonts,
      requirePixelFrame,
      requireThemeTokens,
      issueCount: totalIssues,
      uncoveredHiddenPanels,
      uncoveredStates,
      ...(spriteReview && { spriteReview }),
      ...(spriteScene && { spriteScene }),
      states,
    };

    if (outDir) {
      writeFileSync(join(outDir, 'ui-audit-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    }
    return report;
  } finally {
    if (options.browser) await page?.close();
    else await browser.close();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const { values } = parseArgs({
    options: {
      help: { type: 'boolean', short: 'h' },
      url: { type: 'string' },
      viewport: { type: 'string', default: '1440x820' },
      out: { type: 'string' },
      click: { type: 'string', multiple: true },
      'expect-visible': { type: 'string', multiple: true },
      'fail-on-uncovered': { type: 'boolean', default: false },
      'sprite-review': { type: 'string' },
      'sprite-base': { type: 'string' },
      'sprite-preview': { type: 'boolean', default: false },
      'sprite-scene': { type: 'string' },
      pixel: { type: 'boolean', default: false },
      'require-theme': { type: 'boolean', default: false },
      'forbid-system-fonts': { type: 'boolean', default: false },
      'require-pixel-frame': { type: 'boolean', default: false },
      'settle-ms': { type: 'string', default: '400' },
    },
  });

  if (values.help || !values.url) {
    const help = `Usage: node scripts/audit-ui.mjs --url <http://localhost:PORT> [options]
  --viewport 1440x820  --settle-ms 400  --out <screenshots and ui-audit-report.json directory>
  --pixel  --require-theme  --forbid-system-fonts  --require-pixel-frame
  --click <selector>           Repeat for successive states after the initial view.
  --expect-visible <selector>  Nth expectation checks the first match after the Nth click.
  --fail-on-uncovered          Fail if a detected panel was never visible in the sampled viewport.
  --sprite-review <review.json>  Require successful GET bytes matching every offline candidate.
  --sprite-base <URL-prefix>     Sprite directory relative to --url (default ./sprites/).
  --sprite-preview               Override only reviewed PNGs on loopback in a new context. Not evidence of deployment.
  --sprite-scene <scene.json>    Verify poses, alpha overlap and picking via canvas.gameKitSpriteFrame.
Only the exact origin and path count; query strings are ignored. No extra requests are made.
A zero issueCount can still be incomplete. Neither a load nor this audit proves rendering or approval.`;
    if (values.help) console.log(help);
    else console.error(help);
    process.exit(values.help ? 0 : 2);
  }

  const report = await runLiveUiAudit({
    url: values.url,
    viewport: values.viewport,
    out: values.out,
    clicks: values.click ?? [],
    expectVisible: values['expect-visible'] ?? [],
    failOnUncoveredPanels: values['fail-on-uncovered'],
    spriteReview: values['sprite-review'],
    spriteBase: values['sprite-base'],
    spritePreview: values['sprite-preview'],
    spriteScene: values['sprite-scene'],
    pixel: values.pixel,
    requireTheme: values['require-theme'],
    forbidSystemFonts: values['forbid-system-fonts'],
    requirePixelFrame: values['require-pixel-frame'],
    settleMs: Number(values['settle-ms']),
  });
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.ok ? 0 : 1;
}
