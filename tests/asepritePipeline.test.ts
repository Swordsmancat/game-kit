import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const REPO_ROOT = resolve(import.meta.dirname, '..');
const SCRIPT = join(REPO_ROOT, 'tools/asset-pipelines/sync_aseprite.py');
const BIBLE = join(REPO_ROOT, 'tools/asset-pipelines/presets/dark-amber-pixel/visual-bible.json');

const tempDirs: string[] = [];
function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'gk-aseprite-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

function probeLocalAseprite(): string | null {
  try {
    const out = execFileSync('python', [SCRIPT, 'check-bin'], { encoding: 'utf8' });
    const parsed = JSON.parse(out) as { ok?: boolean; binary?: string };
    return parsed.ok && parsed.binary ? parsed.binary : null;
  } catch {
    return null;
  }
}

function createAnimations(binary: string, dir: string) {
  const script = join(dir, 'timeline.lua');
  const good = join(dir, 'hero.aseprite');
  const bad = join(dir, 'duplicate.aseprite');
  writeFileSync(script, `
local sprite = Sprite(16, 16)
local layer = sprite.layers[1]
for i, ms in ipairs({90, 120, 55, 150}) do
  local frame = i == 1 and sprite.frames[1] or sprite:newEmptyFrame()
  frame.duration = ms / 1000
  local image = Image(sprite.spec)
  image:clear(Color(32, 40, 63))
  for y = 0, 15 do
    for x = 0, 4 + i do image:drawPixel(x, y, Color(240, 180, 65)) end
  end
  sprite:newCel(layer, frame, image)
end
sprite:newTag(1, 2).name = 'idle'
local swing = sprite:newTag(3, 4)
swing.name = 'swing'
swing.aniDir = AniDir.REVERSE
app.frame = 1
local grip = sprite:newSlice(Rectangle(2, 3, 3, 4))
grip.name = 'grip'
grip.pivot = Point(1, 2)
sprite:saveAs(app.params.good)
sprite:newCel(layer, 4, layer:cel(3).image)
sprite:saveAs(app.params.bad)
`);
  execFileSync(binary, ['-b', '--script-param', `good=${good}`, '--script-param', `bad=${bad}`, '--script', script]);

  // Aseprite 1.3 Lua edits the first slice key even after app.frame changes.
  // Append two native records to the slice chunk before the CLI reads it back.
  const data = readFileSync(good);
  const firstFrame = 128;
  const frameEnd = firstFrame + data.readUInt32LE(firstFrame);
  let chunk = firstFrame + 16;
  while (chunk < frameEnd && data.readUInt16LE(chunk + 4) !== 0x2022) chunk += data.readUInt32LE(chunk);
  if (chunk >= frameEnd) throw new Error('Missing grip slice in Aseprite fixture');
  const end = chunk + data.readUInt32LE(chunk);
  const keys = [2, 7, 5, 4, 3, 2, 1, 3, 4, 6, 3, 3, 0, 1]; // frame, x, y, w, h, pivotX, pivotY
  const extra = Buffer.alloc(keys.length * 4);
  keys.forEach((value, i) => extra.writeInt32LE(value, i * 4));
  for (const offset of [0, firstFrame, chunk]) data.writeUInt32LE(data.readUInt32LE(offset) + extra.length, offset);
  data.writeUInt32LE(3, chunk + 6);
  writeFileSync(good, Buffer.concat([data.subarray(0, end), extra, data.subarray(end)]));
  return { good, bad };
}

function validateProvenance(path: string, totalAssets = 1) {
  const validator = join(REPO_ROOT, 'tools/asset-pipelines/validate_asset_manifest.py');
  const report = execFileSync('python', [validator, '--manifest', path, '--check-pixels'], { encoding: 'utf8' });
  expect(JSON.parse(report)).toMatchObject({ ok: true, totalAssets, issues: [] });
}

