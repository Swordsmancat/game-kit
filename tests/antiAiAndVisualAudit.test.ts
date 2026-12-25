import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { GameAdapter } from '@game-kit/plugin-dev-console/pure';
import { DEFAULT_ANTI_AI_SLOP_RULES, auditUiCraft, evaluateVocabularyRules } from '@game-kit/cli-guards';
import { createGameCliDispatcher } from '../packages/game-cli/src/dispatcher';
import { createOutpostDevAdapter } from '../games/p1-2d-outpost/src/dev/adapter';

const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
const tempDirs: string[] = [];

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('V2-Stage 2 anti-AI-slop guards, VLM rubric v2, and audit --visual', () => {
  it('catches backend jargon, middot sausages, placeholder leaks, and +0% clutter via DEFAULT_ANTI_AI_SLOP_RULES', () => {
    const res = evaluateVocabularyRules(
      [
        { file: 'src/ui/card.ts', line: 10, text: '触发抽取逻辑权重' },
        { file: 'src/ui/hud.ts', line: 22, text: '第 1 关 · 12 金币 · 3 护盾' },
        { file: 'src/ui/tooltip.ts', line: 30, text: '暴击率 +0%' },
        { file: 'src/ui/btn.ts', line: 40, text: 'TODO 临时按钮' },
        { file: 'src/ui/clean.ts', line: 50, text: '点燃火盆' },
      ],
      DEFAULT_ANTI_AI_SLOP_RULES,
    );
    expect(res.violations).toHaveLength(4);
    expect(res.violations.map((v) => v.file)).toEqual([
      'src/ui/card.ts',
      'src/ui/hud.ts',
      'src/ui/tooltip.ts',
      'src/ui/btn.ts',
    ]);
  });

  it('supports VLM rubric v2 (6 dimensions including ui_game_craft and depth_and_grounding)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'game-kit-vlm-v2-'));
    tempDirs.push(dir);
    const framePath = join(dir, 'frame.png');
    writeFileSync(framePath, 'stub');

    const packOut = execFileSync(
      pythonBin,
      [
        'tools/asset-pipelines/build_vlm_rubric_pack.py',
        '--mode', 'pack',
        '--game', 'v2-test',
        '--rubric-version', '2',
        '--frames', framePath,
      ],
      { encoding: 'utf8' },
    );
    const packet = JSON.parse(packOut) as { ok: boolean; rubricVersion: number; rubric: Array<{ id: string }> };
    expect(packet.ok).toBe(true);
    expect(packet.rubricVersion).toBe(2);
    expect(packet.rubric.map((d) => d.id)).toContain('ui_game_craft');
    expect(packet.rubric.map((d) => d.id)).toContain('depth_and_grounding');
    expect(packet.rubric).toHaveLength(6);

    const reviewPath = join(dir, 'v2_review.json');
    writeFileSync(
      reviewPath,
      JSON.stringify({
        scores: {
          style_consistency: 4,
          readability_0_5s: 5,
          perspective_scale: 4,
          ui_occlusion_truncation: 'pass',
          ui_game_craft: 4,
          depth_and_grounding: 5,
        },
        defects: [],
      }),
    );
    const valOut = execFileSync(
      pythonBin,
      ['tools/asset-pipelines/build_vlm_rubric_pack.py', '--mode', 'validate', '--review', reviewPath],
      { encoding: 'utf8' },
    );
    expect(JSON.parse(valOut)).toMatchObject({ ok: true, rubricVersion: 2, failedDimensions: [] });
  });

  it('runs game-kit audit --visual end-to-end with frame audit, contact sheet, and VLM v2 rubric artifact', () => {
    const dir = mkdtempSync(join(tmpdir(), 'game-kit-audit-vis-'));
    tempDirs.push(dir);

    execFileSync(
      pythonBin,
      [
        '-c',
        `
from PIL import Image
from pathlib import Path
d = Path(${JSON.stringify(dir)})
frame = Image.new('RGB', (160, 100), (24, 26, 30))
for y in range(30, 54):
    for x in range(40, 64):
        frame.putpixel((x, y), (242, 193, 78))
frame.save(d / 'frame.png')

for i in range(3):
    f = Image.new('RGB', (64, 64), (24, 26, 30))
    for y in range(20, 40):
        for x in range(8 + i * 10, 22 + i * 10):
            f.putpixel((x, y), (242, 193, 78))
    f.save(d / f'c_{i}.png')
`,
      ],
      { stdio: 'pipe' },
    );

    const metaPath = join(dir, 'frame-meta.json');
    writeFileSync(
      metaPath,
      JSON.stringify({
        formatVersion: 1,
        game: 'p1-2d-outpost',
        viewport: { width: 160, height: 100 },
        stepIndex: 1,
        entities: [{ id: 'hero', role: 'player', bbox: { x: 40, y: 30, width: 24, height: 24 } }],
        hud: [{ id: 'top-bar', role: 'hud', bbox: { x: 0, y: 0, width: 160, height: 16 } }],
      }),
    );

    const outpost = createOutpostDevAdapter();
    const cli = createGameCliDispatcher({ adapters: [outpost as unknown as GameAdapter], defaultArtifactDir: dir });
    const res = cli.dispatch({
      command: 'audit',
      game: 'p1-2d-outpost',
      visual: true,
      frame: join(dir, 'frame.png'),
      frameMeta: metaPath,
      bible: 'tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json',
      contactFrames: [join(dir, 'c_0.png'), join(dir, 'c_1.png'), join(dir, 'c_2.png')],
      artifactDir: dir,
    });

    expect(res.ok).toBe(true);
    expect(res.data).toMatchObject({
      gateStatuses: { visual: 'pass' },
      visual: { status: 'pass', issues: [] },
      advisoryDiagnostics: {
        firstSynergyTiming: { advisoryOnly: true },
        burstConcentration: { advisoryOnly: true },
        droughtTail: { advisoryOnly: true },
      },
    });
    expect(res.artifacts?.contactSheet).toBeTruthy();
    expect(res.artifacts?.vlmRubricPack).toBeTruthy();
    expect(existsSync(res.artifacts!.contactSheet!)).toBe(true);
    expect(existsSync(res.artifacts!.vlmRubricPack!)).toBe(true);

    for (const simulation of [true, false]) {
      const target = simulation ? cli : createGameCliDispatcher({ adapters: [{ ...outpost, policies: [], metrics: [] } as unknown as GameAdapter] });
      for (const profiles of [undefined, ['action'] as const]) {
        const valid = target.dispatch({ command: 'audit', game: outpost.id, profiles, frame: join(dir, 'frame.png'), frameMeta: metaPath, artifactDir: dir });
        expect(valid.data).toMatchObject({ gateStatuses: { visual: 'pass' }, visual: { status: 'pass' } });
      }
    }

    // Also verify pure previewAction contract on p1-2d-outpost
    const s0 = outpost.scenarios[0]!.createInitialState(101, {}, { getItem: () => null, setItem: () => true, removeItem: () => true });
    const preview = outpost.previewAction?.(s0, { kind: 'choose_opening', doctrine: 'merchant' }, {});
    expect(preview?.legal).toBe(true);
    expect(preview?.deltas.some((d) => d.field === 'gold' && d.after > d.before)).toBe(true);
  });

  it('flags 0c92afcb-style web admin navbar, system fonts, raw CSS 1px boxes, and SaaS card buttons via auditUiCraft', async () => {
    const makeNode = (spec: {
      tagName: string;
      className: string;
      text: string;
      width: number;
      height: number;
      fontFamily: string;
      borderWidth?: string;
      borderStyle?: string;
      borderImageSource?: string;
      blockKids?: number;
      chipKids?: number;
      exempt?: string;
    }) => {
      const node = {
        tagName: spec.tagName,
        className: spec.className,
        textContent: spec.text,
        scrollWidth: spec.width,
        clientWidth: spec.width,
        scrollHeight: spec.height,
        clientHeight: spec.height,
        offsetWidth: spec.width,
        getBoundingClientRect: () => ({ width: spec.width, height: spec.height }),
        getAttribute: (k: string) => (k === 'data-gk-exempt' ? (spec.exempt ?? null) : null),
        querySelector: () => null,
        querySelectorAll: (sel: string) => {
          if (sel.includes('div, p')) {
            return Array.from({ length: spec.blockKids ?? 0 }, () => ({ textContent: 'block' }));
          }
          if (sel.includes('chip')) {
            return Array.from({ length: spec.chipKids ?? 0 }, () => ({ textContent: 'chip' }));
          }
          return [];
        },
        _style: {
          display: 'flex',
          visibility: 'visible',
          overflowX: 'hidden',
          overflowY: 'hidden',
          fontSize: '12px',
          fontFamily: spec.fontFamily,
          borderTopStyle: spec.borderStyle ?? 'solid',
          borderTopWidth: spec.borderWidth ?? '1px',
          borderImageSource: spec.borderImageSource ?? 'none',
          getPropertyValue: () => '',
        },
      };
      return node;
    };

    const runMockDom = async (
      nodes: ReturnType<typeof makeNode>[],
      bars: ReturnType<typeof makeNode>[],
      rootTokens: Record<string, string>,
      loadedFonts: string[],
      opts: Parameters<typeof auditUiCraft>[1],
    ) => {
      const rootEl = {
        _style: {
          display: 'block',
          visibility: 'visible',
          overflowX: 'visible',
          overflowY: 'visible',
          getPropertyValue: (prop: string) => rootTokens[prop] ?? '',
        },
      };
      const prevDoc = (globalThis as Record<string, unknown>).document;
      const prevGcs = (globalThis as Record<string, unknown>).getComputedStyle;
      const prevW = (globalThis as Record<string, unknown>).innerWidth;
      try {
        (globalThis as Record<string, unknown>).innerWidth = 1440;
        (globalThis as Record<string, unknown>).document = {
          documentElement: rootEl,
          fonts: loadedFonts.map((family) => ({ family, status: 'loaded' })),
          querySelectorAll: (sel: string) => (sel.includes('navbar') ? bars : nodes),
        };
        (globalThis as Record<string, unknown>).getComputedStyle = (el: { _style: unknown }) => el._style;
        return await auditUiCraft(
          { evaluate: async (fn, arg) => fn(arg) },
          opts,
        );
      } finally {
        (globalThis as Record<string, unknown>).document = prevDoc;
        (globalThis as Record<string, unknown>).getComputedStyle = prevGcs;
        (globalThis as Record<string, unknown>).innerWidth = prevW;
      }
    };

    // 1. Slop DOM replicating 0c92afcb (strip-bezel + JetBrains Mono + 1px solid + SaaS card button)
    const slopBar = makeNode({
      tagName: 'DIV',
      className: 'strip-bezel',
      text: '一阶 灵石 5595 造物 科技树',
      width: 1440,
      height: 34,
      fontFamily: '"JetBrains Mono", "Microsoft YaHei UI", sans-serif',
      chipKids: 6,
    });
    const slopCardBtn = makeNode({
      tagName: 'BUTTON',
      className: 'build-card',
      text: '灵泉眼 可放置 定时喷涌发光灵鱼与灵露 联动 紧挨古树触发灵泉润木结出双倍大灵果 120 灵石落位',
      width: 245,
      height: 110,
      fontFamily: '"JetBrains Mono", "Microsoft YaHei UI", sans-serif',
      borderWidth: '1px',
      borderImageSource: 'none',
      blockKids: 4,
    });
    const slopReport = await runMockDom(
      [slopCardBtn],
      [slopBar],
      {},
      [],
      { requireThemeTokens: true, forbidSystemFonts: true, requirePixelFrame: true },
    );
    expect(slopReport.ok).toBe(false);
    const slopCodes = new Set(slopReport.issues.map((i) => i.code));
    expect(slopCodes.has('MISSING_THEME_TOKENS')).toBe(true);
    expect(slopCodes.has('SYSTEM_FONT_IN_GAME_UI')).toBe(true);
    expect(slopCodes.has('RAW_CSS_BOX_CHROME')).toBe(true);
    expect(slopCodes.has('SAAS_CARD_BUTTON')).toBe(true);
    expect(slopCodes.has('FULL_WIDTH_WEB_BAR')).toBe(true);

    // 2. Clean pixel-9slice game DOM with loaded Fusion Pixel font and compact corner HUD badge + icon button
    const cleanBadge = makeNode({
      tagName: 'DIV',
      className: 'gk-hud-badge',
      text: '5595',
      width: 112,
      height: 36,
      fontFamily: '"Fusion Pixel 12px Monospaced SC", monospace',
      borderWidth: '8px',
      borderImageSource: 'url("data:image/png;base64,AA==")',
    });
    const cleanBtn = makeNode({
      tagName: 'BUTTON',
      className: 'gk-btn',
      text: '造物',
      width: 84,
      height: 36,
      fontFamily: '"Fusion Pixel 12px Monospaced SC", monospace',
      borderWidth: '8px',
      borderImageSource: 'url("data:image/png;base64,AA==")',
    });
    const cleanReport = await runMockDom(
      [cleanBadge, cleanBtn],
      [],
      {
        '--gk-ui-surface': '#1f2533',
        '--gk-font-grid': '12px',
        '--gk-chrome-style': '"pixel-9slice"',
        '--gk-ui-frame-image': 'url("data:image/png;base64,AA==")',
      },
      ['Fusion Pixel 12px Monospaced SC'],
      { requireThemeTokens: true, forbidSystemFonts: true, requirePixelFrame: true },
    );
    expect(cleanReport.ok).toBe(true);
    expect(cleanReport.issues).toEqual([]);
  });
});
