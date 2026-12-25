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
      if (preset === 'dark-amber-pixel') {
        const png = readFileSync(`tools/asset-pipelines/presets/${preset}/sprites/frame.png`);
        const uri = `data:image/png;base64,${png.toString('base64')}`;
        expect(css).toContain(`--gk-ui-frame-image: url("${uri}");`);
        expect(css).toContain('--gk-ui-frame-slice: 4 5 6 7;');
        expect(css).toContain('--gk-ui-frame-width: 4px 5px 6px 7px;');
        expect(css).toContain('--gk-font-grid: 12px;');
        const values = JSON.parse(ts.slice(ts.indexOf('{'), ts.indexOf(' as const;')));
        expect(values).toMatchObject({ fontGridPx: 12, uiChrome: {
          textureUri: uri, slicePx: { top: 4, right: 5, bottom: 6, left: 7 },
        } });
      } else {
        expect(css).not.toContain('--gk-ui-frame-');
        expect(css).not.toContain('--gk-font-grid');
      }

      const pal = JSON.parse(readFileSync(outPal, 'utf8')) as { allColors: string[]; bgColors: string[]; fgColors: string[] };
      expect(pal.allColors.length).toBeGreaterThanOrEqual(8);
      expect(pal.bgColors.length).toBeGreaterThan(0);
      expect(pal.fgColors.length).toBeGreaterThan(0);
    }
  });

  it('detects a same-size frame substitution without replacing previously reviewed outputs', () => {
    const dir = makeTempDir();
    const source = 'tools/asset-pipelines/presets/dark-amber-pixel';
    const bible = join(dir, 'bible.json');
    const frame = join(dir, 'frame.png');
    const preset = JSON.parse(readFileSync(`${source}/visual-bible.json`, 'utf8'));
    preset.ui_chrome.texture_uri = 'frame.png';
    writeFileSync(bible, JSON.stringify(preset));
    writeFileSync(frame, readFileSync(`${source}/sprites/frame.png`));
    const css = join(dir, 'theme.css');
    const args = ['tools/asset-pipelines/compile_visual_bible.py', '--bible', bible, '--out-css', css,
      '--out-ts', join(dir, 'theme.ts'), '--out-palette', join(dir, 'palette.json')];
    const check = () => runPythonJson([...args, '--check']);
    expect(check().status).toBe(1);
    expect(existsSync(css)).toBe(false);
    expect(runPythonJson(args).status).toBe(0);
    const original = readFileSync(css, 'utf8');
    expect(check().status).toBe(0);
    execFileSync(pythonBin, ['-c', `from PIL import Image; Image.new('RGBA', (17,17), 'black').save(${JSON.stringify(frame)})`]);
    expect(check()).toMatchObject({ status: 1, json: { ok: false, issues: [expect.stringMatching(/^css outdated/), expect.stringMatching(/^ts outdated/)] } });
    expect(readFileSync(css, 'utf8')).toBe(original);
  });

  it('rejects incomplete or impossible cuts, untrusted textures and off-grid sizes before emitting a theme', () => {
    const dir = makeTempDir();
    const bible = join(dir, 'bible.json');
    const css = join(dir, 'theme.css');
    const preset = JSON.parse(readFileSync('tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json', 'utf8'));
    const image = readFileSync('tools/asset-pipelines/presets/dark-amber-pixel/sprites/frame.png');
    writeFileSync(join(dir, 'frame.png'), image);
    writeFileSync(join(dir, 'invalid.png'), 'not an image');
    const sides = preset.ui_chrome.slice_px;
    for (const changes of [
      { slice_px: [7, 5, 4, 6] }, { slice_px: { ...sides, left: undefined } }, { slice_px: { ...sides, top: true } },
      { slice_px: { ...sides, bottom: 13 } }, { slice_px: { ...sides, right: 11 } }, { style: 'paper-card' },
      { texture_uri: null }, { texture_uri: 'absent.png' }, { texture_uri: 'invalid.png' }, { texture_uri: '../frame.png' },
    ]) {
      writeFileSync(bible, JSON.stringify({ ...preset, ui_chrome: { ...preset.ui_chrome, texture_uri: 'frame.png', ...changes } }));
      const result = runPythonJson(['tools/asset-pipelines/compile_visual_bible.py', '--bible', bible, '--out-css', css]);
      expect(result).toMatchObject({ status: 1, json: { issues: [expect.stringContaining('ui_chrome.')] } });
    }
    preset.typography.scale.sm = 11;
    writeFileSync(bible, JSON.stringify(preset));
    expect(runPythonJson(['tools/asset-pipelines/compile_visual_bible.py', '--bible', bible, '--out-css', css]).json)
      .toMatchObject({ issues: [expect.stringContaining('typography.scale.sm')] });
    expect(existsSync(css)).toBe(false);
  });

  it('compiles integer frame_scale and self-hosted @font-face declarations while rejecting invalid inputs', () => {
    const dir = makeTempDir();
    const source = 'tools/asset-pipelines/presets/dark-amber-pixel';
    const preset = JSON.parse(readFileSync(`${source}/visual-bible.json`, 'utf8'));
    writeFileSync(join(dir, 'frame.png'), readFileSync(`${source}/sprites/frame.png`));

    const scaledBible = {
      ...preset,
      typography: {
        ...preset.typography,
        font_faces: [
          {
            family: 'Fusion Pixel 12px Monospaced SC',
            src: './fonts/fusion-pixel-12px.woff2',
            weight: '400',
            display: 'swap',
          },
        ],
      },
      ui_chrome: {
        ...preset.ui_chrome,
        texture_uri: 'frame.png',
        frame_scale: 2,
      },
    };
    const biblePath = join(dir, 'scaled-bible.json');
    const outCss = join(dir, 'scaled.css');
    const outTs = join(dir, 'scaled.ts');
    writeFileSync(biblePath, JSON.stringify(scaledBible));

    const okRes = runPythonJson([
      'tools/asset-pipelines/compile_visual_bible.py',
      '--bible', biblePath,
      '--out-css', outCss,
      '--out-ts', outTs,
    ]);
    expect(okRes.status).toBe(0);
    const css = readFileSync(outCss, 'utf8');
    expect(css).toContain('@font-face {');
    expect(css).toContain('font-family: "Fusion Pixel 12px Monospaced SC";');
    expect(css).toContain('src: url("./fonts/fusion-pixel-12px.woff2") format("woff2");');
    expect(css).toContain('--gk-ui-frame-slice: 4 5 6 7;');
    expect(css).toContain('--gk-ui-frame-width: 8px 10px 12px 14px;');
    expect(css).toContain('--gk-ui-frame-scale: 2;');
    const ts = readFileSync(outTs, 'utf8');
    expect(ts).toContain('"frameScale": 2');

    // Reject bad frame_scale and path traversal font_faces
    for (const bad of [
      { ...scaledBible, ui_chrome: { ...scaledBible.ui_chrome, frame_scale: 0 } },
      { ...scaledBible, ui_chrome: { ...scaledBible.ui_chrome, frame_scale: 1.5 } },
      {
        ...scaledBible,
        typography: {
          ...scaledBible.typography,
          font_faces: [{ family: 'Bad', src: '../escape.woff2' }],
        },
      },
      {
        ...scaledBible,
        typography: {
          ...scaledBible.typography,
          font_faces: [{ family: 'Bad', src: 'https://evil.example/font.woff2' }],
        },
      },
    ]) {
      writeFileSync(biblePath, JSON.stringify(bad));
      const res = runPythonJson(['tools/asset-pipelines/compile_visual_bible.py', '--bible', biblePath]);
      expect(res.status).toBe(1);
      expect(res.json.ok).toBe(false);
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

  it('preserves painted edges, registration and color through preparation, palette compilation and selective audits', () => {
    const dir = makeTempDir();
    const bible = 'tools/asset-pipelines/presets/tabletop-print-card/visual-bible.json';
    const palette = join(dir, 'palette.json');
    const prepare = 'tools/asset-pipelines/unify_2d_assets.py';
    const raw = join(dir, 'raw.png');
    const smooth = join(dir, 'paint.png');
    const flash = join(dir, 'flash.png');
    const pixel = join(dir, 'pixel.png');
    const batch = join(dir, 'batch.json');
    execFileSync(pythonBin, ['-c', `
from PIL import Image
im = Image.new('RGBA', (8, 6))
im.paste((12, 230, 114, 180), (2, 1, 6, 5))
im.putpixel((1, 3), (87, 32, 160, 65))
im.save(${JSON.stringify(raw)})`]);
    expect(runPythonJson(['tools/asset-pipelines/compile_visual_bible.py', '--bible', bible, '--out-palette', palette]).status).toBe(0);
    writeFileSync(batch, JSON.stringify([
      { input: raw, out: smooth, role: 'bg', emitHitflash: flash },
      { input: raw, out: pixel, spriteMode: 'pixel' },
    ]));
    expect(runPythonJson([prepare, '--batch', batch, '--bible', bible]).status).toBe(0);
    const inspect = (path: string) => JSON.parse(execFileSync(pythonBin, ['-c', `
from PIL import Image
import json, sys
im = Image.open(sys.argv[1]).convert('RGBA')
print(json.dumps([im.size, im.getpixel((1,3)), im.getpixel((2,2)), im.getchannel('A').getextrema()]))`, path], { encoding: 'utf8' }));
    expect(inspect(smooth)).toEqual([[8, 6], [87, 32, 160, 65], [12, 230, 114, 180], [0, 180]]);
    expect(inspect(flash)).toEqual([[8, 6], [255, 255, 255, 65], [255, 255, 255, 180], [0, 180]]);
    const [size, , , alpha] = inspect(pixel);
    expect(size).toEqual([4, 4]);
    expect(alpha).toEqual([255, 255]);
    const audit = (source: string, ...opts: string[]) => runPythonJson(['tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'sprite', '--image', smooth, '--bible', source, ...opts]);
    for (const source of [bible, palette]) {
      expect(audit(source).json).toMatchObject({ ok: true, alphaFringeRatio: null, paletteDriftRatio: null,
        contentBBox: { x: 1, y: 1, width: 5, height: 4 } });
      expect(audit(source, '--sprite-mode', 'pixel').json).toMatchObject({ ok: false, issues: [
        { code: 'ALPHA_FRINGE' }, { code: 'PALETTE_DRIFT' },
      ] });
    }
    expect(audit(bible, '--anchor', '0,0', '--hitbox-role', 'player_hurtbox', '--hitbox-ratio', '1.2').json)
      .toMatchObject({ ok: false, issues: [{ code: 'ANCHOR_OUTSIDE_CONTENT' }, { code: 'HITBOX_RATIO_OUT_OF_RANGE' }] });
    const manifest = join(dir, 'assets.json');
    writeFileSync(manifest, JSON.stringify({ formatVersion: 1, assets: ['smooth', 'pixel'].map(spriteMode => ({
      id: spriteMode, kind: '2d-sprite', source: 'test', license: 'local', rawFile: 'raw.png', outputPath: 'paint.png',
      importParams: { spriteMode }, selectedInBuild: true, meta2d: { alphaEdgeClean: true, anchor: [0.5, 0.5], frameCount: 1, clips: ['idle'] },
    })) }));
    expect(runPythonJson(['tools/asset-pipelines/validate_asset_manifest.py', '--manifest', manifest,
      '--check-pixels', '--visual-bible', palette]).json).toMatchObject({ issues: [
      { assetId: 'pixel', field: 'pixels.ALPHA_FRINGE' }, { assetId: 'pixel', field: 'pixels.PALETTE_DRIFT' },
    ] });
  });

  it('fits an unmarked canvas at fractional scale, rejects unknown media and still catches blank art', () => {
    const dir = makeTempDir();
    const bible = join(dir, 'bible.json');
    const input = join(dir, 'wide.png');
    const out = join(dir, 'fitted.png');
    const base = { formatVersion: 2, palette_tokens: { sky: { hex: ['#eeeeee'] } } };
    const prepare = ['tools/asset-pipelines/unify_2d_assets.py', '--bible', bible, '--input', input, '--out', out, '--target-size', '15'];
    const audit = ['tools/asset-pipelines/audit_visual_readability.py', '--mode', 'sprite', '--image', out, '--bible', bible];
    execFileSync(pythonBin, ['-c', `from PIL import Image; Image.new('RGBA',(10,4),(80,40,210,90)).save(${JSON.stringify(input)})`]);
    writeFileSync(bible, JSON.stringify({ ...base, style_anchor: { sprite_mode: 'smoth' } }));
    expect(runPythonJson(['tools/asset-pipelines/compile_visual_bible.py', '--bible', bible]).status).toBe(1);
    expect(runPythonJson(prepare).status).toBe(2);
    expect(existsSync(out)).toBe(false);
    writeFileSync(bible, JSON.stringify(base));
    expect(runPythonJson(prepare).status).toBe(0);
    expect(runPythonJson(audit).json).toMatchObject({ ok: true, contentBBox: { x: 0, y: 9, width: 15, height: 6 } });
    execFileSync(pythonBin, ['-c', `from PIL import Image; Image.new('RGBA',(10,4)).save(${JSON.stringify(out)})`]);
    expect(runPythonJson(audit).json).toMatchObject({ ok: false, issues: [{ code: 'EMPTY_SPRITE' }] });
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

  it('catches grid, RGB budget and palette violations on a mixed 2x framebuffer', () => {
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
    expect(codes).toContain('FRAME_COLOR_LIMIT');
    expect(codes).toContain('FRAME_PALETTE_DRIFT');
  });

  it('keeps drift limits and hitbox bounds through palette compilation and rejects empty palettes', () => {
    const dir = makeTempDir();
    const source = join(dir, 'bible.json');
    const compiled = join(dir, 'compiled.json');
    const sprite = join(dir, 'blade.png');
    const preset = JSON.parse(readFileSync('tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json', 'utf8'));
    preset.hitbox_ratios.custom = [0.1, 0.3];
    writeFileSync(source, JSON.stringify(preset));
    expect(runPythonJson(['tools/asset-pipelines/compile_visual_bible.py', '--bible', source, '--out-palette', compiled]).status).toBe(0);
    execFileSync(pythonBin, ['-c', `
from PIL import Image
im = Image.new('RGB', (100, 4), '#eef3f9')
im.paste('#00ff00', (0, 0, 13, 4))
im.save(${JSON.stringify(sprite)})`]);
    const audit = (path: string) => runPythonJson(['tools/asset-pipelines/audit_visual_readability.py', '--mode', 'sprite',
      '--image', sprite, '--bible', path, '--hitbox-role', 'custom', '--hitbox-ratio', '0.5']);
    for (const path of [source, compiled]) {
      expect(audit(path).json).toMatchObject({ ok: false, paletteDriftRatio: 0.13, issues: [
        { code: 'PALETTE_DRIFT' }, { code: 'HITBOX_RATIO_OUT_OF_RANGE' },
      ] });
    }
    writeFileSync(compiled, JSON.stringify({ allColors: [] }));
    expect(audit(compiled).json).toMatchObject({ ok: false, issues: [{ code: 'INVALID_PALETTE' }] });
    writeFileSync(source, JSON.stringify({ palette_tokens: { hero: { hex: ['#eef3f9', '#nope'] } } }));
    expect(audit(source).json).toMatchObject({ ok: false, issues: [{ code: 'INVALID_PALETTE' }] });
  });

  it('checks every cell at the real letterbox origin and distinguishes native, fractional and blank frames', () => {
    const dir = makeTempDir();
    execFileSync(pythonBin, ['-c', `
from PIL import Image
from pathlib import Path
d = Path(${JSON.stringify(dir)})
im = Image.new('RGB', (92, 64), '#0e1118')
im.save(d / 'blank.png')
for x in range(1, 91, 6):
    im.paste('#eef3f9', (x, 2, x + 3, 62))
im.save(d / 'clean.png')
im.putpixel((90, 61), (238, 243, 249))
im.save(d / 'split.png')`]);
    const audit = (name: string, ...args: string[]) => runPythonJson(['tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'pixel-frame', '--image', join(dir, `${name}.png`), ...args]);
    const viewport = ['--pixel-scale', '3', '--pixel-viewport', '1', '2', '90', '60'];
    expect(audit('clean', ...viewport).json).toMatchObject({ ok: true, gridChecked: true, splitEdgeBlocks: 0 });
    expect(audit('split', ...viewport).json).toMatchObject({ ok: false, splitEdgeBlocks: 1, issues: [{ code: 'MIXEL_GRID_VIOLATION' }] });
    expect(audit('clean', '--pixel-scale', '1').json).toMatchObject({ gridChecked: false, mixelEdgeRatio: null });
    expect(audit('blank', ...viewport).json).toMatchObject({ ok: false, issues: [{ code: 'SOLID_OR_BLANK_FRAME' }] });
    expect(audit('clean', '--pixel-scale', '3').json).toMatchObject({ ok: false, issues: [{ code: 'INVALID_PIXEL_SCALE' }] });
    expect(audit('clean', '--pixel-scale', '1.5').status).toBe(2);
    expect(audit('clean').status).toBe(2);
  });

  it('checks HD lighting on the composite, a small projectile on the base, and missing or mismatched evidence', () => {
    const dir = makeTempDir();
    execFileSync(pythonBin, ['-c', `
from PIL import Image
from pathlib import Path
d = Path(${JSON.stringify(dir)})
base = Image.new('RGB', (96, 64), '#0e1118')
base.paste('#eef3f9', (40, 28, 44, 32))
base.save(d / 'base.png')
base.resize((48, 32)).save(d / 'wrong.png')
final = base.copy()
for y in range(16):
    for x in range(96):
        final.putpixel((x, y), (30 + x % 20, 30 + y, 42))
final.save(d / 'lit.png')
base.paste('#00ff00', (40, 28, 44, 32))
base.save(d / 'drift.png')
base.paste('#ff00ff', (0, 0, 96, 26))
base.save(d / 'garish.png')`]);
    const meta = join(dir, 'frame-meta.json');
    const boxes = { viewport: { width: 48, height: 32 },
      entities: [{ id: 'blade', role: 'projectile', bbox: { x: 20, y: 14, width: 2, height: 2 } }],
      hud: [{ id: 'hp', bbox: { x: 0, y: 0, width: 12, height: 3 } }] };
    writeFileSync(meta, JSON.stringify(boxes));
    const audit = (base: string, image = 'lit') => runPythonJson(['tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'frame', '--image', join(dir, `${image}.png`), '--meta', meta, '--require-hud',
      '--pixel-base', join(dir, `${base}.png`), '--pixel-scale', '2', '--bible', 'tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json']);
    expect(audit('base').json).toMatchObject({ ok: true, entities: [{ bbox: { x: 40, y: 28, width: 4, height: 4 } }],
      pixelFrame: { gridChecked: true, entityPaletteDrift: [{ id: 'blade', ratio: 0 }] } });
    expect(audit('base', 'base').status).toBe(0);
    expect(audit('drift').json).toMatchObject({ ok: false, issues: [{ code: 'ENTITY_PALETTE_DRIFT', entityId: 'blade' }] });
    expect(audit('wrong').json).toMatchObject({ ok: false, issues: [{ code: 'PIXEL_BASE_SIZE_MISMATCH' }] });
    expect(audit('missing').json).toMatchObject({ ok: false, issues: [{ code: 'MISSING_PIXEL_IMAGE' }] });
    expect(audit('base', 'garish').json.issues).toContainEqual(expect.objectContaining({ code: 'HIGH_BG_SATURATION' }));
    writeFileSync(meta, JSON.stringify({ ...boxes, entities: [], hud: [] }));
    expect(audit('base').json).toMatchObject({ ok: false, issues: [{ code: 'MISSING_HUD_ROI' }, { code: 'MISSING_ENTITY_ROI' }] });
    writeFileSync(meta, JSON.stringify({ ...boxes, viewport: { width: 32, height: 32 } }));
    expect(audit('base').json).toMatchObject({ ok: false, issues: [{ code: 'FRAME_VIEWPORT_MISMATCH' }] });
  });

  it('attaches a moving tip to the painted pixel after independent crops, packing and rounding', () => {
    const dir = makeTempDir();
    const result = runPythonJson(['-c', `
import json, sys
from pathlib import Path
sys.path.insert(0, 'tools/asset-pipelines')
from pixel_forge import PixelCanvas, PixelPalette, pack_indexed_atlas
d = Path(${JSON.stringify(dir)})
palette = PixelPalette({'#T': '0e1118 ffe394'})
frames = []
points = {}
for name, tip in [('aim', (-4.5, -2)), ('fire', (8, -7.5))]:
    canvas = PixelCanvas(palette)
    canvas.dot('#', (0, 0))
    canvas.dot('T', tip)
    frames.append((name, *canvas.finish()))
    points[name] = {'tip': tip}
pack_indexed_atlas(frames, palette, d / 'body.png', d / 'body.mts', attachments=points, max_width=18)
print(json.dumps({'ok': True}))`]);
    expect(result.status).toBe(0);
    const manifest = execFileSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e',
      `import { ATLAS_MANIFEST } from './body.mts'; console.log(JSON.stringify(ATLAS_MANIFEST))`], { cwd: dir, encoding: 'utf8' });
    const positions = runPythonJson(['-c', `
import json
from PIL import Image
im = Image.open(${JSON.stringify(join(dir, 'body.png'))})
result = {}
for name, frame in json.loads(${JSON.stringify(manifest)}).items():
    x, y = frame['attachments']['tip']
    result[name] = [x - frame['ax'], y - frame['ay'], im.getpixel((frame['x'] + x, frame['y'] + y))]
print(json.dumps(result))`]);
    expect(positions.json).toEqual({ aim: [-4, -2, [255, 227, 148, 255]], fire: [8, -8, [255, 227, 148, 255]] });
  });
});
