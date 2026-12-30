/** Grid vertices run along +X, then +Z. Heights and distances are in metres. */
export interface PixelTerrainGrid {
  readonly columns: number;
  readonly rows: number;
  readonly cellSize: number;
  readonly originX?: number;
  readonly originZ?: number;
  readonly heights: ArrayLike<number>;
  /** Adjacent vertices with a larger rise form a cliff halfway between them. Defaults to 0.35. */
  readonly rampThreshold?: number;
}

export interface PixelShore {
  /** Signed distance in metres, negative in the channel or basin. */
  distance(x: number, z: number): number;
  level: number;
  /** Metres below the surface at the deepest point. */
  depth: number;
  /** Horizontal distance from the shore to the bed and to unmodified land. */
  width: number;
}

/** Shape both banks of a stream or the rim of a lake without changing the distant hills. */
export function createPixelShoreHeight(land: (x: number, z: number) => number, shore: PixelShore) {
  const { distance, level, depth, width } = shore;
  if (!Number.isFinite(level) || !Number.isFinite(depth) || depth <= 0 || !Number.isFinite(width) || width <= 0) {
    throw new RangeError('Invalid shore level, depth or width');
  }
  return (x: number, z: number) => {
    const d = distance(x, z);
    if (d >= width) return land(x,z);
    if (d <= -width) return level - depth;
    const t = Math.abs(d) / width;
    return level + (d < 0 ? -depth : land(x,z) - level) * (t * (2-t));
  };
}

/** Optional hit on the non-indexed surface. The weights are (1-u-v, u, v). */
export interface PixelTerrainHit {
  firstVertex: number;
  u: number;
  v: number;
}

export interface PixelTerrainSurface {
  /** Non-indexed XYZ triangles, with all walkable faces first. */
  readonly positions: Float32Array;
  readonly topVertexCount: number;
  /** One entry per wall triangle, from 0 at the lip to 2 at the foot. */
  readonly cliffBands: Uint8Array;
  /** Highest touching face at a cliff, undefined outside the closed grid. */
  heightAt(x: number, z: number, hit?: PixelTerrainHit): number | undefined;
}

interface Point {
  x: number;
  y: number;
  z: number;
}

// Both cells sharing a cut edge use its midpoint and the original endpoint heights.
function lip(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: a.y, z: (a.z + b.z) / 2 };
}

function triangle(out: number[], a: Point, b: Point, c: Point): void {
  out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
}

function strata(a: Point, b: Point): number[] {
  const high = Math.max(a.y, b.y);
  const low = Math.min(a.y, b.y);
  const rise = high - low;
  return [high, high - rise * 0.18, low + rise * 0.34, low].map(Math.fround);
}

function axis(origin: number, size: number, count: number): Float32Array {
  const values = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // Cancellation at zero can otherwise give neighbouring chunks different seams.
    const coordinate = origin + i * size;
    const value = Math.abs(coordinate) <= Number.EPSILON * Math.abs(origin) ? 0 : Math.fround(coordinate);
    values[i] = value;
    if (!Number.isFinite(value)) throw new RangeError('Terrain coordinates must be finite');
    if (i > 0) {
      const previous = values[i - 1]!;
      const middle = Math.fround((previous + value) / 2);
      if (!(previous < middle && middle < value)) throw new RangeError('Terrain cell too small for Float32 coordinates');
    }
  }
  return values;
}

