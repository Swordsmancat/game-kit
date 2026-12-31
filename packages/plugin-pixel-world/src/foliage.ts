import { Rng } from '@game-kit/core';
import { DataTexture, NearestFilter, RepeatWrapping, RGFormat, type ShaderMaterial } from 'three';

// Sprigs seen across the crown. The dark lower lip separates overlapping leaves,
// the short bright strokes turn up towards the sky. Dots expose the layer below.
const sprigs = [
  [
    '.........33...22.',
    '.....33.3443.332.',
    '..2.34433323332..',
    '.232333222223..33',
    '332222.1223344332',
    '.211.12333233321.',
    '...123332222211..',
    '..123321..121.22.',
    '..1221....11..12.',
    '...1.............',
  ], [
    '....22........',
    '.....332..33..',
    '..33.2332332..',
    '.3443222321.22',
    '..23322211332.',
    '...122233332..',
    '..332123221...',
    '.34322211.22..',
    '332121.123332.',
    '2..12...112233',
    '....1......12.',
  ], [
    '.....33....',
    '...34432.22',
    '.233332332.',
    '332221121..',
    '2..1233322.',
    '..122111.22',
    '..12.......',
  ],
];

const size = 128;
let pixels: Uint8Array | undefined;

// Wrap the strokes themselves across the seam. R stores a relief step (zero is
// air), G the tilt of a whole spray. The same pattern serves all tree colours.
function paintSprigs() {
  const data = new Uint8Array(size * size * 2);
  const rng = new Rng(7135);
  for (let i = 0; i < 535; i++) {
    const rows = rng.pick(sprigs), x = rng.int(size), y = rng.int(size);
    const hand = rng.chance(50) ? 1 : -1;
    const tilt = rng.int(256), value = rng.int(52);
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j]!;
      for (let k = 0; k < row.length; k++) {
        if (row[k] === '.') continue;
        const u = (x + k * hand + size) % size, v = (y + j) % size;
        const at = (v * size + u) * 2;
        data[at] = (row.charCodeAt(k) - 48) * 50 + value;
        data[at + 1] = tilt;
      }
    }
  }
  return data;
}

export function bindFoliage(material: ShaderMaterial) {
  const texture = new DataTexture(pixels ??= paintSprigs(), size, size, RGFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.minFilter = texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  material.defines.FOLIAGE = 1;
  material.uniforms.sprigs = { value: texture };
  material.addEventListener('dispose', () => texture.dispose());
}

export const foliageSurface = /* glsl */ `
#ifdef FOLIAGE
  in float treePart;
  uniform sampler2D sprigs;
  vec2 leafAt(vec3 p, vec3 normal) {
    // Project onto the upper bank or the side that faces out. Both coordinates
    // and the choice of plane come from the undeformed tree, even in the sun pass.
    vec3 a = abs(normal);
    vec2 uv = a.y > max(a.x,a.z) ? p.xz + p.y*vec2(.31,-.37) :
      (a.x > a.z ? p.zy + p.x*vec2(-.27,.33) : p.xy + p.z*vec2(.23,.29))*vec2(1.,-1.);
    vec2 stroke = textureLod(sprigs,uv*vec2(.203,.243),0.).rg;
    #ifdef LAYERED_FOLIAGE
      // The bough folds under itself. Break up the return face where it
      // would otherwise show as an unbroken dark band below the sprays.
      if (normal.y < .18 && stroke.r < .37) discard;
    #endif
    // Solid shoulders shade the leaves underneath. Only the hanging fringe
    // and thin tips have through-gaps. Keep this identical for both cameras.
    if (stroke.r == 0.) {
      if (normal.y < .67) discard;
      return vec2(.27,.52);
    }
    return stroke;
  }
#endif`;
