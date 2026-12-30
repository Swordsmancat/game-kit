import { BufferGeometry, Color, Float32BufferAttribute, Mesh, Vector3, type ShaderMaterial } from 'three';
import { barkMap, leafMap } from './leaf';
import { random, tags, type Site } from './scene';

type Species = 'oak' | 'birch' | 'fir';
interface Tree {
  x: number;
  z: number;
  radius: number;
  height: number;
  species: Species;
  arch: number;
}

// Each spatial cell shares a bark mesh and a cutout mesh, including all the small forks.
class Batch {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  uv: number[] = [];
  sway: number[] = [];
  indices: number[] = [];

  add(site: Site, material: ShaderMaterial) {
    if (!this.indices.length) return;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    if (this.sway.length) geometry.setAttribute('sway', new Float32BufferAttribute(this.sway, 1));
    geometry.setIndex(this.indices);
    site.scene.add(new Mesh(geometry, material));
  }
}

const tau = Math.PI * 2;
const oakTints = [0xa8c863, 0x81b774, 0xb9ce5a, 0x93bf63, 0x78aa71, 0xd4bb54];
const firTints = [0x70a87e, 0x609a83, 0x79a36c];
const birchTints = [0xd7d85c, 0xc4d95d, 0xe7bf58];

function plant(site: Site) {
  const rand = random(98362);
  const cells = new Map<number, Tree[]>();
  const trees: Tree[] = [];
  function place(x: number, z: number, radius: number, height: number, species: Species, arch = 0) {
    if (site.shore(x, z) < .6 || (x >= 1.4 && x <= 8.8 && z >= -6 && z <= 2.3)
      || (x >= -5 && x <= 6 && z >= -5 && z <= 10)) return;
    for (const tree of trees) {
      const spacing = tree.radius + radius + (tree.species === 'birch' && species === 'birch' ? .42 : 1.28);
      if ((x - tree.x) ** 2 + (z - tree.z) ** 2 < spacing * spacing) return;
    }
    const tree = { x, z, radius, height, species, arch };
    trees.push(tree);
    const cell = Math.floor((x + 35) / 14) + 5 * Math.floor((z + 50) / 14);
    const group = cells.get(cell);
    if (group) group.push(tree);
    else cells.set(cell, [tree]);
    if (Math.abs(x) < 20 && Math.abs(z) < 22) site.obstacles.push({ x, z, r: radius * 1.22 });
  }

  // The lower arms turn up over the two edges of the clearing. Keep the far bank
  // uneven, with only a little stand of silver stems crossing the bright opening.
  place(-5.49, .7, .71, 10.8, 'oak', 3.02);
  place(7.82, 2.84, .59, 11.6, 'oak', -2.34);
  place(-6.34, 4.36, .48, 12.8, 'oak');
  place(-5.16, -2.94, .24, 8.6, 'birch');
  place(-5.94, -3.45, .14, 6.1, 'birch');
  place(-7.79, -1.73, .39, 12.4, 'fir');
  place(-4.72, -6.16, .55, 11.8, 'oak');
  place(-7.46, -6.66, .33, 9.4, 'fir');
  place(-3.88, -8.41, .23, 8.6, 'fir');
  place(-6.05, -10.9, .56, 13.2, 'oak');
  place(.61, -7.35, .16, 8.8, 'birch');
  place(1.39, -7.94, .1, 6.8, 'birch');
  place(3.45, -10.65, .14, 10, 'birch');
  place(6.71, -6.74, .17, 9.5, 'birch');
  place(8.46, -7.53, .51, 11.4, 'oak');
  place(9.68, -4.2, .38, 12.8, 'fir');
  place(9.59, -.25, .23, 7.9, 'birch');
  place(8.98, 6.31, .4, 10.1, 'fir');
  place(-7.36, 8.42, .38, 10.4, 'fir');

  for (let i = 0; i < 1060; i++) {
    const x = rand() * 70 - 35, z = rand() * 82 - 50;
    if (Math.abs(x) < 10 && z > -12 && z < 10) continue;
    if (z >= 10 && z < 21 && Math.abs(x - .7) < 8.8) continue;
    // Trace the glade upstream along the sun vector, well beyond the first row.
    if (z < -6 && z > -34 && Math.abs(x + z * .48 - .6) < 4.9) continue;
    const kind = rand();
    const species = kind < .17 ? 'birch' : kind < .48 ? 'fir' : 'oak';
    const size = rand();
    const h = (species === 'birch' ? 6 : 8) + size * (species === 'fir' ? 10 : 6) + rand() * 2;
    const r = (.19 + size * .31 + rand() * .14) * (species === 'birch' ? .44 : species === 'fir' ? .72 : 1);
    place(x, z, r, h, species);
  }
  // Break the broad clearing into narrow patches of light upstream of the hut.
  place(8.6,-12.6,.44,12.7,'fir');
  place(10.85,-14.9,.55,14.4,'oak');
  place(8.58,-17.7,.31,12.3,'fir');
  place(13.46,-17.24,.48,14.5,'oak');
  place(10.7,-10.42,.41,12.7,'fir');
  return cells;
}