describe('sync_aseprite.py (Option B local Aseprite pipeline)', () => {
  it('exports visual-bible.json to Aseprite .gpl and 1xN palette.png', () => {
    const dir = makeTempDir();
    const outGpl = join(dir, 'palette.gpl');
    const outPng = join(dir, 'palette.png');

    const stdout = execFileSync(
      'python',
      [SCRIPT, 'export-palette', '--bible', BIBLE, '--out-gpl', outGpl, '--out-png', outPng],
      { encoding: 'utf8' },
    );
    const report = JSON.parse(stdout) as { ok: boolean; preset: string; colorCount: number };
    expect(report.ok).toBe(true);
    expect(report.preset).toBe('dark-amber-pixel');
    expect(report.colorCount).toBeGreaterThanOrEqual(16);

    const gpl = readFileSync(outGpl, 'utf8');
    expect(gpl.startsWith('GIMP Palette\n')).toBe(true);
    expect(gpl).toContain('Name: dark-amber-pixel');
    expect(gpl).toContain('accent_amber_0');
    expect(existsSync(outPng)).toBe(true);
  });

  const asepriteBin = probeLocalAseprite();
  it.skipIf(!asepriteBin)(
    'round-trips a real .aseprite file into diffuse, normal, emissive, flash, TS manifest, and provenance',
    () => {
      const dir = makeTempDir();
      const srcPng = join(dir, 'hero_raw.png');
      const srcAse = join(dir, 'hero.aseprite');
      const outDir = join(dir, 'out');
      const prov = join(dir, 'asset-provenance.json');

      // Create a crisp 16x16 sprite with a bright amber emissive core via Pillow, then convert to real .aseprite
      execFileSync('python', [
        '-c',
        `
from PIL import Image
im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
px = im.load()
for y in range(2, 14):
    for x in range(3, 13):
        px[x, y] = (142, 157, 181, 255)
for y in range(5, 9):
    for x in range(6, 10):
        px[x, y] = (244, 185, 66, 255)
im.save(r"${srcPng}")
`,
      ]);
      execFileSync(asepriteBin!, ['-b', srcPng, '--save-as', srcAse]);
      expect(existsSync(srcAse)).toBe(true);

      const stdout = execFileSync(
        'python',
        [
          SCRIPT,
          'sync',
          '--aseprite',
          asepriteBin!,
          '--input',
          srcAse,
          '--out-dir',
          outDir,
          '--bible',
          BIBLE,
          '--snap-palette',
          '--emit-normal',
          '--emit-emissive',
          '--emissive-mode',
          'warm',
          '--emit-flash',
          '--provenance',
          prov,
          '--license',
          'Proprietary',
          '--author',
          'test-artist',
        ],
        { encoding: 'utf8' },
      );

      const report = JSON.parse(stdout) as {
        ok: boolean;
        synced: { id: string; frameCount: number; frameSize: [number, number]; emissivePixels: number }[];
      };
      expect(report.ok).toBe(true);
      expect(report.synced).toHaveLength(1);
      expect(report.synced[0]!.id).toBe('hero');
      expect(report.synced[0]!.frameSize).toEqual([16, 16]);
      expect(report.synced[0]!.emissivePixels).toBeGreaterThan(0);

      expect(existsSync(join(outDir, 'hero.png'))).toBe(true);
      expect(existsSync(join(outDir, 'hero_n.png'))).toBe(true);
      expect(existsSync(join(outDir, 'hero_emissive.png'))).toBe(true);
      expect(existsSync(join(outDir, 'hero_flash.png'))).toBe(true);

      const manifest = readFileSync(join(outDir, 'hero.manifest.ts'), 'utf8');
      expect(manifest).toContain('export const HERO_ASEPRITE_MANIFEST =');
      expect(manifest).toContain('"normal": true');
      expect(manifest).toContain('"emissive": true');
      expect(manifest).toContain('"flash": true');

      const provDoc = JSON.parse(readFileSync(prov, 'utf8')) as { assets: { license: string; author: string }[] };
      expect(provDoc.assets[0]!.license).toBe('Proprietary');
      expect(provDoc.assets[0]!.author).toBe('test-artist');
      validateProvenance(prov);
    },
  );

  it.skipIf(!asepriteBin)('preserves sparse grip keys, action timing and frame-local normals through Aseprite', () => {
    const dir = makeTempDir();
    const { good } = createAnimations(asepriteBin!, dir);
    const out = join(dir, 'out');
    const prov = join(dir, 'asset-provenance.json');
    const args = [SCRIPT, 'sync', '--input', good, '--out-dir', out, '--audit', '--emit-normal',
      '--provenance', prov, '--license', 'Proprietary'];
    const report = JSON.parse(execFileSync('python', args, { encoding: 'utf8' }));
    expect(report).toMatchObject({ ok: true, synced: [{ audit: { passed: true }, frameCount: 4 }] });
    const manifest = readFileSync(join(out, 'hero.manifest.ts'), 'utf8');
    const payload = JSON.parse(manifest.match(/HERO_ASEPRITE_MANIFEST = (\{[\s\S]*\}) as const;/)![1]!);
    expect(payload.sheetSize).toEqual([64, 16]);
    expect(payload.frames).toEqual([90, 120, 55, 150].map((durationMs, i) => ({
      x: i * 16, y: 0, w: 16, h: 16, durationMs,
    })));
    expect(payload.tags).toEqual({
      idle: { from: 0, to: 1, direction: 'forward' },
      swing: { from: 2, to: 3, direction: 'reverse' },
    });
    const first = { bounds: { x: 2, y: 3, w: 3, h: 4 }, pivot: { x: 1, y: 2 } };
    expect(payload.slices.grip).toEqual({
      ...first,
      keys: [
        { frame: 0, ...first },
        { frame: 2, bounds: { x: 7, y: 5, w: 4, h: 3 }, pivot: { x: 2, y: 1 } },
        { frame: 3, bounds: { x: 4, y: 6, w: 3, h: 3 }, pivot: { x: 0, y: 1 } },
      ],
    });

    // The dark right edge and bright left edge touch in the strip, but not in the sprite.
    execFileSync('python', ['-c', `
import sys
from PIL import Image
im = Image.open(sys.argv[1])
for seam in (16, 32, 48):
    for x in (seam - 1, seam):
        assert im.getpixel((x, 8)) == (128, 128, 255, 255)
assert im.getpixel((5, 8))[0] > 128
`, join(out, 'hero_n.png')]);
    const asset = JSON.parse(readFileSync(prov, 'utf8')).assets[0];
    expect(resolve(REPO_ROOT, asset.rawFile)).toBe(resolve(good));
    expect(asset).toMatchObject({
      kind: '2d-sprite', tool: 'Aseprite', outputPath: 'out/hero.png',
      meta2d: { frameCount: 4, frameSize: [16, 16], clips: ['idle', 'swing'] },
    });
    validateProvenance(prov);
  });

  it.skipIf(!asepriteBin)('keeps all published files intact when a single or later batch audit fails', () => {
    const dir = makeTempDir();
    const { good, bad } = createAnimations(asepriteBin!, dir);
    const out = join(dir, 'published');
    const prov = join(dir, 'asset-provenance.json');
    const args = [SCRIPT, 'sync', '--out-dir', out, '--audit', '--emit-normal', '--emit-emissive', '--emit-flash',
      '--provenance', prov, '--license', 'Proprietary', '--input'];
    execFileSync('python', [...args, good]);
    const snapshot = () => ({
      provenance: readFileSync(prov),
      files: readdirSync(out).sort().map(name => [name, readFileSync(join(out, name))]),
    });
    const published = snapshot();
    const batch = join(dir, 'batch');
    mkdirSync(batch);
    copyFileSync(good, join(batch, 'first.aseprite'));
    const invalid = join(batch, 'hero.aseprite');
    copyFileSync(bad, invalid);
    for (const input of [invalid, batch]) {
      const result = spawnSync('python', [...args, input], { encoding: 'utf8' });
      expect(result.status).toBe(1);
      const { ok, synced } = JSON.parse(result.stdout);
      expect(ok).toBe(false);
      if (input === batch) expect(synced[0]).toMatchObject({ id: 'first', audit: { passed: true } });
      expect(synced.at(-1)).toMatchObject({ id: 'hero', audit: { passed: false } });
      expect(synced.at(-1).audit.output).toContain('DUPLICATE_ADJACENT_FRAME');
      for (const item of synced) expect(item.written).toEqual({});
      expect(snapshot()).toEqual(published);
    }

    copyFileSync(good, invalid);
    const retry = JSON.parse(execFileSync('python', [...args, batch], { encoding: 'utf8' }));
    expect(retry.ok).toBe(true);
    expect(readFileSync(join(out, 'first.png'))).toEqual(readFileSync(join(out, 'hero.png')));
    validateProvenance(prov, 2);
  });
});
