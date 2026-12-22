import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildPxlProject,
  compileVisualBibleToPxlPalette,
} from '../tools/asset-pipelines/pxl_cli.mjs';
import {
  LIKENESS_TWIN,
  auditPixelCraft,
  auditTwinSprites,
  measureSceneMetrics,
  measureSpecksAndDither,
} from '../tools/asset-pipelines/audit_pixel_craft.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR_ROOT = join(REPO_ROOT, 'tools', 'asset-pipelines', 'vendor');
const DARK_AMBER_BIBLE = join(
  REPO_ROOT,
  'tools',
  'asset-pipelines',
  'presets',
  'dark-amber-pixel',
  'visual-bible.json',
);

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

describe('pixel-art offline toolchain (claude-pxl + codixel core + audit_pixel_craft)', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      await rm(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('enforces MIT-clean, media-free vendor hygiene for pxl and codixel (<400KB total)', () => {
    const pxlDir = join(VENDOR_ROOT, 'pxl');
    const codixelDir = join(VENDOR_ROOT, 'codixel');
    expect(existsSync(join(pxlDir, 'LICENSE'))).toBe(true);
    expect(existsSync(join(pxlDir, 'UPSTREAM_PIN.json'))).toBe(true);
    expect(existsSync(join(codixelDir, 'LICENSE'))).toBe(true);
    expect(existsSync(join(codixelDir, 'UPSTREAM_PIN.json'))).toBe(true);
    expect(existsSync(join(codixelDir, 'core', 'pixel.js'))).toBe(true);

    const forbiddenExts = new Set(['.png', '.gif', '.jpg', '.jpeg', '.mp4', '.ttf', '.otf', '.woff', '.woff2']);
    let totalBytes = 0;
    for (const dir of [pxlDir, codixelDir]) {
      for (const file of walkFiles(dir)) {
        const rel = relative(dir, file).replace(/\\/g, '/');
        expect(rel).not.toMatch(/(?:^|\/)(?:images|docs\/gallery)(?:\/|$)/i);
        expect(forbiddenExts.has(extname(rel).toLowerCase())).toBe(false);
        totalBytes += statSync(file).size;
      }
    }
    expect(totalBytes).toBeLessThan(400 * 1024);
  });

  it('compiles visual-bible.json -> palette.px.js, builds sprites + _n.png normal maps with isolated previews, and passes provenance validation', async () => {
    const work = await mkdtemp(join(tmpdir(), 'gamekit-pxl-test-'));
    tempDirs.push(work);

    const bible = JSON.parse(readFileSync(DARK_AMBER_BIBLE, 'utf8'));
    const compiled = compileVisualBibleToPxlPalette(bible, 'dark-amber-pixel/visual-bible.json');
    expect(compiled.palMap.k).toBe('#0e1118');
    expect(compiled.ramps.length).toBeGreaterThanOrEqual(4);

    const palPath = join(work, 'palette.px.js');
    writeFileSync(palPath, compiled.source, 'utf8');

    // Pick two non-ink keys from compiled palette for our test sprite
    const keys = Object.keys(compiled.palMap).filter((k) => k !== 'k');
    const c1 = keys[0]!;
    const c2 = keys[1]!;

    const artPath = join(work, 'props.px.js');
    writeFileSync(
      artPath,
      `include("./palette.px.js")
sprite("relic", { mx: true, outline: "k" }, \`
  ..${c2}${c2}
  .${c2}${c1}${c1}
  ${c2}${c1}${c1}${c1}
  ${c2}${c1}${c1}${c1}
  .${c1}${c1}${c1}\`, bump("dome", { depth: 1.2 }))

anim("relic_pulse", { base: "relic", fps: 6 },
  frame(),
  frame(rect(3, 2, 2, 2, "${c2}")))

sheet("relics", ["relic", "relic_pulse"], { pad: 1 })
`,
      'utf8',
    );

    const outDir = join(work, 'out');
    const previewDir = join(work, 'previews');
    const provPath = join(work, 'asset-provenance.json');

    const res = await buildPxlProject({
      file: artPath,
      outDir,
      previewDir,
      provenancePath: provPath,
    });

    expect(res.errors).toEqual([]);
    expect(existsSync(join(outDir, 'sprites', 'relic.png'))).toBe(true);
    expect(existsSync(join(outDir, 'sprites', 'relic_n.png'))).toBe(true);
    expect(existsSync(join(outDir, 'anims', 'relic_pulse.png'))).toBe(true);
    expect(existsSync(join(outDir, 'relics.png'))).toBe(true);
    expect(existsSync(join(outDir, 'relics.json'))).toBe(true);
    // Previews must stay isolated outside production outDir
    expect(existsSync(join(outDir, '_preview'))).toBe(false);
    expect(existsSync(join(previewDir, 'relic.png'))).toBe(true);

    // Exported sprite must pass codixel quantitative craft audit cleanly
    const craftReport = auditPixelCraft(join(outDir, 'sprites', 'relic.png'));
    expect(craftReport.passed).toBe(true);
    expect(craftReport.frames[0]?.nubs).toBe(0);
    expect(craftReport.frames[0]?.holes).toBe(0);

    // Generated asset-provenance.json must pass validate_asset_manifest.py
    const py = spawnSync(
      'python',
      [join(REPO_ROOT, 'tools', 'asset-pipelines', 'validate_asset_manifest.py'), '--manifest', provPath],
      { cwd: REPO_ROOT, encoding: 'utf8' },
    );
    expect(py.status).toBe(0);
  });

  it('runs codixel core rigging, spine bending, mode resize, and selective outline deterministically', async () => {
    const mod = await import('../tools/asset-pipelines/vendor/codixel/core/pixel.js');
    const P = mod.default as Record<string, any>;

    // Build a simple 24x24 creature on a solid background, removeBg, rig, and selout
    // Note: codixel Buf.rect takes (x0, y0, x1, y1, color) corner coordinates.
    const src = new P.Buf(24, 24);
    const bg = P.rgb(255, 0, 255);
    const cDark = P.rgb(35, 58, 92);
    const cMid = P.rgb(74, 134, 178);
    const cHi = P.rgb(184, 232, 248);
    src.rect(0, 0, 24, 24, bg);
    src.rect(7, 4, 17, 20, cMid);
    src.rect(9, 6, 15, 11, cHi);
    src.rect(7, 16, 17, 20, cDark);

    const cut = P.trim(P.removeBg(src, { tol: 12 }), 1);
    expect(cut.w).toBeGreaterThanOrEqual(10);

    const rig = new P.Rig(cut)
      .bone('body', null, Math.floor(cut.w / 2), cut.h - 3, Math.floor(cut.w / 2), 3)
      .bind({ joint: 2 });
    const owners = rig.ownerMap();
    expect(owners.w).toBe(cut.w);

    const posed = new P.Buf(cut.w + 8, cut.h + 8);
    rig.draw(posed, 4, 4, { body: 0.15 });
    const outlined = P.selout(P.rimLight(posed, [cDark, cMid, cHi]), cMid, cDark);
    expect(outlined.w).toBe(posed.w + 2);
    expect(P.colorCount(outlined).length).toBeGreaterThanOrEqual(3);
  });

  it('catches silhouette nubs, holes, translucent fringe, duplicate frames, and boiling calm loops in auditPixelCraft', async () => {
    const mod = await import('../tools/asset-pipelines/vendor/codixel/core/pixel.js');
    const P = mod.default as Record<string, any>;
    const cA = P.rgb(40, 60, 90);
    const cB = P.rgb(120, 180, 210);

    // 1. Clean 10x10 shaded block inside 14x14 frame (x0..x1, y0..y1) -> PASS
    const clean = new P.Buf(14, 14);
    clean.rect(2, 2, 12, 12, cA);
    clean.rect(4, 4, 10, 10, cB);
    expect(auditPixelCraft(clean).passed).toBe(true);

    // 2. Inject a 1px nub outside and a 1px interior hole + translucent fringe -> FAIL
    const dirty = new P.Buf(14, 14);
    dirty.rect(2, 2, 12, 12, cA);
    dirty.rect(4, 4, 10, 10, cB);
    dirty.pset(1, 6, cA); // 1px silhouette nub
    dirty.pset(6, 6, 0); // 1px interior hole
    dirty.px[0] = (128 << 24) | (cA & 0xffffff); // semi-transparent fringe
    const dirtyReport = auditPixelCraft(dirty);
    expect(dirtyReport.passed).toBe(false);
    const codes = new Set(dirtyReport.issues.map((i) => i.code));
    expect(codes.has('SILHOUETTE_NUBS')).toBe(true);
    expect(codes.has('SILHOUETTE_HOLES')).toBe(true);
    expect(codes.has('TRANSLUCENT_FRINGE')).toBe(true);

    // 3. Frozen 2-frame strip -> DUPLICATE_ADJACENT_FRAME
    const dupStrip = P.pack([clean, clean], { cols: 2, pad: 0 });
    const dupReport = auditPixelCraft(dupStrip, { frames: 2 });
    expect(dupReport.passed).toBe(false);
    expect(dupReport.issues.some((i) => i.code === 'DUPLICATE_ADJACENT_FRAME')).toBe(true);

    // 4. Boiling 2-frame calm loop (>20% full-frame pixels flip) -> EXCESSIVE_FRAME_DELTA
    const alt = new P.Buf(14, 14);
    alt.rect(2, 2, 12, 12, cB);
    alt.rect(4, 4, 10, 10, cA);
    const boilStrip = P.pack([clean, alt], { cols: 2, pad: 0 });
    const boilReport = auditPixelCraft(boilStrip, { frames: 2, calmLoop: true });
    expect(boilReport.passed).toBe(false);
    expect(boilReport.issues.some((i) => i.code === 'EXCESSIVE_FRAME_DELTA')).toBe(true);
  });

  it('distilled D1-D3 gates: detects surface specks, 3x3 dither fields, scene flatness/hot pixels, PULSE/LARGE_STEP/FAINT_MOVER, and twin silhouettes', async () => {
    const mod = await import('../tools/asset-pipelines/vendor/codixel/core/pixel.js');
    const P = mod.default as Record<string, any>;
    const cBg = P.rgb(70, 82, 110);
    const cAlt = P.rgb(180, 195, 220);
    const cHot = P.rgb(255, 240, 40);

    // D1a: Surface specks vs 3x3 checkerboard dither field
    const speckBuf = new P.Buf(32, 32);
    speckBuf.rect(0, 0, 32, 32, cBg);
    speckBuf.pset(8, 8, cAlt);
    speckBuf.pset(20, 14, cAlt);
    speckBuf.pset(12, 24, cAlt);
    const sp = measureSpecksAndDither(speckBuf);
    expect(sp.specksCount).toBe(3);
    expect(sp.ditherFieldCount).toBe(0);

    const ditherBuf = new P.Buf(32, 32);
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < 32; x += 1) {
        ditherBuf.pset(x, y, (x + y) % 2 === 0 ? cBg : cAlt);
      }
    }
    const df = measureSpecksAndDither(ditherBuf);
    expect(df.ditherFieldCount).toBeGreaterThan(100);
    const ditherAudit = auditPixelCraft(ditherBuf, { checkSpecks: true });
    expect(ditherAudit.issues.some((i) => i.code === 'WIDE_DITHER_FIELD')).toBe(true);

    // D1b: Scene mode flags huge flat non-dark wall + hot overexposed patch
    const flatScene = new P.Buf(48, 48);
    flatScene.rect(0, 0, 48, 48, cBg);
    flatScene.rect(2, 2, 14, 14, cHot);
    const sceneMetrics = measureSceneMetrics(flatScene);
    expect(sceneMetrics.largestFlatRatio).toBeGreaterThan(0.5);
    expect(sceneMetrics.hotRatio).toBeGreaterThan(0.01);
    const sceneAudit = auditPixelCraft(flatScene, { mode: 'scene' });
    expect(sceneAudit.passed).toBe(false);
    expect(sceneAudit.issues.some((i) => i.code === 'SCENE_FLAT_REGION')).toBe(true);
    expect(sceneAudit.issues.some((i) => i.code === 'SCENE_HOT_OVEREXPOSED')).toBe(true);

    // D2: LARGE_FRAME_STEP & FAINT_MOVER
    const base = new P.Buf(20, 20);
    base.rect(4, 4, 16, 16, cBg);
    const tinyShift = new P.Buf(20, 20);
    tinyShift.rect(4, 4, 16, 16, cBg);
    tinyShift.pset(4, 4, cAlt); // only 1px span change
    const faintStrip = P.pack([base, tinyShift], { cols: 2, pad: 0 });
    const faintAudit = auditPixelCraft(faintStrip, { frames: 2, checkMover: true });
    expect(faintAudit.issues.some((i) => i.code === 'FAINT_MOVER')).toBe(true);

    const bigFlash = new P.Buf(20, 20);
    bigFlash.rect(4, 4, 16, 16, cAlt);
    const spikeStrip = P.pack([base, tinyShift, base, bigFlash, base], { cols: 5, pad: 0 });
    const spikeAudit = auditPixelCraft(spikeStrip, { frames: 5, maxFrameDelta: 0.9 });
    expect(spikeAudit.transitionStats).not.toBeNull();
    expect(spikeAudit.issues.some((i) => i.code === 'LARGE_FRAME_STEP')).toBe(true);

    // D3: Twin silhouette detector catches mirrored copy-paste while passing distinct shapes
    const rockA = new P.Buf(24, 24);
    rockA.rect(4, 10, 18, 22, cBg);
    rockA.rect(6, 5, 13, 12, cAlt);
    // Horizontally mirrored rockA (same silhouette)
    const rockMirror = new P.Buf(24, 24);
    for (let y = 0; y < 24; y += 1) {
      for (let x = 0; x < 24; x += 1) {
        rockMirror.px[y * 24 + (23 - x)] = rockA.px[y * 24 + x];
      }
    }
    // Distinct tall pillar
    const pillar = new P.Buf(24, 24);
    pillar.rect(9, 2, 15, 22, cBg);
    pillar.rect(10, 4, 14, 8, cAlt);

    const twinFail = auditTwinSprites([
      { label: 'rockA', buf: rockA },
      { label: 'rockMirror', buf: rockMirror },
    ]);
    expect(twinFail.passed).toBe(false);
    expect(twinFail.twins[0]?.flipped).toBe(true);
    expect(twinFail.twins[0]?.all).toBeGreaterThanOrEqual(LIKENESS_TWIN);

    const twinPass = auditTwinSprites([
      { label: 'rockA', buf: rockA },
      { label: 'pillar', buf: pillar },
    ]);
    expect(twinPass.passed).toBe(true);
  });
});