/** Build a snapshot. A chunk needs only the shared row or column of its neighbour. */
export function buildPixelTerrain(grid: PixelTerrainGrid): PixelTerrainSurface {
  const { columns, rows, cellSize, heights, originX = 0, originZ = 0, rampThreshold = 0.35 } = grid;
  if (!Number.isInteger(columns) || columns < 2 || !Number.isInteger(rows) || rows < 2 || heights.length !== columns * rows) {
    throw new RangeError('Terrain requires at least 2×2 vertices and one height per vertex');
  }
  if (!Number.isFinite(cellSize) || cellSize <= 0 || !(rampThreshold >= 0)) {
    throw new RangeError('Terrain requires a positive cell size and non-negative ramp threshold');
  }
  const xs = axis(originX, cellSize, columns);
  const zs = axis(originZ, cellSize, rows);
  const vertices: Point[] = [];
  for (let i = 0; i < heights.length; i++) {
    const y = heights[i]!;
    if (!Number.isFinite(Math.fround(y))) throw new RangeError(`Invalid terrain height at vertex ${i}`);
    vertices.push({ x: xs[i % columns]!, y, z: zs[Math.floor(i / columns)]! });
  }

  const tops: number[] = [];
  const walls: number[] = [];
  const bands: number[] = [];
  const offsets = new Uint32Array((rows - 1) * (columns - 1) + 1);

  // a → b follows one top polygon. c and d are the opposing lips at the same XZ.
  function wall(a: Point, b: Point, c: Point, d: Point, junctionLevels?: readonly number[]): void {
    const forward = a.y > c.y;
    const left = strata(a, c);
    const right = strata(b, d);
    let p = { x: a.x, y: left[0]!, z: a.z };
    let q = { x: b.x, y: right[0]!, z: b.z };
    for (let band = 0; band < 3; band++) {
      const next = { x: a.x, y: left[band + 1]!, z: a.z };
      if (next.y < p.y) {
        triangle(walls, p, forward ? next : q, forward ? q : next);
        bands.push(band);
      }
      p = next;
      const end = right[band + 1]!;
      // Split the vertical seam at every adjoining stratum, including multi-way joins.
      if (junctionLevels) {
        for (const y of junctionLevels) {
          if (y >= q.y || y <= end) continue;
          const split = { x: b.x, y, z: b.z };
          triangle(walls, p, forward ? split : q, forward ? q : split);
          bands.push(band);
          q = split;
        }
      }
      if (end < q.y) {
        const last = { x: b.x, y: end, z: b.z };
        triangle(walls, p, forward ? last : q, forward ? q : last);
        bands.push(band);
        q = last;
      }
    }
  }

  function quad(a: Point, b: Point, c: Point, d: Point): void {
    // Prefer the gentler diagonal on a non-planar ramp.
    if (Math.abs(a.y - c.y) <= Math.abs(b.y - d.y)) {
      triangle(tops, a, b, c);
      triangle(tops, a, c, d);
    } else {
      triangle(tops, a, b, d);
      triangle(tops, b, c, d);
    }
  }

  function strip(a: Point, b: Point, c: Point, d: Point): void {
    const ab = lip(a, b), ba = lip(b, a), cd = lip(c, d), dc = lip(d, c);
    quad(a, ab, dc, d);
    quad(ba, b, c, cd);
    wall(ab, dc, ba, cd);
  }

  // Cut off a. In a saddle the opposite corner c is cut off too.
  function corner(a: Point, b: Point, c: Point, d: Point, saddle = false): void {
    const ab = lip(a, b), ad = lip(a, d), ba = lip(b, a), da = lip(d, a);
    triangle(tops, a, ab, ad);
    wall(ab, ad, ba, da);
    if (saddle) {
      const cd = lip(c, d), cb = lip(c, b), dc = lip(d, c), bc = lip(b, c);
      triangle(tops, c, cd, cb);
      wall(cd, cb, dc, bc);
      triangle(tops, b, bc, dc);
      triangle(tops, b, dc, d);
      triangle(tops, d, da, ba);
      triangle(tops, d, ba, b);
    } else {
      triangle(tops, c, d, da);
      triangle(tops, c, da, ba);
      triangle(tops, c, ba, b);
    }
  }

  // Beyond binary marching squares, a lone cut tapers into a ramp. Three or four
  // distinct terraces meet at the centre, with a shared height for each uncut pair.
  function junction(points: Point[], mask: number): void {
    const x = (points[0]!.x + points[2]!.x) / 2;
    const z = (points[0]!.z + points[2]!.z) / 2;
    const centres = points.map(({ y }) => ({ x, y, z }));
    if ((mask & (mask - 1)) === 0) {
      const mean = points.reduce((sum, v) => sum + v.y, 0) / 4;
      for (const v of centres) v.y = mean;
    } else {
      for (let i = 0; i < 4; i++) {
        if (mask & (1 << i)) continue;
        const j = (i + 1) % 4;
        centres[i]!.y = centres[j]!.y = (points[i]!.y + points[j]!.y) / 2;
      }
    }
    const levels = new Set<number>();
    for (let i = 0; i < 4; i++) {
      for (const y of strata(centres[i]!, centres[(i + 1) % 4]!)) levels.add(y);
    }
    const sorted = [...levels].sort((a, b) => b - a);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const a = points[i]!, b = points[j]!, p = centres[i]!, q = centres[j]!;
      if (mask & (1 << i)) {
        const ab = lip(a, b), ba = lip(b, a);
        triangle(tops, a, ab, p);
        triangle(tops, ba, b, q);
        wall(ab, p, ba, q, sorted);
      } else {
        triangle(tops, a, b, p);
      }
    }
  }

  // Corners wind upward, starting at (-X,-Z) and moving towards +Z.
  // Bits mark sign transitions on AB, BC, CD, DA so complements share a case.
  function march(a: Point, b: Point, c: Point, d: Point): void {
    const mask = (Math.abs(a.y - b.y) > rampThreshold ? 1 : 0)
      | (Math.abs(b.y - c.y) > rampThreshold ? 2 : 0)
      | (Math.abs(c.y - d.y) > rampThreshold ? 4 : 0)
      | (Math.abs(d.y - a.y) > rampThreshold ? 8 : 0);
    switch (mask) {
      case 0: return quad(a, b, c, d);
      case 3: return corner(b, c, d, a);
      case 6: return corner(c, d, a, b);
      case 9: return corner(a, b, c, d);
      case 12: return corner(d, a, b, c);
      case 5: return strip(a, b, c, d);
      case 10: return strip(b, c, d, a);
      case 15:
        // Preserve the lower passage in both rotations of a checkerboard saddle.
        if (Math.min(a.y, c.y) > Math.max(b.y, d.y)) return corner(a, b, c, d, true);
        if (Math.min(b.y, d.y) > Math.max(a.y, c.y)) return corner(b, c, d, a, true);
    }
    junction([a, b, c, d], mask);
  }

  let cell = 0;
  for (let row = 0; row < rows - 1; row++) {
    for (let col = 0; col < columns - 1; col++) {
      const i = row * columns + col;
      march(vertices[i]!, vertices[i + columns]!, vertices[i + columns + 1]!, vertices[i + 1]!);
      offsets[++cell] = tops.length;
    }
  }
  const positions = new Float32Array(tops.length + walls.length);
  positions.set(tops);
  positions.set(walls, tops.length);
  return {
    positions,
    topVertexCount: tops.length / 3,
    cliffBands: Uint8Array.from(bands),
    heightAt: makeSampler(positions, offsets, xs, zs, cellSize, originX, originZ),
  };
}

