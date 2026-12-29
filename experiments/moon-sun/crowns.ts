import type { PixelPlanting } from '@game-kit/plugin-pixel-world';

// A broken edge, not a ring of equally spaced leaves. Along a branch, across it,
// then the height of the lip: three hanging lobes in front and a fuller back.
const skirt = [
  [1, 0, -.34], [.68, .3, .04], [.76, .73, -.19], [.18, 1, -.36],
  [-.23, .77, -.04], [-.74, .68, -.15], [-1, .03, .08], [-.67, -.7, -.12],
  [-.12, -.94, -.31], [.22, -.69, .08], [.66, -.81, -.27], [.6, -.32, -.07],
] as const;
// The three points share a blade of colour, wide enough to read at 16 px/m.
const brush = [[.39, .51], [.83, .37], [.56, .13], [1, .03], [.62, -.13], [.79, -.38], [.32, -.49]] as const;
export const tipTag = 4;

export const crownStudy = {
  crown(batch, rng, site, palette, forkX, forkY, forkZ) {
    const random = () => rng.nextU32() / 0x100000000;
    const amber = site.color !== undefined;
    // Keep the foreground below the walk. The two maples spread away from the
    // clearing; the green canopy alternates between tall leaders and swept fans.
    const tall = !amber && site.z < 6 && rng.chance(44);
    const axis = amber ? (site.x < 0 ? Math.PI : 0) + .32 : random() * 2 * Math.PI;
    const hand = rng.chance(50) ? 1 : -1;

    function cluster(x: number, y: number, z: number, angle: number, length: number,
      width: number, height: number, tilt: number, tone: number) {
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const skew = (random() - .5) * .42, bank = (random() - .5) * .32;
      const sway = y * .18;
      const base = batch.vertex(x, y - height * .76, z, 0, -1, 0, palette[0]!, sway - .12);
      const top = batch.vertex(x - dx * length * .2, y + height, z - dz * length * .2,
        -dx * .24, 1, -dz * .24, palette[tone + 2]!, sway + .12);

      // One continuous undercut and a broad sloping plane. Keep the normal field
      // coherent across notches so the silhouette breaks before the colour does.
      for (let i = 0; i < skirt.length; i++) {
        const [u, v, lip] = skirt[i]!;
        const along = length * (u + skew * v), across = width * v;
        const ox = dx * along - dz * across, oz = dz * along + dx * across;
        const nx = dx * u - dz * v, nz = dz * u + dx * v;
        const rise = lip + bank * v + tilt * u;
        const a = batch.vertex(x + ox, y + height * rise, z + oz, nx, .08 + rise * .5, nz,
          palette[tone]!, sway + rise * .1);
        batch.vertex(x + ox * .7, y + height * (.63 + rise * .42), z + oz * .7,
          nx - dx * tilt, 1.26, nz - dz * tilt, palette[tone + 1]!, sway + .07);
        const b = i + 1 === skirt.length ? base + 2 : a + 2;
        batch.indices.push(base, a, b, a, a + 1, b, b, a + 1, b + 1, top, b + 1, a + 1);
      }
      if (!amber) batch.tag(base);

      // Root each spray inside the lip or shoulder. The points bend a little
      // further than their shared base; the existing GPU gust drives both.
      const large = width > .48;
      const side = rng.chance(50) ? 2 : 10;
      const first = batch.vertexCount;
      const count = large ? (tone === 2 ? 3 : 2) : 1;
      for (let i = 0; i < count; i++) {
        const [u, v, lip] = skirt[i === 0 ? 0 : i === 1 ? side : skirt.length - side]!;
        const ridge = i === 1;
        const reach = ridge ? .59 : .82;
        const along = length * (u + skew * v) * reach, across = width * v * reach;
        const px = x + dx * along - dz * across, pz = z + dz * along + dx * across;
        const rise = lip + bank * v + tilt * u;
        const py = y + height * (ridge ? .63 + rise * .42 : rise);
        const nx = dx * u - dz * v, nz = dz * u + dx * v;
        const size = (large ? .42 : .29) + random() * .09;
        const fall = ridge ? .24 : .28 + random() * .46;
        const weight = sway + (ridge ? .07 : rise * .1);
        const root = batch.vertex(px, py, pz, nx, 1.45, nz, palette[tone + 1]!, weight);
        for (const [r, t] of brush) {
          const edge = batch.vertex(px + (nx * r - nz * t) * size,
            py + size * (.12 - fall * r + bank * t), pz + (nz * r + nx * t) * size,
            nx, 1.15 - fall * r, nz, palette[tone + 2]!, weight + r * .15);
          if (edge > root + 1) batch.indices.push(root, edge - 1, edge);
        }
      }
      if (!amber) batch.tag(first, tipTag);
    }

    // Leave a wedge open on the short side. Stagger long and short elbows,
    // splitting only the heavier boughs into a higher bank and a hanging skirt.
    const arms = tall || amber ? 4 : 5;
    const arc = amber ? 3.06 : 4.8;
    for (let i = 0; i < arms; i++) {
      const angle = axis + hand * ((i / (arms - 1) - .5) * arc + (random() - .5) * .34);
      const dx = Math.cos(angle), dz = Math.sin(angle);
      const heavy = i % 2 === 0 || amber;
      const reach = (heavy ? .92 : .72) + random() * .15 - (tall ? .14 : 0);
      const y = (heavy ? 2.45 : 2.79) + random() * .36;
      const ex = dx * reach * .66 + dz * hand * .14, ez = dz * reach * .66 - dx * hand * .14;
      const elbow = y - .52 - random() * .18;
      batch.limb(forkX, forkY, forkZ, .105, ex, elbow, ez, .074);
      batch.limb(ex, elbow, ez, .074, dx * reach, y, dz * reach, .036);
      cluster(dx * reach, y, dz * reach, angle, .49 + random() * .14,
        (amber ? .77 : .56) + random() * .14, tall ? .51 : .4, -.18, 1);
      if (heavy) {
        const sweep = amber && i < arms / 2 ? -hand : hand;
        const tx = dx * (reach + .16) + dz * sweep * .38, tz = dz * (reach + .16) - dx * sweep * .38;
        const ty = y - .27 - random() * .18;
        batch.limb(ex, elbow, ez, .046, tx, ty, tz, .021);
        cluster(tx, ty, tz, angle - sweep * .63, .36, .42, .28, -.34, amber ? 1 : 0);
      }
    }

    // A bent leader carries the top across the trunk, rather than ending each
    // tree in the same ball. Alternate shoulders expose the fork from below.
    const lean = tall ? .17 : .36;
    const x = Math.cos(axis) * lean, z = Math.sin(axis) * lean;
    const y = (tall ? 3.78 : 3.5) + random() * .17;
    batch.limb(0, 2.78, 0, .081, x, y, z, .04);
    cluster(0, 2.98, 0, axis + (amber ? 1.8 : Math.PI), .74, .68, .54, -.15, 1);
    const split = !amber && !tall && rng.chance(48);
    for (let i = 0; i < 3; i++) {
      const angle = axis + hand * (amber ? (i - 1) * 1.46 : i * 2.1 + .32);
      const twin = split && i === 1;
      const reach = (twin ? .94 : tall ? .55 : .74) + random() * .12;
      const tx = Math.cos(angle) * reach, tz = Math.sin(angle) * reach, ty = twin ? y + .11 : y - .58 + i * .17;
      batch.limb(0, 2.7, 0, .061, tx, ty, tz, .025);
      cluster(tx, ty, tz, angle, tall ? .48 : .62, .56 + random() * .17, .42, -.12, i ? 2 : 1);
    }
    cluster(x, y, z, axis, tall ? .58 : .75, tall ? .58 : .82, tall ? .63 : .53, .12, 2);
  },
} satisfies Pick<PixelPlanting, 'crown'>;
