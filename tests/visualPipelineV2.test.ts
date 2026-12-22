import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'game-kit-v2-visual-'));
  tempDirs.push(dir);
  return dir;
}

function runPythonJson(args: string[]): { status: number; json: Record<string, unknown> } {
  try {
    const out = execFileSync(pythonBin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { status: 0, json: JSON.parse(out) as Record<string, unknown> };
  } catch (err) {
    const e = err as { status?: number; stdout?: string };
    return {
      status: e.status ?? 1,
      json: e.stdout ? (JSON.parse(e.stdout) as Record<string, unknown>) : {},
    };
  }
}

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('V2-Stage 1 visual SSoT compiler, 3 presets, OKLab atlas, and 4-step de-stitching', () => {
  it('compiles all 3 built-in commercial presets into CSS tokens, TS constants, and palette JSON', () => {
    const dir = makeTempDir();
    const presets = ['dark-amber-pixel', 'tabletop-print-card', 'tactical-high-contrast'] as const;

    for (const preset of presets) {
      const biblePath = `tools/asset-pipelines/presets/${preset}/visual-bible.json`;
      const outCss = join(dir, preset, 'theme.tokens.css');
      const outTs = join(dir, preset, 'themeTokens.ts');
      const outPal = join(dir, preset, 'compiled.palette.json');

      const res = runPythonJson([
        'tools/asset-pipelines/compile_visual_bible.py',
        '--bible', biblePath,
        '--out-css', outCss,
        '--out-ts', outTs,
        '--out-palette', outPal,
      ]);

      expect(res.status).toBe(0);
      expect(res.json.ok).toBe(true);
      expect(res.json.preset).toBe(preset);
      expect(existsSync(outCss)).toBe(true);
      expect(existsSync(outTs)).toBe(true);
      expect(existsSync(outPal)).toBe(true);

      const css = readFileSync(outCss, 'utf8');
      expect(css).toContain('--gk-ui-surface:');
      expect(css).toContain('--gk-ui-accent:');
      expect(css).toContain('--gk-font-display:');

      const ts = readFileSync(outTs, 'utf8');
      expect(ts).toContain('export const VISUAL_THEME_TOKENS');
      expect(ts).toContain('contactShadowAlpha');

      const pal = JSON.parse(readFileSync(outPal, 'utf8')) as { allColors: string[]; bgColors: string[]; fgColors: string[] };
      expect(pal.allColors.length).toBeGreaterThanOrEqual(8);
      expect(pal.bgColors.length).toBeGreaterThan(0);
      expect(pal.fgColors.length).toBeGreaterThan(0);
    }
  });

  it('rejects broken visual-bible token references cleanly', () => {
    const dir = makeTempDir();
    const badBible = join(dir, 'bad-bible.json');
    writeFileSync(
      badBible,
      JSON.stringify({
        formatVersion: 2,
        palette_tokens: { bg: { hex: ['#112233'] } },
        ui_chrome: { style: 'paper-card', surface_token: 'missing_token' },
      }),
    );
    const res = runPythonJson(['tools/asset-pipelines/compile_visual_bible.py', '--bible', badBible]);
    expect(res.status).toBe(1);
    expect(res.json.ok).toBe(false);
  });

  it('unifies noisy heterogeneous sprites via OKLab so they pass audit_visual_readability.py', () => {
    const dir = makeTempDir();
    const biblePath = 'tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json';

    // Create a messy raw sprite with semi-transparent fringe & off-palette neon pixels
    execFileSync(
      pythonBin,
      [
        '-c',
        `
from PIL import Image
from pathlib import Path
d = Path(${JSON.stringify(dir)})
raw = Image.new('RGBA', (24, 24), (0, 0, 0, 0))
for y in range(4, 20):
    for x in range(6, 18):
        # Soft semi-transparent fringe on border, off-palette bright neon inside
        if x in (6, 17) or y in (4, 19):
            raw.putpixel((x, y), (255, 0, 255, 100))
        else:
            raw.putpixel((x, y), (240, 175, 55, 255))
raw.save(d / 'raw_hero.png')

# Bright oversaturated background tile
bg = Image.new('RGBA', (16, 16), (0, 255, 80, 255))
bg.save(d / 'raw_bg.png')
`,
      ],
      { stdio: 'pipe' },
    );

    const outActor = join(dir, 'hero_unified.png');
    const outFlash = join(dir, 'hero_flash.png');
    const outShadow = join(dir, 'hero_shadow.png');
    const unifyRes = runPythonJson([
      'tools/asset-pipelines/unify_2d_assets.py',
      '--bible', biblePath,
      '--input', join(dir, 'raw_hero.png'),
      '--out', outActor,
      '--role', 'actor',
      '--target-size', '32',
      '--outline-color', '#0e1118',
      '--emit-hitflash', outFlash,
      '--emit-shadow', outShadow,
    ]);
    expect(unifyRes.status).toBe(0);
    expect(existsSync(outActor)).toBe(true);
    expect(existsSync(outFlash)).toBe(true);
    expect(existsSync(outShadow)).toBe(true);

    // Must pass pixel readability audit (zero alpha fringe, zero palette drift)
    const auditRes = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'sprite',
      '--image', outActor,
      '--bible', biblePath,
      '--anchor', '0.5,0.9',
    ]);
    expect(auditRes.status).toBe(0);
    expect(auditRes.json.ok).toBe(true);
    expect(auditRes.json.alphaFringeRatio).toBe(0);
    expect(auditRes.json.paletteDriftRatio).toBe(0);

    // Background tile must be restrained to calm bg palette
    const outBg = join(dir, 'bg_unified.png');
    const bgRes = runPythonJson([
      'tools/asset-pipelines/unify_2d_assets.py',
      '--bible', biblePath,
      '--input', join(dir, 'raw_bg.png'),
      '--out', outBg,
      '--role', 'bg',
      '--target-size', '16',
    ]);
    expect(bgRes.status).toBe(0);
    const bgAudit = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'sprite',
      '--image', outBg,
      '--bible', biblePath,
    ]);
    expect(bgAudit.status).toBe(0);
    expect(bgAudit.json.ok).toBe(true);
  });

  it('builds indexed atlas with OKLab perceptual snapping, bayer2 dither, and 1px outline', () => {
    const dir = makeTempDir();
    const rawAnimDir = join(dir, 'raw', 'knight', 'idle');
    mkdirSync(rawAnimDir, { recursive: true });

    execFileSync(
      pythonBin,
      [
        '-c',
        `
from PIL import Image
from pathlib import Path
d = Path(${JSON.stringify(rawAnimDir)})
for i in range(2):
    im = Image.new('RGBA', (10, 10), (0, 0, 0, 0))
    for y in range(2, 8):
        for x in range(2 + i, 7 + i):
            im.putpixel((x, y), (220, 145, 45, 255))
    im.save(d / f'f{i}.png')
`,
      ],
      { stdio: 'pipe' },
    );

    const specPath = join(dir, 'atlas.spec.json');
    writeFileSync(
      specPath,
      JSON.stringify({
        snapPalettes: { knight: ['#232a38', '#d98a2b', '#ffe394'] },
        outputPalettes: { knight: ['#232a38', '#d98a2b', '#ffe394'] },
        entities: [
          {
            id: 'knight',
            dir: 'knight',
            palette: 'knight',
            steadyAnims: ['idle'],
            anims: { idle: { frames: 2, fps: 6 } },
          },
        ],
      }),
    );

    const outPng = join(dir, 'atlas.png');
    const outTs = join(dir, 'atlasManifest.ts');
    const stdout = execFileSync(
      pythonBin,
      [
        'tools/asset-pipelines/build_indexed_atlas.py',
        '--spec', specPath,
        '--raw-dir', join(dir, 'raw'),
        '--out-png', outPng,
        '--out-manifest', outTs,
        '--color-space', 'oklab',
        '--dither', 'bayer2',
        '--outline-color', '#0e1118',
      ],
      { encoding: 'utf8' },
    );

    expect(stdout).toContain('color_space=oklab');
    expect(existsSync(outPng)).toBe(true);
    expect(existsSync(outTs)).toBe(true);
    const manifest = readFileSync(outTs, 'utf8');
    expect(manifest).toContain('#0e1118');
  });

  it('catches mixels, smooth gradients/fonts, and palette split via audit_visual_readability --mode pixel-frame while passing clean 2x pixel framebuffers', () => {
    const dir = makeTempDir();
    const biblePath = 'tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json';

    execFileSync(
      pythonBin,
      [
        '-c',
        `
from PIL import Image, ImageDraw
from pathlib import Path
d = Path(${JSON.stringify(dir)})

# 1. Clean 2x integer-scaled pixel framebuffer locked strictly to dark-amber-pixel bible colors
low = Image.new('RGB', (160, 100), (14, 17, 24))
ld = ImageDraw.Draw(low)
ld.rectangle((8, 8, 151, 91), fill=(23, 28, 38), outline=(75, 86, 108))
ld.rectangle((30, 30, 52, 60), fill=(200, 211, 227), outline=(14, 17, 24))
ld.rectangle((96, 36, 120, 62), fill=(217, 138, 43), outline=(14, 17, 24))
ld.rectangle((10, 10, 48, 20), fill=(31, 37, 51), outline=(244, 185, 66))
clean_2x = low.resize((320, 200), Image.Resampling.NEAREST)
clean_2x.save(d / 'clean_2x.png')

# 2. Broken Frankenstein frame: 2x base + 1x smooth RGB gradient overlay + off-palette neon blocks
broken = clean_2x.copy()
bpx = broken.load()
for y in range(20, 180):
    for x in range(18, 300):
        if (x - 160) ** 2 + (y - 100) ** 2 <= 64 ** 2:
            # Smooth 1px gradient + off-palette green/pink hues -> mixels + color explosion + palette drift!
            bpx[x, y] = (min(255, (x * 3) % 256), min(255, 110 + (y % 140)), min(255, (x + y) % 256))
broken.save(d / 'broken_mixel.png')
`,
      ],
      { stdio: 'pipe' },
    );

    const cleanRes = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'pixel-frame',
      '--image', join(dir, 'clean_2x.png'),
      '--bible', biblePath,
      '--pixel-scale', '2',
    ]);
    expect(cleanRes.status).toBe(0);
    expect(cleanRes.json.ok).toBe(true);
    expect(cleanRes.json.mixelEdgeRatio).toBe(0);
    expect(cleanRes.json.paletteDriftRatio).toBe(0);

    const brokenRes = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'pixel-frame',
      '--image', join(dir, 'broken_mixel.png'),
      '--bible', biblePath,
      '--pixel-scale', '2',
    ]);
    expect(brokenRes.status).toBe(1);
    expect(brokenRes.json.ok).toBe(false);
    const codes = ((brokenRes.json.issues as Array<{ code: string }>) ?? []).map((i) => i.code);
    expect(codes).toContain('MIXEL_GRID_VIOLATION');
    expect(codes).toContain('SMOOTH_GRADIENT_OR_FONT_LEAK');
    expect(codes).toContain('FRAME_PALETTE_DRIFT');
  });
});
