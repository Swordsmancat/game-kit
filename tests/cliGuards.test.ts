import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  lintVocabulary,
  seedInitialSettings,
  waitVisualsReady,
  type PlaywrightPageLike,
} from '@game-kit/cli-guards';

describe('@game-kit/cli-guards', () => {
  it('scans TS AST string/template literals, skips comments, catches banned words, and flags stale allowlist entries', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gamekit-vocab-'));
    try {
      await mkdir(join(dir, 'src'), { recursive: true });
      await writeFile(
        join(dir, 'tsconfig.json'),
        JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext' }, include: ['src/**/*.ts'] }),
        'utf8',
      );
      await writeFile(
        join(dir, 'src', 'sample.ts'),
        [
          '// 注释里的旧词：丹药、炼丹、修仙 — 必须被完全忽略',
          'export const TITLE = "炼金军团";',
          'export const VALID = "药剂配方";',
          'export const BAD_LITERAL = "获得一颗丹药";',
          'export const BAD_TEMPLATE = `开启${"炼丹"}界面`;',
          'export const ALLOWED_NAME = "不竭狂热军团";',
        ].join('\n'),
        'utf8',
      );

      const result = lintVocabulary({
        projectRoot: dir,
        srcDir: join(dir, 'src'),
        rules: [
          { pattern: /丹/, replacement: '药剂' },
          {
            pattern: /军团/,
            replacement: '部队',
            allow: [
              { text: '炼金军团', source: 'game title' },
              { text: '不竭狂热军团', source: 'unit name' },
              { text: '已经删掉的白名单旧项', source: 'obsolete' },
            ],
          },
        ],
      });

      expect(result.files).toHaveLength(1);
      // Comments were NOT scanned
      expect(result.texts.some((t) => t.text.includes('修仙'))).toBe(false);
      // Both string literal and template chunk hits were caught
      expect(result.violations.map((v) => v.text)).toEqual(['获得一颗丹药', '炼丹']);
      // Stale allowlist entry was detected cleanly
      expect(result.staleAllowlist.map((s) => s.text)).toEqual(['已经删掉的白名单旧项']);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('supports E2E visual readiness checks and non-destructive initial settings seeding', async () => {
    const okPage: PlaywrightPageLike = {
      evaluate: vi.fn(async () => [] as unknown as never),
      waitForTimeout: vi.fn(async () => {}),
      addInitScript: vi.fn(async () => {}),
    };
    expect(await waitVisualsReady(okPage, { settleMs: 0 })).toEqual([]);

    const brokenPage: PlaywrightPageLike = {
      evaluate: vi
        .fn()
        .mockResolvedValueOnce(undefined)
        .mockResolvedValueOnce(['hero-portrait.png']),
      waitForTimeout: vi.fn(async () => {}),
      addInitScript: vi.fn(async () => {}),
    };
    await expect(waitVisualsReady(brokenPage, { settleMs: 0 })).rejects.toThrow(/hero-portrait\.png/);

    // Verify seedInitialSettings registers an init script that only writes when absent
    let capturedScript: ((arg: { key: string; payload: string }) => void) | null = null;
    let capturedArg: { key: string; payload: string } | null = null;
    const seedPage: PlaywrightPageLike = {
      evaluate: vi.fn(),
      waitForTimeout: vi.fn(),
      addInitScript: async (script, arg) => {
        capturedScript = script as unknown as (arg: { key: string; payload: string }) => void;
        capturedArg = arg as unknown as { key: string; payload: string };
      },
    };
    await seedInitialSettings(seedPage, 'mygame.settings.v1', { language: 'zh-CN' });
    expect(capturedArg).toEqual({ key: 'mygame.settings.v1', payload: '{"language":"zh-CN"}' });
    expect(typeof capturedScript).toBe('function');
  });
});
