import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const pythonBin = process.platform === 'win32' ? 'python' : 'python3';
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'game-kit-visual-'));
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

describe('P0-2 pixel-level visual readability auditor & contact sheet', () => {
  it('keeps letterbox bars out of frame and edge contrast metrics at 2x device scale', () => {
    const dir = makeTempDir();
    execFileSync(pythonBin, ['-c', `
from PIL import Image
from pathlib import Path
d = Path(${JSON.stringify(dir)})
for name, bg, fg in [('blank', '#aaaaaa', '#aaaaaa'), ('vivid', '#c85a5a', '#ffffff'),
                     ('camo', '#aaaaaa', '#aeaeae'), ('clean', '#222222', '#ffffff')]:
    im = Image.new('RGB', (132, 68), bg)
    im.paste(fg, (0, 0, 12, 12))
    if name == 'camo':
        im.paste('#ffffff', (70, 32, 88, 44))
    im.save(d / (name + '.png'))
    padded = Image.new('RGB', (216, 108), 'black')
    padded.paste(im, (34, 16))
    padded.save(d / (name + '-bars.png'))`]);
    const meta = join(dir, 'meta.json');
    const viewport = ['--pixel-viewport', '34', '16', '132', '68'];
    const audit = (image: string, ...args: string[]) => runPythonJson(['tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'frame', '--image', join(dir, `${image}.png`), '--meta', meta, '--require-hud', ...args]).json;
    function metadata(x: number, y: number, hudX: number, heroX = x - 2) {
      writeFileSync(meta, JSON.stringify({
        viewport: x ? { width: 108, height: 54 } : { width: 66, height: 34 },
        entities: [{ id: 'hero', role: 'player', bbox: { x: heroX, y, width: 8, height: 6 } }],
        hud: [{ id: 'hp', bbox: { x: hudX, y, width: 4, height: 6 } }],
      }));
    }
    metadata(0, 0, 60);
    const clean = audit('clean');
    const camo = audit('camo');
    metadata(17, 8, 1);
    expect(audit('clean-bars', ...viewport, '--pixel-scale', '2', '--pixel-base', join(dir, 'clean-bars.png')))
      .toMatchObject({ ok: true, luminanceStd: clean.luminanceStd, bgMeanSaturation: 0, hudBoxesChecked: 1,
        entities: [{ bbox: { x: 34, y: 16, width: 12, height: 12 }, localHaloContrast: 0.8667 }],
        pixelFrame: { gridChecked: true, pixelViewport: [34, 16, 132, 68] } });
    expect(audit('blank-bars', ...viewport)).toMatchObject({ luminanceStd: 0,
      issues: expect.arrayContaining([expect.objectContaining({ code: 'SOLID_OR_BLANK_FRAME' })]) });
    expect(audit('vivid-bars', ...viewport)).toMatchObject({ bgMeanSaturation: 0.55, issues: [{ code: 'HIGH_BG_SATURATION' }] });
    expect(audit('camo-bars', ...viewport)).toMatchObject({ luminanceStd: camo.luminanceStd,
      entities: [{ localHaloContrast: 0.0157, haloBgLuminance: 0.6667 }], issues: [{ code: 'LOW_HALO_CONTRAST' }] });
    metadata(17, 8, 16);
    expect(audit('clean-bars', ...viewport)).toMatchObject({ issues: [{ code: 'HUD_OCCLUSION', occludedRatio: 0.5 }] });
    metadata(17, 8, 16, 1);
    expect(audit('clean-bars', ...viewport).issues).toContainEqual(expect.objectContaining({ code: 'ENTITY_OUTSIDE_PIXEL_VIEWPORT' }));
    for (const rect of [['-1', '0', '132', '68'], ['34', '16', '0', '68'], ['34', '16', '132', '94']]) {
      expect(audit('clean-bars', '--pixel-viewport', ...rect, '--pixel-scale', '2')).toMatchObject({
        ok: false, issues: [{ code: 'INVALID_PIXEL_VIEWPORT' }],
      });
    }
  });

  it('detects alpha fringe, hitbox ratio violations, low halo contrast, HUD occlusion, and contact-sheet defects', () => {
    const dir = makeTempDir();

    // Generate deterministic synthetic test PNGs via Pillow
    const genScript = `
from PIL import Image
from pathlib import Path

d = Path(${JSON.stringify(dir)})

# 1. Clean sprite (opaque cyan box on transparent bg) vs fringe sprite (semi-transparent)
clean = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
for y in range(8, 24):
    for x in range(8, 24):
        clean.putpixel((x, y), (76, 201, 240, 255))
clean.save(d / 'clean_sprite.png')

fringe = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
for y in range(8, 24):
    for x in range(8, 24):
        fringe.putpixel((x, y), (76, 201, 240, 120))
fringe.save(d / 'fringe_sprite.png')

# 2. Live frame: dark neutral bg (#1B1E26), bright hero, camouflaged enemy
frame = Image.new('RGB', (200, 120), (27, 30, 38))
for y in range(40, 64):
    for x in range(40, 64):
        frame.putpixel((x, y), (232, 238, 242))  # high contrast hero
for y in range(40, 64):
    for x in range(120, 144):
        frame.putpixel((x, y), (32, 35, 44))     # camouflaged enemy
frame.save(d / 'frame.png')

# 3. 5-frame sequence: static, animated motion, and blinding flash
for i in range(5):
    f = Image.new('RGB', (64, 64), (27, 30, 38))
    for y in range(20, 40):
        for x in range(10 + i * 6, 24 + i * 6):
            f.putpixel((x, y), (255, 146, 43))
    f.save(d / f'motion_{i}.png')

static_f = Image.new('RGB', (64, 64), (27, 30, 38))
static_f.save(d / 'static.png')
flash_f = Image.new('RGB', (64, 64), (250, 250, 250))
flash_f.save(d / 'flash.png')
`;
    execFileSync(pythonBin, ['-c', genScript], { stdio: 'pipe' });

    const biblePath = join(dir, 'visual-bible.json');
    writeFileSync(
      biblePath,
      JSON.stringify({
        formatVersion: 1,
        palette_tokens: { hero: { hex: ['#4CC9F0', '#E8EEF2'] }, bg: { hex: ['#1B1E26'] } },
        readability_gates: { min_halo_contrast: 0.15, max_bg_saturation: 0.35, max_alpha_fringe_ratio: 0.08 },
        hitbox_ratios: { player_hurtbox: [0.4, 0.65] },
      }),
    );

    // Sprite checks
    const cleanRes = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'sprite',
      '--image', join(dir, 'clean_sprite.png'),
      '--bible', biblePath,
      '--anchor', '0.5,0.5',
      '--hitbox-role', 'player_hurtbox',
      '--hitbox-ratio', '0.5',
    ]);
    expect(cleanRes.status).toBe(0);
    expect(cleanRes.json.ok).toBe(true);

    const badSpriteRes = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'sprite',
      '--image', join(dir, 'fringe_sprite.png'),
      '--bible', biblePath,
      '--hitbox-role', 'player_hurtbox',
      '--hitbox-ratio', '1.2',
    ]);
    expect(badSpriteRes.status).toBe(1);
    expect(badSpriteRes.json.ok).toBe(false);
    const spriteCodes = (badSpriteRes.json.issues as Array<{ code: string }>).map((i) => i.code);
    expect(spriteCodes).toContain('ALPHA_FRINGE');
    expect(spriteCodes).toContain('HITBOX_RATIO_OUT_OF_RANGE');

    // Frame check: good hero vs camouflaged enemy + HUD occlusion
    const metaPath = join(dir, 'frame-meta.json');
    writeFileSync(
      metaPath,
      JSON.stringify({
        formatVersion: 1,
        game: 'test',
        viewport: { width: 200, height: 120 },
        stepIndex: 1,
        entities: [
          { id: 'hero', role: 'player', bbox: { x: 40, y: 40, width: 24, height: 24 } },
          { id: 'camo-slime', role: 'enemy', bbox: { x: 120, y: 40, width: 24, height: 24 } },
        ],
        hud: [{ id: 'popup', role: 'hud', bbox: { x: 44, y: 44, width: 40, height: 20 } }],
      }),
    );
    const frameRes = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'frame',
      '--image', join(dir, 'frame.png'),
      '--meta', metaPath,
      '--bible', biblePath,
    ]);
    expect(frameRes.status).toBe(1);
    const frameCodes = (frameRes.json.issues as Array<{ code: string }>).map((i) => i.code);
    expect(frameCodes).toContain('LOW_HALO_CONTRAST');
    expect(frameCodes).toContain('HUD_OCCLUSION');

    // 5-frame contact sheet: motion pass, static fail, flash fail
    const motionOut = join(dir, 'motion_sheet.png');
    const motionRes = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'contact-sheet',
      '--frames',
      join(dir, 'motion_0.png'),
      join(dir, 'motion_1.png'),
      join(dir, 'motion_2.png'),
      join(dir, 'motion_3.png'),
      join(dir, 'motion_4.png'),
      '--labels', 't-300ms,t-150ms,t0,t+100ms,t+250ms',
      '--out', motionOut,
    ]);
    expect(motionRes.status).toBe(0);
    expect(existsSync(motionOut)).toBe(true);

    const staticRes = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'contact-sheet',
      '--frames', join(dir, 'static.png'), join(dir, 'static.png'),
      '--out', join(dir, 'static_sheet.png'),
    ]);
    expect(staticRes.status).toBe(1);
    expect((staticRes.json.issues as Array<{ code: string }>).map((i) => i.code)).toContain('STATIC_SEQUENCE');

    const flashRes = runPythonJson([
      'tools/asset-pipelines/audit_visual_readability.py',
      '--mode', 'contact-sheet',
      '--frames', join(dir, 'static.png'), join(dir, 'flash.png'),
      '--out', join(dir, 'flash_sheet.png'),
    ]);
    expect(flashRes.status).toBe(1);
    expect((flashRes.json.issues as Array<{ code: string }>).map((i) => i.code)).toContain('FULLSCREEN_FLASH');

    // validate_asset_manifest.py --check-pixels catches fringe sprite even when alphaEdgeClean is falsely true
    const manifestPath = join(dir, 'asset-provenance.json');
    writeFileSync(
      manifestPath,
      JSON.stringify({
        formatVersion: 1,
        assets: [
          {
            id: 'bad-slime',
            kind: '2d-sprite',
            source: 'test',
            license: 'CC0',
            rawFile: 'raw.png',
            outputPath: 'fringe_sprite.png',
            selectedInBuild: true,
            meta2d: { alphaEdgeClean: true, anchor: [0.5, 0.5], frameCount: 1, clips: ['idle'] },
          },
        ],
      }),
    );
    const manifestRes = runPythonJson([
      'tools/asset-pipelines/validate_asset_manifest.py',
      '--manifest', manifestPath,
      '--check-pixels',
      '--asset-root', dir,
      '--visual-bible', biblePath,
    ]);
    expect(manifestRes.status).toBe(1);
    expect(manifestRes.json.ok).toBe(false);
  });

  it('reports missing selected and unreadable PNGs without requiring excluded assets', () => {
    const dir = makeTempDir();
    const path = join(dir, 'asset-provenance.json');
    const asset = { kind: '2d-sprite', source: 'local', license: 'CC0', rawFile: 'art.px.js',
      meta2d: { alphaEdgeClean: true, anchor: [0.5, 0.5], frameCount: 1, clips: ['base'] } };
    writeFileSync(path, JSON.stringify({ formatVersion: 1, assets: ['missing', 'corrupt', 'excluded'].map(id =>
      ({ ...asset, id, selectedInBuild: id !== 'excluded', outputPath: `${id}.png` })) }));
    writeFileSync(join(dir, 'corrupt.png'), 'bad');
    const result = runPythonJson(['tools/asset-pipelines/validate_asset_manifest.py', '--manifest', path, '--check-pixels']);
    expect(result).toMatchObject({ status: 1, json: { issues: [
      { assetId: 'missing', field: 'outputPath' }, { assetId: 'corrupt', field: 'outputPath' },
    ] } });
  });
});
