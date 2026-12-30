import { woodlandTag, type PixelPlanting } from '@game-kit/plugin-pixel-world';
import { Color } from 'three';

// From the end of a bough around its two shoulders. Each notch cuts back
// between two tongues of foliage. The third coordinate lowers the heavy tips.
const margin = [
  [1, -.08, -.23], [.73, .09, .04], [.92, .31, -.13], [.6, .38, .04],
  [.66, .78, -.22], [.39, .7, -.07], [.25, 1, -.28], [-.06, .83, -.12],
  [-.14, .57, .04], [-.37, .51, -.12], [-.48, -.11, .02], [-.26, -.71, -.08],
  [.02, -.6, .05], [.19, -.96, -.17], [.42, -.83, -.21], [.39, -.56, .03],
  [.76, -.68, -.26], [.65, -.36, -.04], [.9, -.33, -.18],
] as const;

// Width on each side of a hanging stem, with staggered leaf tips and clefts.
const pendant = [
  [.09, .56, .21], [.18, .84, .71], [.29, 1, .76], [.32, .33, .82],
  [.39, .45, .9], [.43, .57, .21], [.56, .74, .38], [.59, .16, .45],
  [.71, .32, .56], [.74, .36, .13], [.86, .42, .21], [.89, .08, .17],
] as const;

const blades = [[.42, .37], [.84, .28], [.61, .04], [1, -.18], [.42, -.29]] as const;
const shoulders = [margin[4], margin[16]] as const;
const fringeTips = [[margin[0], 1], [margin[6], .43], [margin[16], .71]] as const;
const pine = [0x183548, 0x245453, 0x387a68, 0x66a57d, 0xa1ce92].map(hex => new Color(hex));
const russet = [0x322439, 0x583544, 0x824843, 0xab6246, 0xcf8955].map(hex => new Color(hex));