function grow(site: Site, tree: Tree, wood: Batch, leaves: Batch, rand: () => number) {
  const { x, z, radius, height, species, arch } = tree;
  const near = x * x + z * z < 13 * 13;
  const far = x * x + z * z > 23 * 23;
  const birch = species === 'birch', fir = species === 'fir';
  const ground = site.height(x, z);
  const tint = new Color(birch ? 0xfff8e9 : fir ? 0xccd4dd : 0xfff6eb).multiplyScalar(.78 + rand() * .28);
  const palette = birch ? birchTints : fir ? firTints : oakTints;
  const crown = new Color(palette[Math.floor(rand() * palette.length)]!);
  const phase = rand() * tau;
  const tangent = new Vector3(), side = new Vector3(), across = new Vector3();

  // Parallel-transport the ring basis so a bent limb keeps its grain. The same
  // flutes continue around each elbow and broaden into buttresses at the foot.
  function limb(path: Vector3[], radii: number[], sides: number, root = false) {
    const u0 = rand();
    const wrap = Math.min(1, radii[0]! * 1.9);
    const first = wood.positions.length / 3;
    const start = path[0]!;
    const angle = rand() * tau;
    side.set(Math.cos(angle), 0, Math.sin(angle));
    let distance = 0;
    for (let j = 0; j < path.length; j++) {
      const p = path[j]!, previous = path[Math.max(0, j - 1)]!, next = path[Math.min(path.length - 1, j + 1)]!;
      tangent.subVectors(next, previous).normalize();
      across.crossVectors(tangent, side).normalize();
      side.crossVectors(across, tangent);
      distance += p.distanceTo(previous);
      const vertical = root ? 6 + distance * 5 : Math.max(0, start.y - ground) + distance;
      const row = root ? vertical : 31 * Math.min(3, vertical) + 10 * Math.max(0, vertical - 3);
      const v = ((birch ? 256 : 0) + .5 + Math.min(255, row)) / 512;
      const slope = (radii[Math.max(0, j - 1)]! - radii[Math.min(path.length - 1, j + 1)]!) / next.distanceTo(previous);
      for (let i = 0; i <= sides; i++) {
        const a = i * tau / sides;
        const c = Math.cos(a), s = Math.sin(a);
        const r = radii[j]! * (1 + .074 * Math.sin(a * 3 + angle + j * .45) + .068 * Math.sin(a * 5 + phase));
        const nx = side.x * c + across.x * s, ny = side.y * c + across.y * s, nz = side.z * c + across.z * s;
        wood.positions.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
        wood.normals.push(nx + tangent.x * slope, ny + tangent.y * slope, nz + tangent.z * slope);
        const shade = (root ? .76 + ny * .26 : .94) + .09 * Math.sin(3 * a + angle);
        wood.colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
        wood.uv.push(u0 + i / sides * wrap, v);
        if (j && i < sides) {
          const b = first + j * (sides + 1) + i, a0 = b - sides - 1;
          wood.indices.push(a0, a0 + 1, b, b, a0 + 1, b + 1);
        }
      }
    }
  }

  // A bent fan, its outer edge lower than its stem. Normals fan out with the
  // leaves instead of lighting the whole spray as a rigid sheet.
  function spray(p: Vector3, angle: number, tilt: number, span: number, length: number,
    offset: number, drop: number, tile: number, shade: number) {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const rise = Math.cos(tilt), reach = Math.sin(tilt);
    const left = (tile % 4) * .25, bottom = Math.floor(tile / 4) * .25;
    const first = leaves.positions.length / 3;
    const hanging = tile >= 12;
    const bend = hanging ? .035 : span * .11;
    for (let i = 0; i < (far ? 4 : 5); i++) {
      const u = i === 4 ? .5 : i === 1 || i === 2 ? 1 : 0;
      const v = i === 4 ? .5 : i < 2 ? 0 : 1;
      const lateral = (u - .5) * span;
      const forward = offset - (v - .5) * length * reach + (i === 4 ? bend * rise : 0);
      leaves.positions.push(p.x + dz * lateral + dx * forward,
        p.y - drop + (v - .5) * length * rise + (i === 4 ? bend * reach : 0),
        p.z - dx * lateral + dz * forward);
      const normal = rise - (v - .5) * reach * .6;
      leaves.normals.push(dx * normal + dz * (u - .5), reach + (v - .5) * rise * .6, dz * normal - dx * (u - .5));
      const light = shade * (.76 + .34 * v);
      leaves.colors.push(crown.r * light, crown.g * light, crown.b * light);
      leaves.uv.push(left + .25 * u, bottom + .25 * v);
      leaves.sway.push((1 - v * .88) * (hanging ? 1.24 : fir ? .64 : 1));
    }
    if (far) leaves.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    else for (let i = 0; i < 4; i++) leaves.indices.push(first + i, first + (i + 1) % 4, first + 4);
  }

  function foliage(p: Vector3, size: number) {
    const count = far ? 3 : near ? 7 : 5;
    const start = rand() * tau;
    for (let i = 0; i < count; i++) {
      const a = start + tau * i / count + rand() * .44;
      const s = (.84 + rand() * .4) * size;
      const tilt = .42 + rand() * .96;
      spray(p, a, tilt, s * (far ? 1.86 : 1.43), s * 1.28, s * .48,
        (.08 + rand() * .4) * size, Math.floor(rand() * 8), .76 + rand() * .44);
    }
    if (!far) {
      spray(p, start, 1.33, size * 1.54, size * 1.34, 0, -size * .15, Math.floor(rand() * 8), 1.26);
      if (near) {
        for (let i = 0; i < 3; i++) {
          const a = start + i * 2.4;
          spray(p, a, rand() * .74, size * .72, size * .61, size * .91, size * (.14 + rand() * .5), Math.floor(rand() * 8), 1.14);
        }
      }
    }
  }

  const lean = (fir ? .32 : birch ? 1.36 : 1.04) * (rand() * 2 - 1);
  const steps = far ? 4 : near ? 10 : 7;
  const spine: Vector3[] = [], widths: number[] = [];
  const drift = fir ? .08 : birch ? .18 : .33;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, y = height * t;
    const bend = drift * Math.min(1, t * 3);
    spine.push(new Vector3(x + t * lean + bend * Math.sin(phase + t * 9),
      ground + (i ? y : -.32), z + Math.sin(phase) * t * .91 + bend * Math.cos(phase + t * 12)));
    widths.push(radius * (i === 0 ? 1.52 : 1 - .48 * t - .51 * t ** 4));
  }
  if (near) {
    spine.splice(1, 0, new Vector3(x, ground + .32, z));
    widths.splice(1, 0, radius * 1.12);
  }
  limb(spine, widths, near ? 13 : far ? 5 : 8);

  if (!far) {
    const count = near ? 8 : 4;
    for (let i = 0; i < count; i++) {
      const a = i * tau / count + phase + rand() * .46;
      const dx = Math.cos(a), dz = Math.sin(a), r = radius * (.32 + rand() * .28);
      const run = radius * (2 + rand() * 1.7);
      const root = [new Vector3(x + dx * radius * .56, ground + r * 2.42, z + dz * radius * .56)];
      for (const t of [.34, .62, 1]) {
        const side = (rand() - .5) * r * 1.56;
        const rx = x + dx * run * t + dz * side, rz = z + dz * run * t - dx * side;
        root.push(new Vector3(rx, site.height(rx, rz) + (t === 1 ? -.09 : r * (1 - t) * 1.27), rz));
      }
      limb(root, [r, r * .92, r * .56, .01], near ? 6 : 4, true);
    }
  }

  const point = (t: number) => {
    const j = Math.floor(t * steps) + (near ? 1 : 0);
    return spine[j]!.clone().lerp(spine[j + 1]!, t * steps % 1);
  };
  if (fir) {
    const tiers = far ? 7 : near ? 13 : 10;
    const base = .16 + rand() * .18;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const p = i === tiers - 1 ? spine[spine.length - 1]! : point(base + (1 - base) * t);
      const count = far ? 4 : near ? 8 : 6;
      for (let j = 0; j < count; j++) {
        const a = phase + i * 2.4 + (j + rand() * .5) * tau / count;
        const s = (radius * 4.4 * (1 - t) + .6) * (.78 + rand() * .48);
        const tilt = .48 + rand() * .56;
        spray(p, a, tilt, s * (far ? 1.17 : .87), s * 1.45, s * .58 * Math.sin(tilt),
          s * .54 * Math.cos(tilt), 8 + Math.floor(rand() * 4), .79 + t * .43 + rand() * .24);
      }
    }
    return;
  }

  if (arch) {
    // A snapped lower limb and its beard of moss interrupt the old trunk's outline.
    const p = point(arch > 0 ? .151 : .185);
    const direction = Math.sign(arch);
    const knot = new Vector3(p.x + radius * direction, p.y + .32, p.z + radius * .64);
    const spur = new Vector3(knot.x + .38 * direction, knot.y + .12, knot.z + .15);
    const splinter = new Vector3(spur.x + .12 * direction, spur.y + .22, spur.z);
    limb([p, knot, spur, splinter], [radius * .38, .18, .084, .006], 8);
    spray(spur, Math.PI * .5, .08, .31, .54, 0, .22, 14, 1.14);
  }
  const glade = z < -6 && z > -13 && x > 0 && x < 9;
  const count = glade ? 4 : near ? 7 : far ? 3 : 5;
  const reach = birch ? (glade ? .78 : 1.15) : 1.45 + radius * 2.18;
  const firstFork = glade ? .64 : birch ? .5 : .3 + rand() * .13;
  for (let i = arch ? -1 : 0; i < count; i++) {
    const frame = i === -1;
    const t = frame ? (arch > 0 ? .206 : .269) : firstFork + (.89 - firstFork) * i / count;
    const p = point(t);
    let a = phase + i * 2.4 + rand() * .51;
    if (frame) a = arch > 0 ? -.12 : Math.PI + .62;
    // Arms of the nearest peripheral trees spread along the banks or outwards.
    else if (z > 2.3 && z < 18 && Math.abs(x) < 10 && Math.cos(a) * x < 0) a = Math.PI - a;
    else if (glade && Math.cos(a) * (x - 4.5) < 0) a = Math.PI - a;
    const run = frame ? Math.abs(arch) : reach * (.65 + rand() * .56);
    const rise = frame ? (arch > 0 ? 1.64 : 2.35) : run * (.52 + rand() * .86);
    const dx = Math.cos(a), dz = Math.sin(a);
    const r = radius * (frame ? .49 : .23 + rand() * .18) * (1 - t * .58);
    const elbow = new Vector3(p.x + dx * run * .32, p.y + rise * .52, p.z + dz * run * .32);
    const bow = new Vector3(p.x + dx * run * .73 + dz * .23, p.y + rise * .64, p.z + dz * run * .73 - dx * .23);
    const tip = new Vector3(p.x + dx * run, p.y + rise, p.z + dz * run);
    const size = frame ? 1.14 : (birch ? .86 : 1.52) * (.82 + rand() * .48);
    if (far) limb([p, elbow, tip], [r, r * .61, .012], 3);
    else limb([p, elbow, bow, tip], [r, r * .74, r * .42, .012], near ? 7 : 5);
    foliage(tip, size);
    if (far) continue;
    const forks = near && !glade ? 2 : 1;
    for (let j = 0; j < forks; j++) {
      const branch = j ? bow : elbow;
      const b = a + (j ? -1 : 1) * (.66 + rand() * .91);
      const s = run * (.33 + rand() * .39);
      const fork = new Vector3(branch.x + Math.cos(b) * s, branch.y + s * (.52 + rand()), branch.z + Math.sin(b) * s);
      const joint = branch.clone().lerp(fork, .55);
      joint.y -= s * .22;
      limb([branch, joint, fork], [r * .44, r * .23, .008], near ? 5 : 3);
      foliage(fork, size * (.48 + rand() * .28));
    }
    if (frame || (near && !birch && rand() < .28)) {
      for (let j = 0; j < (frame ? 4 : 1); j++) {
        const hook = elbow.clone().lerp(bow, (j + rand()) / 4);
        const length = .48 + rand() * .84;
        spray(hook, a + Math.PI * .5, .08, .42 + rand() * .45, length, 0,
          length * .42, 12 + Math.floor(rand() * 4), .94);
      }
    }
  }
  foliage(spine[spine.length - 1]!, birch ? 1.12 : 1.84);
}

export function grove(site: Site): void {
  const bark = site.paint({ map: barkMap(site), vertexColors: true, surfaceTag: tags.bark, grain: .16, ink: .49 });
  const foliage = site.paint({ map: leafMap(site), vertexColors: true, surfaceTag: tags.leaves,
    doubleSided: true, alphaTest: .5, wind: .098, grain: .08, ink: .22 });
  const rand = random(100742);
  for (const group of plant(site).values()) {
    const wood = new Batch(), leaves = new Batch();
    for (const tree of group) grow(site, tree, wood, leaves, rand);
    wood.add(site, bark);
    leaves.add(site, foliage);
  }
}
