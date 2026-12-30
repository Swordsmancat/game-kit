import { mixSeed, Rng } from '@game-kit/core';
import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, Mesh, type ShaderMaterial } from 'three';
import { woodlandTag } from './woodlandRamp';

export type PixelMasonryPoint = readonly [x: number, z: number];
export type PixelMasonryRelief = (x: number, z: number) => number;

export interface PixelMasonryBlock {
  readonly x: number;
  readonly z: number;
  /** Top elevation, in world metres. */
  readonly y: number;
  readonly width: number;
  readonly depth: number;
  /** Radians from +X towards +Z along the width axis. */
  readonly angle?: number;
  readonly thickness: number;
  /** sRGB hex. Defaults to a slate tint selected by variant. */
  readonly color?: number;
  /** Integer selecting the clipped corners. */
  readonly variant?: number;
  /** Mark the bevel and tread as woodlandTag.stone. Defaults to true. */
  readonly wet?: boolean;
}

export interface PixelMasonryPath {
  /** World-space centreline. Repeated points are ignored. */
  readonly points: readonly PixelMasonryPoint[];
  /** Undefined at the centre or any sampled corner excludes the whole stone. */
  readonly heightAt: (x: number, z: number) => number | undefined;
  /** Width of the paved strip in metres, excluding loose chips. */
  readonly width: number;
  /** Mean joint spacing along the centreline in metres. */
  readonly spacing: number;
  readonly seed: number;
  readonly palette?: readonly number[];
  /** Vertical depth of the stones in metres. Defaults to 0.16. */
  readonly thickness?: number;
  /** Height of the tread above the sampled surface in metres. Defaults to 0.055. */
  readonly lift?: number;
  readonly wet?: boolean;
  /** Chance of a loose chip per joint on each shoulder, in [0, 1]. Defaults to 0.45. */
  readonly chips?: number;
}

type Rim = readonly PixelMasonryPoint[];
type Elevation = (index: number) => number;

export interface PixelMasonry {
  /** Triangulate a surface. Supply clockwise outlines on the map (+Z down), visible from the first corner. */
  face(rim: Rim, top: PixelMasonryRelief, color: number, tag?: number): void;
  /** Add an inlay with a separate, untagged edge. */
  plate(outline: Rim, top: PixelMasonryRelief, thickness: number, color: number, tag?: number, edge?: number): void;
  /** Bevel a custom flagstone. Height is the tread, depth extends downwards. */
  flag(rim: Rim, height: number, color: number, depth: number, wet?: boolean): void;
  block(options: PixelMasonryBlock): void;
  path(options: PixelMasonryPath): void;
  /** Use a material painted with vertexColors: true and surfaceTag: 'attribute'. */
  mesh(material: ShaderMaterial): Mesh<BufferGeometry, ShaderMaterial>;
}

const slate = [0x657689, 0x4d596a, 0x88808a, 0x646675, 0x536e76, 0x7e8187];

function blockRim(x: number, z: number, width: number, depth: number, angle: number, variant: number): Rim {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const nick = .11 + (variant * 7 % 5) * .061;
  const rim: [number, number][] = [[-.455, -.5], [.5 - nick, -.5], [.5, -.5 + nick * .79], [.5, .36], [.38, .49],
    [-.29, .5], [-.5, .5 - nick], [-.5, -.34]];
  for (const p of rim) {
    const u = p[0] * width, v = p[1] * depth;
    p[0] = x + u * cos - v * sin;
    p[1] = z + u * sin + v * cos;
  }
  return rim;
}

