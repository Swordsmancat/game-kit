import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it, onTestFinished } from 'vitest';
import { writeSceneDocument } from '../tools/asset-pipelines/scene/aseprite.mjs';

function destination() {
  const root = join(import.meta.dirname, '..', '.local');
  mkdirSync(root, { recursive: true });
  const dir = mkdtempSync(join(root, 'scene-aseprite-'));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, 'scene.aseprite');
}

const red = 0xff0000ff;
const green = 0xff00ff00;
const blue = 0xffff0000;
const image = (w, ...pixels) => ({ w, h: pixels.length / w, px: Uint32Array.from(pixels) });
const layers = [
  { name: '潮汐', x: -1, y: -1, image: image(3, green, green, green, blue, red, blue) },
  { name: 'écluse', x: 0, y: 0, image: image(3, green, 0x00332211, red) },
];

describe('editable Aseprite scene', () => {
  it('keeps UTF-8 layer order, signed offsets, hidden RGB and occluded and off-canvas pixels', () => {
    const path = destination();
    writeSceneDocument(path, { width: 2, height: 1, layers, expected: image(2, green, blue) });
    const file = readFileSync(path);
    const names = [];
    const cels = [];
    for (let pos = 144; pos < file.length;) {
      const end = pos + file.readUInt32LE(pos);
      const type = file.readUInt16LE(pos + 4);
      if (type === 0x2004) names.push(file.toString('utf8', pos + 24, pos + 24 + file.readUInt16LE(pos + 22)));
      else {
        expect(type).toBe(0x2005);
        const pixels = inflateSync(file.subarray(pos + 26, end));
        cels.push([file.readUInt16LE(pos + 6), file.readInt16LE(pos + 8), file.readInt16LE(pos + 10), pixels.toString('hex')]);
      }
      pos = end;
    }
    expect(names).toEqual(['潮汐', 'écluse']);
    expect(cels).toEqual([
      [0, -1, -1, '00ff00ff00ff00ff00ff00ff0000ffffff0000ff0000ffff'],
      [1, 0, 0, '00ff00ff11223300ff0000ff'],
    ]);
  });

  it('rejects a composite that exposes the lower pixel through an opaque foreground', () => {
    const path = destination();
    expect(() => writeSceneDocument(path, { width: 2, height: 1, layers, expected: image(2, red, blue) }))
      .toThrow(/composite mismatch at \(0, 0\)/);
  });
});
