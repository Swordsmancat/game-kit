/**
 * Deterministically generates a valid glTF 2.0 binary (`public/assets/hero-rigged.glb`)
 * containing a 2-bone skinned character mesh (`Root` -> `Torso`) and a looping skeletal
 * `Walk` animation clip. Zero external downloads required.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const spikeRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = join(spikeRoot, 'public', 'assets', 'hero-rigged.glb');

function align4(buf) {
  const pad = (4 - (buf.length % 4)) % 4;
  return pad === 0 ? buf : Buffer.concat([buf, Buffer.alloc(pad)]);
}

function buildSkinnedColumnMesh() {
  // 3 stacked rings (y = 0, 0.9, 1.8) of 4 vertices each = 12 vertices.
  // Bottom ring weighted to bone 0 (Root), middle blended 50/50, top weighted to bone 1 (Torso).
  const positions = [];
  const normals = [];
  const joints = [];
  const weights = [];
  const rings = [
    { y: 0.0, r: 0.32, w0: 1.0, w1: 0.0 },
    { y: 0.9, r: 0.28, w0: 0.5, w1: 0.5 },
    { y: 1.8, r: 0.22, w0: 0.0, w1: 1.0 },
  ];
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  for (const ring of rings) {
    for (const [cx, cz] of corners) {
      positions.push(cx * ring.r, ring.y, cz * ring.r);
      const invLen = 1 / Math.SQRT2;
      normals.push(cx * invLen, 0, cz * invLen);
      joints.push(0, 1, 0, 0);
      weights.push(ring.w0, ring.w1, 0, 0);
    }
  }
  const indices = [];
  for (let band = 0; band < 2; band += 1) {
    const b0 = band * 4;
    const b1 = (band + 1) * 4;
    for (let i = 0; i < 4; i += 1) {
      const n = (i + 1) % 4;
      indices.push(b0 + i, b0 + n, b1 + n, b0 + i, b1 + n, b1 + i);
    }
  }
  // Top cap
  indices.push(8, 9, 10, 8, 10, 11);

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    joints: new Uint16Array(joints),
    weights: new Float32Array(weights),
    indices: new Uint16Array(indices),
  };
}

const mesh = buildSkinnedColumnMesh();

// Two 4x4 column-major inverse bind matrices:
// Bone 0 (Root) at (0,0,0), Bone 1 (Torso) at (0,0.9,0) -> inverse translates by (0,-0.9,0).
const ibm = new Float32Array([
  1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
  1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -0.9, 0, 1,
]);

// Skeletal Walk animation keyframes (0.0s, 0.25s, 0.5s, 0.75s, 1.0s)
const animTimes = new Float32Array([0.0, 0.25, 0.5, 0.75, 1.0]);
const angle = 0.28;
const half = angle / 2;
const s = Math.sin(half);
const c = Math.cos(half);
// Torso swings around Z axis (quaternions x, y, z, w)
const torsoRotations = new Float32Array([
  0, 0, 0, 1,
  0, 0, s, c,
  0, 0, 0, 1,
  0, 0, -s, c,
  0, 0, 0, 1,
]);
// Root bobs gently along Y
const rootTranslations = new Float32Array([
  0, 0.0, 0,
  0, 0.08, 0,
  0, 0.0, 0,
  0, 0.08, 0,
  0, 0.0, 0,
]);

const chunks = [];
const bufferViews = [];
let byteOffset = 0;

function appendView(typedArray, target) {
  const raw = Buffer.from(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
  const padded = align4(raw);
  const viewIndex = bufferViews.length;
  const view = { buffer: 0, byteOffset, byteLength: raw.length };
  if (target !== undefined) view.target = target;
  bufferViews.push(view);
  chunks.push(padded);
  byteOffset += padded.length;
  return viewIndex;
}

const posView = appendView(mesh.positions, 34962);
const normView = appendView(mesh.normals, 34962);
const jointsView = appendView(mesh.joints, 34962);
const weightsView = appendView(mesh.weights, 34962);
const idxView = appendView(mesh.indices, 34963);
const ibmView = appendView(ibm);
const timeView = appendView(animTimes);
const rotView = appendView(torsoRotations);
const transView = appendView(rootTranslations);

const binBuffer = Buffer.concat(chunks);

const gltf = {
  asset: { version: '2.0', generator: 'game-kit-p0-3d-spike' },
  scene: 0,
  scenes: [{ name: 'HeroScene', nodes: [0, 1] }],
  nodes: [
    { name: 'HeroMesh', mesh: 0, skin: 0 },
    { name: 'RootBone', translation: [0, 0, 0], children: [2] },
    { name: 'TorsoBone', translation: [0, 0.9, 0] },
  ],
  skins: [
    {
      name: 'HeroSkin',
      inverseBindMatrices: 5,
      skeleton: 1,
      joints: [1, 2],
    },
  ],
  materials: [
    {
      name: 'HeroMat',
      pbrMetallicRoughness: {
        baseColorFactor: [0.28, 0.72, 0.96, 1.0],
        metallicFactor: 0.15,
        roughnessFactor: 0.65,
      },
    },
  ],
  meshes: [
    {
      name: 'HeroSkinnedMesh',
      primitives: [
        {
          attributes: {
            POSITION: 0,
            NORMAL: 1,
            JOINTS_0: 2,
            WEIGHTS_0: 3,
          },
          indices: 4,
          material: 0,
        },
      ],
    },
  ],
  animations: [
    {
      name: 'Walk',
      samplers: [
        { input: 6, interpolation: 'LINEAR', output: 7 },
        { input: 6, interpolation: 'LINEAR', output: 8 },
      ],
      channels: [
        { sampler: 0, target: { node: 2, path: 'rotation' } },
        { sampler: 1, target: { node: 1, path: 'translation' } },
      ],
    },
  ],
  accessors: [
    { bufferView: posView, componentType: 5126, count: 12, type: 'VEC3', min: [-0.32, 0, -0.32], max: [0.32, 1.8, 0.32] },
    { bufferView: normView, componentType: 5126, count: 12, type: 'VEC3' },
    { bufferView: jointsView, componentType: 5123, count: 12, type: 'VEC4' },
    { bufferView: weightsView, componentType: 5126, count: 12, type: 'VEC4' },
    { bufferView: idxView, componentType: 5123, count: mesh.indices.length, type: 'SCALAR' },
    { bufferView: ibmView, componentType: 5126, count: 2, type: 'MAT4' },
    { bufferView: timeView, componentType: 5126, count: animTimes.length, type: 'SCALAR', min: [0.0], max: [1.0] },
    { bufferView: rotView, componentType: 5126, count: animTimes.length, type: 'VEC4' },
    { bufferView: transView, componentType: 5126, count: animTimes.length, type: 'VEC3' },
  ],
  bufferViews,
  buffers: [{ byteLength: binBuffer.length }],
};

const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
const jsonPad = (4 - (jsonRaw.length % 4)) % 4;
const jsonChunk = jsonPad === 0 ? jsonRaw : Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]);

const totalLength = 12 + 8 + jsonChunk.length + 8 + binBuffer.length;
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); // 'glTF'
header.writeUInt32LE(2, 4);
header.writeUInt32LE(totalLength, 8);

const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(jsonChunk.length, 0);
jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(binBuffer.length, 0);
binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binBuffer]));
console.log(`[3d-spike] Generated ${outPath} (${totalLength} bytes, 2 bones, 1 animation clip).`);
