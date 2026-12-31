import { woodPath } from './timber';
import type { PixelPlanting } from './vegetation';
import { woodlandTag } from './woodlandRamp';

// Along the branch, across it, height. Three low lobes and a longer shoulder
// turn around a narrow notch. The ridge sits towards the parent branch.
const margin = [
  [1, .02, -.28], [.84, .28, -.21], [.58, .34, .08], [.71, .59, -.08],
  [.53, .84, -.22], [.16, .95, -.27], [-.05, .7, .05], [-.41, .82, -.16],
  [-.76, .55, .04], [-.9, .03, .16], [-.72, -.51, -.03], [-.34, -.65, .12],
  [-.16, -.95, -.14], [.21, -1, -.29], [.38, -.65, .06], [.72, -.71, -.23],
  [.91, -.41, -.36], [.72, -.22, -.04],
] as const;
const fingers = [0, 2, 4, 5, 7, 10, 12, 13, 15, 16] as const;

export const woodlandCrown: NonNullable<PixelPlanting['crown']> = (batch, rng, site, palette, forkX, forkY, forkZ) => {
  const random = () => rng.nextU32() / 0x100000000;
  const tagged = site.color === undefined;
  const tall = rng.chance(37), split = !tall && rng.chance(46);
  const axis = random() * 2 * Math.PI;
  const hand = rng.chance(50) ? 1 : -1;

  function cluster(x: number, y: number, z: number, angle: number, length: number,
    width: number, height: number, tilt: number, tone: number) {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const skew = (random() - .5) * .54, bank = (random() - .5) * .55;
    const sway = y * .16;
    const base = batch.vertex(x, y - height * .81, z, 0, -1, 0, palette[0]!, sway - .09);
    const top = batch.vertex(x - dx * length * .23, y + height, z - dz * length * .23,
      -dx * .17, 1, -dz * .17, palette[tone + 2]!, sway + .07);
    // Use a low sloping bank. Its outer edge curls down and away from the
    // light before meeting the underside, including between the hanging lobes.
    for (let i = 0; i < margin.length; i++) {
      const [u, v, lip] = margin[i]!;
      const along = length * (u + skew * v), across = width * v;
      const ox = dx * along - dz * across, oz = dz * along + dx * across;
      const nx = dx * u - dz * v, nz = dz * u + dx * v;
      const rise = lip + bank * v + tilt * u;
      const a = batch.vertex(x + ox, y + height * rise, z + oz, nx, rise - .1, nz,
        palette[Math.max(0, tone - 1)]!, sway + .1);
      batch.vertex(x + ox * .73, y + height * (.62 + rise * .5), z + oz * .73,
        nx - dx * tilt, 1.06 + lip, nz - dz * tilt, palette[tone + 1]!, sway + .06);
      const b = i + 1 === margin.length ? base + 2 : a + 2;
      batch.indices.push(base, a, b, a, a + 1, b, b, a + 1, b + 1, top, b + 1, a + 1);
    }
    if (tagged) batch.tag(base);

    // Each outer spray straddles the shoulder and lip. Give neighbouring
    // fingers different lengths but one common fold and wind direction.
    const first = batch.vertexCount;
    const start = rng.int(fingers.length);
    const count = width > .5 ? 7 : 4;
    for (let k = 0; k < count; k++) {
      const [u, v, lip] = margin[fingers[(start + 3 * k) % fingers.length]!]!;
      const along = length * (u + skew * v), across = width * v;
      const ox = dx * along - dz * across, oz = dz * along + dx * across;
      const nx = dx * u - dz * v, nz = dz * u + dx * v;
      const rise = lip + bank * v + tilt * u;
      const ridge = k % 3 === 1;
      const reach = ridge ? .39 : .79;
      const px = x + ox * reach, pz = z + oz * reach;
      const py = y + height * (ridge ? .86 + rise * .31 : .37 + rise * .72);
      const size = (.15 + width * .26) * (.84 + random() * .36);
      const fall = ridge ? .18 : .41 + random() * .51;
      const weight = sway + (ridge ? .05 : .08);
      const root = batch.vertex(px, py, pz, nx, 1.3, nz, palette[tone + 1]!, weight);
      for (let j = -4; j <= 4; j++) {
        const side = j * .19;
        const run = (j % 2 ? .91 + random() * .27 : .78) - side * side * .94;
        const ny = (ridge ? 1.2 : .84) - fall * run;
        const tip = batch.vertex(px + size * (nx * run - nz * side), py + size * (.25 - fall * run + bank * side),
          pz + size * (nz * run + nx * side), nx - nz * side, ny, nz + nx * side,
          palette[tone + (ridge ? 2 : 1)]!, weight + .14 * run);
        if (j > -4) batch.indices.push(root, tip, tip - 1);
      }
    }
    if (tagged) batch.tag(first, tone === 2 ? woodlandTag.tip : woodlandTag.leaf);
  }

  // Fan the lower limbs to one side and leave a window on the other. Keep
  // the crotches at different heights so the trunk reads through the gaps.
  const arms = tall ? 4 : 5;
  for (let i = 0; i < arms; i++) {
    const angle = axis + hand * ((i / (arms - 1) - .5) * 4.74 + (random() - .5) * .47);
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const heavy = i % 2 === 0;
    const reach = (heavy ? .91 : .66) + random() * .23 - (tall ? .18 : 0);
    const y = (heavy ? 2.39 : 2.75) + random() * .42;
    const ex = dx * reach * .64 + dz * hand * .17, ez = dz * reach * .64 - dx * hand * .17;
    const elbow = y - .49 - random() * .22;
    const h = (heavy ? 0 : .23) + random() * .14;
    woodPath(batch, [[forkX - forkZ * h, forkY + h, forkZ + forkX * h, heavy ? .115 : .086],
      [ex, elbow, ez, .074], [dx * reach, y, dz * reach, .031]], 6, .23);
    cluster(dx * reach, y, dz * reach, angle, .53 + random() * .14,
      .56 + random() * .19, tall ? .51 : .41, -.22, 1);
    if (heavy) {
      const tx = dx * (reach + .14) + dz * hand * .39, tz = dz * (reach + .14) - dx * hand * .39;
      const ty = y - .23 - random() * .21;
      batch.limb(ex, elbow, ez, .048, tx, ty, tz, .021);
      cluster(tx, ty, tz, angle - hand * .67, .4, .43, .29, -.36, 0);
    }
  }

  const lean = tall ? .17 : .39;
  const x = Math.cos(axis) * lean, z = Math.sin(axis) * lean;
  const y = (tall ? 3.77 : 3.49) + random() * .16;
  batch.limb(0, 2.78, 0, .081, x, y, z, .04);
  cluster(0, 2.98, 0, axis + Math.PI, .78, .73, .57, -.15, 1);
  for (let i = 0; i < 3; i++) {
    const angle = axis + hand * (i * 2.1 + .32);
    const twin = split && i === 1;
    const reach = (twin ? .96 : tall ? .52 : .74) + random() * .12;
    const tx = Math.cos(angle) * reach, tz = Math.sin(angle) * reach, ty = twin ? y + .12 : y - .58 + i * .17;
    batch.limb(0, 2.7, 0, .061, tx, ty, tz, .025);
    cluster(tx, ty, tz, angle, tall ? .48 : .63, .56 + random() * .17, .43, -.18, i ? 2 : 1);
  }
  cluster(x, y, z, axis, tall ? .58 : .78, tall ? .58 : .82, tall ? .65 : .53, .08, 2);
};
