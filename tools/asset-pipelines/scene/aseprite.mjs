import { readFileSync, writeFileSync } from 'node:fs';
import { endianness } from 'node:os';
import { deflateSync, inflateSync } from 'node:zlib';

// https://github.com/aseprite/aseprite/blob/main/docs/ase-file-specs.md
// A single RGBA frame, with one full-size compressed cel per source layer.
const LAYER = 0x2004;
const CEL = 0x2005;
const HEADER = 128 + 16;

function check(ok, message) {
  if (!ok) throw new Error(`Aseprite: ${message}`);
}

function dimension(n) {
  return Number.isInteger(n) && n > 0 && n <= 0xffff;
}

function checkImage(image, label) {
  check(dimension(image?.w) && dimension(image.h) && image.px instanceof Uint32Array &&
    image.px.length === image.w * image.h, `invalid RGBA image for ${label}`);
}

function rgba(px) {
  // Codixel words are 0xAABBGGRR. Respect views into larger backing arrays.
  return endianness() === 'LE' ? Buffer.from(px.buffer, px.byteOffset, px.byteLength) : Buffer.copyBytesFrom(px).swap32();
}

function encode({ width, height, layers, expected }) {
  checkImage(expected, 'expected composite');
  check(expected.w === width && expected.h === height, 'expected composite dimensions differ from canvas');
  check(Array.isArray(layers) && layers.length > 0 && layers.length <= 65536, 'expected 1 to 65536 layers');
  const names = new Set();
  const chunks = [];
  for (const { name } of layers) {
    check(typeof name === 'string' && name.length && name.isWellFormed() && !name.includes('\0') &&
      Buffer.byteLength(name) <= 0xffff, 'expected a nonempty UTF-8 layer name of at most 65535 bytes');
    check(!names.has(name), `duplicate layer name ${name}`);
    names.add(name);
    const layer = Buffer.alloc(24 + Buffer.byteLength(name));
    layer.writeUInt32LE(layer.length, 0);
    layer.writeUInt16LE(LAYER, 4);
    layer.writeUInt16LE(3, 6); // Visible, editable. Normal blend and root level are zero.
    layer[18] = 255;
    layer.writeUInt16LE(layer.length - 24, 22);
    layer.write(name, 24);
    chunks.push(layer);
  }
  for (const [i, { name, x, y, image }] of layers.entries()) {
    check([x, y].every(n => Number.isInteger(n) && n >= -32768 && n <= 32767), `invalid signed 16-bit offset for ${name}`);
    checkImage(image, name);
    const data = deflateSync(rgba(image.px));
    const cel = Buffer.alloc(26);
    cel.writeUInt32LE(cel.length + data.length, 0);
    cel.writeUInt16LE(CEL, 4);
    cel.writeUInt16LE(i, 6);
    cel.writeInt16LE(x, 8);
    cel.writeInt16LE(y, 10);
    cel[12] = 255;
    cel.writeUInt16LE(2, 13); // Zlib-compressed RGBA, default z-index.
    cel.writeUInt16LE(image.w, 22);
    cel.writeUInt16LE(image.h, 24);
    chunks.push(cel, data);
  }
  const size = chunks.reduce((sum, chunk) => sum + chunk.length, HEADER);
  const count = 2 * layers.length;
  const header = Buffer.alloc(HEADER);
  header.writeUInt32LE(size, 0);
  header.writeUInt16LE(0xa5e0, 4);
  header.writeUInt16LE(1, 6);
  header.writeUInt16LE(width, 8);
  header.writeUInt16LE(height, 10);
  header.writeUInt16LE(32, 12);
  header.writeUInt32LE(1, 14); // Layer opacity is valid.
  header.writeUInt16LE(100, 18);
  header.writeUInt32LE(size - 128, 128);
  header.writeUInt16LE(0xf1fa, 132);
  header.writeUInt16LE(Math.min(count, 0xffff), 134);
  header.writeUInt16LE(100, 136);
  header.writeUInt32LE(count, 140);
  return Buffer.concat([header, ...chunks], size);
}

// Decode only the subset above, checking all cel bytes before clipping to the canvas.
function verify(file, { width, height, layers, expected }) {
  check(file.length >= HEADER && file.readUInt32LE(0) === file.length && file.readUInt16LE(4) === 0xa5e0 &&
    file.readUInt16LE(6) === 1 && file.readUInt16LE(8) === width && file.readUInt16LE(10) === height &&
    file.readUInt16LE(12) === 32 && file.readUInt32LE(14) === 1, 'invalid single-frame RGBA header');
  check(file.readUInt32LE(128) === file.length - 128 && file.readUInt16LE(132) === 0xf1fa &&
    file.readUInt32LE(140) === layers.length * 2, 'invalid frame header');
  let pos = HEADER;
  function next(type, minSize) {
    check(pos + minSize <= file.length, `truncated chunk at byte ${pos}`);
    const size = file.readUInt32LE(pos);
    check(size >= minSize && pos + size <= file.length && file.readUInt16LE(pos + 4) === type,
      `invalid chunk at byte ${pos}`);
    const chunk = file.subarray(pos, pos + size);
    pos += size;
    return chunk;
  }
  for (const { name } of layers) {
    const layer = next(LAYER, 24);
    check(layer.readUInt16LE(6) === 3 && layer.readUInt16LE(8) === 0 && layer.readUInt16LE(10) === 0 &&
      layer.readUInt16LE(16) === 0 && layer[18] === 255 && layer.readUInt16LE(22) === layer.length - 24 &&
      layer.toString('utf8', 24) === name, `layer mismatch for ${name}`);
  }
  const composite = new Uint32Array(width * height);
  for (const [i, { name, image, x, y }] of layers.entries()) {
    const cel = next(CEL, 26);
    const w = cel.readUInt16LE(22);
    const h = cel.readUInt16LE(24);
    check(cel.readUInt16LE(6) === i && cel.readInt16LE(8) === x && cel.readInt16LE(10) === y &&
      cel[12] === 255 && cel.readUInt16LE(13) === 2 && cel.readInt16LE(15) === 0 &&
      w === image.w && h === image.h, `cel mismatch for ${name}`);
    const pixels = inflateSync(cel.subarray(26), { maxOutputLength: image.px.byteLength });
    check(pixels.equals(rgba(image.px)), `cel pixels differ for ${name}`);
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        const pixel = pixels.readUInt32LE((row * w + col) * 4);
        if ((pixel >>> 24) === 0) continue;
        if ((pixel >>> 24) !== 255) throw new Error(`Aseprite: non-binary alpha in ${name} at (${col}, ${row})`);
        const dx = x + col;
        const dy = y + row;
        if (dx >= 0 && dx < width && dy >= 0 && dy < height) composite[dy * width + dx] = pixel;
      }
    }
  }
  check(pos === file.length, 'unexpected trailing data');
  const mismatch = composite.findIndex((pixel, i) => pixel !== expected.px[i]);
  check(mismatch === -1, `composite mismatch at (${mismatch % width}, ${Math.floor(mismatch / width)})`);
}

export function writeSceneDocument(path, scene) {
  writeFileSync(path, encode(scene));
  verify(readFileSync(path), scene);
}
