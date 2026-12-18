import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONSOLE_PROTOCOL_VERSION, validateCommandRequest, VISUAL_COMMANDS, type ConsoleResponse } from '@game-kit/plugin-dev-console/pure';
import { createUniqueRequestId, writeArtifactJson } from './artifactStore';
import type { DispatchRequest } from './dispatcher';

type PagePort = {
  innerWidth?: number;
  innerHeight?: number;
  __GAME_KIT_DEV__?: {
    game: string;
    dispatch(req: DispatchRequest): Promise<ConsoleResponse>;
    collectFrameMeta?: () => unknown;
  };
};

function isLocal(raw: string): boolean {
  if (!URL.canParse(raw)) return false;
  const url = new URL(raw);
  return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && !url.username && !url.password;
}

/** Attach only to a unique local opt-in tab. Never navigate it or launch a profile. */
export async function dispatchVisual(req: DispatchRequest): Promise<ConsoleResponse> {
  const requestId = req.requestId ?? createUniqueRequestId('visual');
  const fail = (message: string, code: 'INVALID_PLAN' | 'UNSUPPORTED_CAPABILITY' | 'INTERNAL_ERROR' = 'INVALID_PLAN'): ConsoleResponse =>
    ({ protocolVersion: CONSOLE_PROTOCOL_VERSION, requestId, ok: false, error: { code, message } });
  const issue = validateCommandRequest(req);
  if (issue) return fail(issue);
  if (!req.cdp || !isLocal(req.cdp) || !req.game || req.mode !== 'visual' || !VISUAL_COMMANDS.includes(req.command)) {
    return fail('Specify a visual command, game and a local http://127.0.0.1:<port> CDP endpoint');
  }
  const { cdp, artifactDir = 'test-results/game-kit', ...payload } = req;
  try {
    // Optional browser driver. Headless-only installations have no Playwright dependency.
    const { chromium } = await import('@playwright/test');
    const browser = await chromium.connectOverCDP(cdp, { timeout: 5000 });
    try {
      const matching = [];
      for (const page of browser.contexts().flatMap(context => context.pages())) {
        if (!isLocal(page.url()) || new URL(page.url()).searchParams.get('gameKitDev') !== '1') continue;
        if (await page.evaluate(() => (globalThis as PagePort).__GAME_KIT_DEV__?.game) === req.game) matching.push(page);
      }
      const page = matching[0];
      if (!page || matching.length !== 1) return fail(`Expected one ready ?gameKitDev=1 tab for ${req.game}, found ${matching.length}`, 'UNSUPPORTED_CAPABILITY');
      const result = await page.evaluate(async input => {
        const port = (globalThis as PagePort).__GAME_KIT_DEV__;
        if (!port || port.game !== input.game) throw new Error('Live target changed');
        return port.dispatch(input);
      }, { ...payload, requestId });
      if (result.ok && req.command === 'capture') {
        mkdirSync(artifactDir, { recursive: true });
        const captureDir = mkdtempSync(join(artifactDir, 'capture-'));
        const screenshot = join(captureDir, 'frame.png');
        await page.screenshot({ path: screenshot, timeout: 5000 });
        const frameMetaData = await page.evaluate(() => {
          const win = globalThis as PagePort;
          const port = win.__GAME_KIT_DEV__;
          if (port?.collectFrameMeta) return port.collectFrameMeta();
          return {
            formatVersion: 1,
            game: port?.game ?? 'unknown',
            viewport: { width: win.innerWidth ?? 0, height: win.innerHeight ?? 0 },
            stepIndex: 0,
            entities: [],
            hud: [],
          };
        });
        const frameMetaPath = join(captureDir, 'frame-meta.json');
        writeFileSync(frameMetaPath, `${JSON.stringify(frameMetaData, null, 2)}\n`, 'utf8');
        return {
          ...result,
          artifacts: {
            screenshot: screenshot.replace(/\\/g, '/'),
            frameMeta: frameMetaPath.replace(/\\/g, '/'),
          },
        };
      }
      const repro = req.command === 'replay.record' ? result.data : (result.data as { repro?: unknown } | undefined)?.repro;
      if (!repro) return result;
      return { ...result, artifacts: { repro: writeArtifactJson(artifactDir, requestId, 'repro.json', repro) } };
    } finally {
      // For a CDP attachment Playwright closes its connection, leaving the game running.
      await browser.close();
    }
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error), 'INTERNAL_ERROR');
  }
}