function cellAt(value: number, axis: Float32Array, size: number): number {
  let i = Math.min(axis.length - 2, Math.floor((value - axis[0]!) / size));
  // Grid coordinates were rounded for the GPU. Correct the estimate at a rounded edge.
  if (value < axis[i]!) i--;
  else if (value > axis[i + 1]!) i++;
  return i;
}

function makeSampler(
  positions: Float32Array, offsets: Uint32Array, xs: Float32Array, zs: Float32Array,
  size: number, originX: number, originZ: number,
) {
  const endX = originX + (xs.length - 1) * size;
  const endZ = originZ + (zs.length - 1) * size;
  return (x: number, z: number, hit?: PixelTerrainHit): number | undefined => {
    // The requested boundary itself may round inwards in the position buffer.
    if (x === originX) x = xs[0]!;
    else if (x === endX) x = xs[xs.length - 1]!;
    if (z === originZ) z = zs[0]!;
    else if (z === endZ) z = zs[zs.length - 1]!;
    if (!(x >= xs[0]! && x <= xs[xs.length - 1]! && z >= zs[0]! && z <= zs[zs.length - 1]!)) return undefined;
    const cell = cellAt(z, zs, size) * (xs.length - 1) + cellAt(x, xs, size);
    let highest: number | undefined;
    // Evaluate the actual emitted triangles, including their chosen diagonals.
    for (let i = offsets[cell]!; i < offsets[cell + 1]!; i += 9) {
      const ax = positions[i]!, ay = positions[i + 1]!, az = positions[i + 2]!;
      const bx = positions[i + 3]! - ax, bz = positions[i + 5]! - az;
      const cx = positions[i + 6]! - ax, cz = positions[i + 8]! - az;
      const dx = x - ax, dz = z - az;
      const area = bz * cx - bx * cz;
      const u = dz * cx - dx * cz;
      const v = bz * dx - bx * dz;
      const tolerance = area * Number.EPSILON * 8;
      if (u < -tolerance || v < -tolerance || u + v > area + tolerance) continue;
      const y = ay + (u * (positions[i + 4]! - ay) + v * (positions[i + 7]! - ay)) / area;
      if (highest === undefined || y > highest) {
        highest = y;
        if (hit) {
          hit.firstVertex = i / 3;
          hit.u = u / area;
          hit.v = v / area;
        }
      }
    }
    return highest;
  };
}