/** Batch flat-shaded stonework into one mesh in the order it is laid. */
export function createPixelMasonry(): PixelMasonry {
  const xyz: number[] = [], rgb: number[] = [], tags: number[] = [];
  const tint = new Color();
  function vertex([x, z]: PixelMasonryPoint, y: number, tag: number) {
    xyz.push(x, y, z);
    rgb.push(tint.r, tint.g, tint.b);
    tags.push(tag);
  }
  function fan(rim: Rim, top: Elevation, color: number, tag: number) {
    tint.setHex(color);
    const a = rim[0]!, y = top(0);
    for (let i = 1; i < rim.length - 1; i++) {
      vertex(a, y, tag); vertex(rim[i + 1]!, top(i + 1), tag); vertex(rim[i]!, top(i), tag);
    }
  }
  function sides(rim: Rim, lip: Rim, bottom: Elevation, top: Elevation, color: number, tag = 0) {
    tint.setHex(color);
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length, a = rim[i]!, b = rim[j]!, c = lip[j]!, d = lip[i]!;
      const ya = bottom(i), yd = top(i), yc = top(j), yb = bottom(j);
      vertex(a, ya, tag); vertex(d, yd, tag); vertex(c, yc, tag);
      vertex(c, yc, tag); vertex(b, yb, tag); vertex(a, ya, tag);
    }
  }
  function face(rim: Rim, top: PixelMasonryRelief, color: number, tag = 0) {
    fan(rim, i => top(...rim[i]!), color, tag);
  }
  function plate(outline: Rim, top: PixelMasonryRelief, thickness: number, color: number, tag = 0, edge = 0x242037) {
    const height = (i: number) => top(...outline[i]!);
    fan(outline, height, color, tag);
    sides(outline, outline, i => height(i) - thickness, height, edge);
  }
  function stone(rim: Rim, height: number | PixelMasonryPath['heightAt'], color: number, depth: number, wet: boolean, lift = 0) {
    let x = 0, z = 0;
    for (const [u, v] of rim) { x += u; z += v; }
    x /= rim.length; z /= rim.length;
    const lip: PixelMasonryPoint[] = rim.map(([u, v]) => [u + (x - u) * .115, v + (z - v) * .115]);
    let outer: Elevation, tread: Elevation;
    if (typeof height === 'number') {
      outer = tread = () => height;
    } else {
      // Sample both contours before emitting anything. A hole must leave no partial skirt.
      const base: number[] = [], cap: number[] = [];
      for (let i = 0; i < rim.length; i++) {
        const a = height(...rim[i]!), b = height(...lip[i]!);
        if (a === undefined || b === undefined) return;
        base.push(a + lift); cap.push(b + lift);
      }
      outer = i => base[i]!;
      tread = i => cap[i]!;
    }
    const bevelDepth = typeof height === 'number' ? .042 : Math.min(.042, depth * .5);
    const bevel = (i: number) => outer(i) - bevelDepth;
    sides(rim, rim, i => outer(i) - depth, bevel, 0x393753);
    const tag = wet ? woodlandTag.stone : 0;
    sides(rim, lip, bevel, tread, wet ? 0x989296 : 0x544556, tag);
    fan(lip, tread, color, tag);
  }
  function flag(rim: Rim, height: number, color: number, depth: number, wet = true) {
    stone(rim, height, color, depth, wet);
  }
  function block({ x, z, y, width, depth, angle = 0, thickness, color, variant = 0, wet = true }: PixelMasonryBlock) {
    const index = Math.abs(Math.trunc(variant));
    flag(blockRim(x, z, width, depth, angle, index), y, color ?? slate[index % slate.length]!, thickness, wet);
  }
  function path({ points, heightAt, width, spacing, seed, palette = slate, thickness = .16, lift = .055, wet = true, chips = .45 }: PixelMasonryPath) {
    if (!(width > 0 && spacing > 0 && thickness > 0) || !Number.isFinite(width + spacing + thickness) ||
        !palette.length || !(chips >= 0 && chips <= 1)) throw new RangeError('Invalid masonry path dimensions, palette or chip probability');
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!, b = points[i]!;
      length += Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    if (length === 0) return;
    const rows = Math.max(1, Math.round(length / spacing)), lanes = Math.max(1, Math.round(width / (.8 * spacing)));
    if (!Number.isSafeInteger(rows * lanes)) throw new RangeError('Invalid masonry path extent');
    const laneWidth = width / lanes;
    // Independent joints per lane. Advance on cumulative distance so an extra control point
    // never restarts the pattern. Both shoulders come last and have their own random streams.
    for (let lane = 0; lane < lanes + (chips ? 2 : 0); lane++) {
      const chip = lane >= lanes;
      let segment = 0, end = 0, dx = 0, dz = 0, heading = 0, previous = 0;
      for (let row = 0; row < rows; row++) {
        const rng = new Rng(mixSeed(seed, lane, row));
        const joint = row === rows - 1 ? length : (row + 1 + rng.range(-17, 17) * .01) * spacing;
        const distance = (previous + joint) * .5, span = joint - previous;
        previous = joint;
        if (chip && rng.nextU32() >= chips * 0x100000000) continue;
        while (distance > end) {
          const a = points[segment]!, b = points[++segment]!;
          const u = b[0] - a[0], v = b[1] - a[1], run = Math.hypot(u, v);
          if (!run) continue;
          end += run; dx = u / run; dz = v / run; heading = Math.atan2(v, u);
        }
        const tip = points[segment]!;
        const offset = chip ? (lane === lanes ? -1 : 1) * (width * .5 + laneWidth * rng.range(25, 85) * .01)
          : (lane + .5 - lanes * .5 + rng.range(-4, 4) * .01) * laneWidth;
        const x = tip[0] + (distance - end) * dx - offset * dz;
        const z = tip[1] + (distance - end) * dz + offset * dx;
        if (heightAt(x, z) === undefined) continue;
        const w = chip ? Math.min(span, laneWidth) * rng.range(23, 48) * .01 : span * rng.range(83, 96) * .01;
        const d = chip ? w * rng.range(45, 86) * .01 : laneWidth * rng.range(80, 93) * .01;
        const angle = heading + rng.range(-9, 9) * (chip ? .17 : .01);
        const rim = blockRim(x, z, w, d, angle, rng.int(5));
        stone(rim, heightAt, rng.pick(palette), thickness, wet, chip ? lift * .55 : lift);
      }
    }
  }
  function mesh(material: ShaderMaterial) {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(xyz, 3));
    geo.setAttribute('color', new Float32BufferAttribute(rgb, 3));
    geo.setAttribute('surfaceTag', new BufferAttribute(new Uint8Array(tags), 1));
    geo.computeVertexNormals();
    return new Mesh(geo, material);
  }
  return { face, plate, flag, block, path, mesh };
}