// Earlier galleries chose the model at planting time. An asset catalogue can
// instead request either mesh in local space, independently of its placement.
type Crown=NonNullable<PixelPlanting['crown']>;
type Model='waterside'|'bank';
function originalSite(site:Parameters<Crown>[2]) {
  if (site.x < 5 || site.x > 11 || site.z < 4 || site.z > 11.2) return;
  return site.z < 6 ? 'waterside' : 'bank';
}
export function willowCrown(original:Crown, select:(site:Parameters<Crown>[2])=>Model|undefined=originalSite): Crown {
  return (batch, rng, site, palette, forkX, forkY, forkZ) => {
    const model=select(site);
    if (!model) {
      return original(batch, rng, site, palette, forkX, forkY, forkZ);
    }
    const amber = site.color !== undefined;
    const paint = amber ? russet : pine;

    function trail(x: number, y: number, z: number, weight: number, length: number, angle: number) {
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const width = .085 + length * .058;
      const root = batch.vertex(x, y, z, dz, .5, -dx, paint[1]!, weight);
      let left = root, right = root;
      for (const [t, l, r] of pendant) {
        // Sweep out from the branch, then fall almost vertically. Roll the
        // leaf plane so neighbouring sprays separate when viewed from above.
        const run = length * t * (.59 - .31 * t), roll = length * .16 * t;
        const px = x + dx * run + dz * roll, pz = z + dz * run - dx * roll;
        const py = y - t * length, sway = weight + .38 * t;
        const a = batch.vertex(px + dx * l * width, py, pz + dz * l * width,
          dz + dx * .48, .72 - t, -dx + dz * .48, paint[2]!, sway);
        const b = batch.vertex(px - dx * r * width, py, pz - dz * r * width,
          dz - dx * .37, .14 - t, -dx - dz * .37, paint[0]!, sway);
        batch.indices.push(left, a, b);
        if (left !== root) batch.indices.push(left, b, right);
        left = a; right = b;
      }
      const tip = batch.vertex(x + length * (.28 * dx + .16 * dz), y - length,
        z + length * (.28 * dz - .16 * dx), dz, -.6, -dx, paint[1]!, weight + .42);
      batch.indices.push(left, tip, right);
      if (!amber) batch.tag(root);
    }

    function bough(x: number, y: number, z: number, angle: number, reach: number,
      width: number, drop: number, lit: boolean, fringe = 0) {
      const dx = Math.cos(angle), dz = Math.sin(angle), sway = y * .14;
      const bottom = batch.vertex(x, y - width * .53, z, 0, -1, 0, paint[0]!, sway - .08);
      const crest = batch.vertex(x, y + width * .48, z, -.25 * dx, 1, -.25 * dz,
        paint[lit ? 3 : 2]!, sway);
      // A closed fan with an off-centre ridge. The rolled underside stays
      // dark even where an upper bough opens a gap in the canopy.
      for (let i = 0; i < margin.length; i++) {
        const [u, v, lip] = margin[i]!;
        const ox = dx * reach * u - dz * width * v, oz = dz * reach * u + dx * width * v;
        const nx = dx * u - dz * v, nz = dz * u + dx * v;
        const fall = drop * u * u - width * lip;
        const a = batch.vertex(x + ox, y - fall, z + oz, nx, -.34, nz, paint[0]!, sway + .11);
        batch.vertex(x + .62 * ox, y + width * .3 - fall * .28, z + .62 * oz,
          nx, .96, nz, paint[lit ? 2 : 1]!, sway + .06);
        const b = i + 1 === margin.length ? bottom + 2 : a + 2;
        batch.indices.push(bottom, a, b, a, a + 1, b, b, a + 1, b + 1, crest, b + 1, a + 1);
      }
      if (!amber) batch.tag(bottom);

      // Short folded leaf groups catch the light at just two breaks in the ridge.
      const first = batch.vertexCount;
      const size = .17 + width * .22;
      for (const [u, v, lip] of shoulders) {
        const ox = dx * reach * u - dz * width * v, oz = dz * reach * u + dx * width * v;
        const px = x + .62 * ox, py = y + width * .3 - (drop * u * u - width * lip) * .28;
        const pz = z + .62 * oz;
        const base = batch.vertex(px, py, pz, dx, 1.1, dz, paint[2]!, sway + .06);
        for (const [run, across] of blades) {
          const edge = batch.vertex(px + size * (dx * run - dz * across), py + size * (.21 - .49 * run),
            pz + size * (dz * run + dx * across), dx, 1.3 - run * .6, dz,
            paint[lit ? 4 : 3]!, sway + .06 + .11 * run);
          if (edge > base + 1) batch.indices.push(base, edge - 1, edge);
        }
      }
      if (!amber) batch.tag(first, lit ? woodlandTag.tip : woodlandTag.leaf);
      if (fringe) {
        const drift = 2.73 + rng.nextU32() / 0x100000000 * .54;
        for (const [[u, v, lip], length] of fringeTips) {
          trail(x + dx * reach * u - dz * width * v, y - drop * u * u + width * lip,
            z + dz * reach * u + dx * width * v, sway + .11,
            fringe * length, drift + v * .48);
        }
      }
    }

    if (model==='waterside') {
      // The existing trunk runs up to 2.86. Split below it, leaving the inside
      // of the long, crooked water-side elbow open down to the waterline.
      batch.limb(forkX, forkY, forkZ, .13, -.38, 2.04, -.03, .097);
      batch.limb(-.38, 2.04, -.03, .097, -.55, 2.32, -.29, .082);
      batch.limb(-.55, 2.32, -.29, .082, -1.02, 2.61, -.5, .042);
      batch.limb(-.55, 2.32, -.29, .053, -.48, 2.94, -.81, .023);
      batch.limb(forkX, forkY, forkZ, .116, .53, 1.92, .19, .083);
      batch.limb(.53, 1.92, .19, .083, .98, 2.61, .42, .041);
      batch.limb(0, 2.78, 0, .081, .26, 3.48, -.29, .04);
      batch.limb(.26, 3.48, -.29, .046, .77, 3.62, -.59, .021);

      bough(-.48, 2.94, -.81, -2.46, .73, .42, .21, false);
      bough(-1.02, 2.61, -.5, 2.96, .54, .34, .28, false, .88);
      bough(-.64, 2.91, -.48, -3.04, .76, .47, .22, true, .47);
      bough(.98, 2.61, .42, 1.25, .87, .46, .44, false, 1.12);
      bough(.71, 2.89, .19, .35, .77, .48, .21, true);
      bough(.05, 2.96, -.02, -.96, 1.07, .56, .33, false);
      bough(.77, 3.62, -.59, -.44, .79, .49, .36, true, .73);
      bough(.26, 3.48, -.29, -2.73, .98, .58, .39, true);
      bough(.19, 3.31, -.16, 1.03, .85, .45, .45, true, .63);
      return;
    }

    // The taller south-bank trees lean inland. Stagger their ridges and keep
    // the warm, copper-coloured tree behind the cool overhanging branches.
    const lean = amber ? .75 : rng.nextU32() / 0x100000000 * .45 - .14;
    batch.limb(forkX, forkY, forkZ, .115, -.43, 2.04, .45, .078);
    batch.limb(-.43, 2.04, .45, .078, -.69, 2.48, .85, .04);
    batch.limb(forkX, forkY, forkZ, .109, .82, 2.55, .09, .043);
    batch.limb(0, 2.78, 0, .081, lean, 3.21, .52, .035);
    bough(-.69, 2.48, .85, 2.48 + lean, .84, .56, .27, false, .83);
    bough(.82, 2.55, .09, -.63 + lean, .78, .48, .33, false);
    bough(0, 2.88, 0, .32 + lean, 1.13, .58, .29, true);
    bough(lean, 3.21, .52, 2.34 - lean, .98, .52, .35, true, .71);
    bough(lean, 3.21, .52, .24 - lean, .85, .53, .24, false);
  };
}
