import { BufferGeometry, Color, Float32BufferAttribute, Mesh } from 'three';
import type { PixelTerrain, PixelWorld } from '@game-kit/plugin-pixel-world';

type Point = [x: number, y: number, z: number];
type Root = [x: number, y: number, z: number, radius: number];

// Side, fracture, bedding plane. Keep the undersides in the same cool shadow family.
const basalt = [0x343342, 0x484755, 0x626668] as const;
const shale = [0x46404b, 0x655856, 0x858376] as const;
const slate = [0x3c414c, 0x52555b, 0x727e78] as const;
const moss = [0x294849, 0x416451, 0x719351] as const;
const peat = [0x26373e, 0x345247, 0x50805b] as const;

export function dressBank(world: PixelWorld, terrain: PixelTerrain): void {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const color = new Color();
  const { heightAt } = terrain;

  // Split normals at the edges of the cut stone, but keep each plane continuous.
  function face(hex: number, ...corners: Point[]) {
    const first = positions.length / 3;
    color.setHex(hex);
    for (const p of corners) {
      positions.push(...p);
      colors.push(color.r, color.g, color.b);
    }
    for (let i = 2; i < corners.length; i++) indices.push(first, first + i - 1, first + i);
  }

  // The two endpoints follow a fold in the cliff lip. Embed the back of each
  // stratum in the high side, with a chipped, slightly pitched nose over the low side.
  function ledge(x0: number, z0: number, x1: number, z1: number, bottom: number, top: number,
    depth: number, [side, cut, plane]: readonly [number, number, number]) {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    const low = heightAt(x, z + .23)!, rise = heightAt(x, z - .28)! - low;
    const dx = x1 - x0, dz = z1 - z0;
    const tilt = .042 * Math.sin(6 * x);
    function section(y: number, inset: number, skew: number) {
      function point(t: number, d: number): Point {
        return [x0 + dx * t + skew, y + tilt * t, z0 + dz * t + d];
      }
      return [point(.02, -.23), point(0, depth * .42 - inset), point(.17, depth - inset),
        point(.89, depth * .86 - inset), point(1, depth * .31 - inset), point(.98, -.23)];
    }
    const y = low + top * rise;
    const foot = section(low + bottom * rise, .055, -.026);
    const lip = section(y - .048, 0, 0);
    const cap = section(y, .061, .017);
    for (let i = 0; i < lip.length; i++) {
      const j = (i + 1) % lip.length;
      face(i === 1 || i === 2 ? cut : side, foot[i]!, foot[j]!, lip[j]!, lip[i]!);
      face(i < 3 ? plane : cut, lip[i]!, lip[j]!, cap[j]!, cap[i]!);
    }
    face(plane, ...cap);
    face(0x262639, ...foot.reverse());
  }

  // Low, ragged contact shapes stay on one terrace. The narrower second
  // patch picks up the moss colour, leaving a broken dark margin at the foot.
  function carpet(x: number, z: number, w: number, d: number, tint: number) {
    const y = heightAt(x, z)!;
    function patch(h: number, a: number, b: number, hex: number) {
      face(hex, [x-a, h, z], [x-.55*a, h, z+.71*b], [x-.19*a, h, z+.62*b],
        [x+.23*a, h, z+b], [x+a, h, z+.39*b], [x+.78*a, h, z-.85*b], [x-.62*a, h, z-b]);
    }
    patch(y + .007, w, d, 0x293840);
    patch(y + .014, w * .88, d * .72, tint);
  }

  // Broad shelf under the broken arch. The fine seams peter out before the ranger.
  carpet(3.48, -2.23, 1.02, .285, 0x3e5d4f);
  ledge(2.28,-2.005, 2.76,-2.475, -.09,.82,.121, basalt);
  ledge(2.69,-2.415, 3.89,-2.475, -.07,.63,.29, basalt);
  ledge(3.78,-2.475, 4.43,-2.445, -.08,.89,.195, slate);
  ledge(4.36,-2.475, 4.83,-2.045, -.05,.58,.158, basalt);
  ledge(2.35,-2.075, 2.84,-2.475, .58,.95,.207, slate);
  ledge(2.79,-2.475, 3.42,-2.475, .51,.77,.34, shale);
  ledge(3.32,-2.475, 3.91,-2.475, .59,.93,.21, slate);
  ledge(2.69,-2.415, 3.36,-2.475, .79,1.045,.232, basalt);
  ledge(3.61,-2.475, 4.47,-2.405, .84,1.01,.258, shale);
  ledge(4.45,-2.425, 4.79,-2.085, .53,.94,.131, slate);
  ledge(2.26,-1.985, 2.68,-2.405, .77,1.065,.114, peat);
  ledge(2.49,-2.215, 2.97,-2.475, .92,1.09,.28, moss);
  ledge(2.75,-2.475, 2.96,-2.475, .62,.98,.355, peat);
  ledge(3.19,-2.475, 3.56,-2.475, .88,1.03,.166, peat);
  ledge(4.16,-2.475, 4.65,-2.225, .87,1.045,.235, peat);
  ledge(3.43,-2.475, 3.99,-2.475, -.05,.19,.48, slate);
  ledge(3.86,-2.475, 4.19,-2.475, -.07,.13,.355, peat);

  // A deeper recess under the east tree, narrowing behind the north lamp.
  carpet(9.3, -2.24, .65, .28, 0x364c49);
  ledge(7.73,-2.475, 8.53,-2.475, -.08,.53,.159, basalt);
  ledge(7.86,-2.475, 8.66,-2.475, .46,.92,.197, slate);
  ledge(8.51,-2.475, 9.36,-2.465, -.08,.78,.193, basalt);
  ledge(9.21,-2.475, 9.83,-1.995, -.09,.46,.341, slate);
  ledge(9.33,-2.475, 9.94,-1.885, .43,.83,.223, basalt);
  ledge(9.88,-1.945, 10.39,-1.435, -.07,.84,.16, slate);
  ledge(8.92,-2.475, 9.53,-2.295, .71,1.035,.305, shale);
  ledge(7.81,-2.475, 8.25,-2.475, .78,1.055,.236, moss);
  ledge(8.16,-2.475, 8.67,-2.475, .89,1.03,.16, peat);
  ledge(9.46,-2.365, 10.13,-1.695, .76,1.06,.19, peat);
  ledge(9.52,-2.305, 9.71,-2.115, .56,.95,.253, moss);

  carpet(2.62, -2.88, 1.16, .36, 0x435f4a);
  carpet(4.91, -2.78, .86, .41, 0x4c7050);
  carpet(5.86, -3.54, 1.19, .73, 0x38584b);
  carpet(6.29, -2.31, .85, .34, 0x557c4b);
  carpet(8.95, -2.96, 1.32, .46, 0x38564a);

  // Tapered ridges bend over the edge and disappear into fissures. The
  // cross-section turns from horizontal to vertical along the root's course.
  function root(...path: Root[]) {
    let last: Point[] | undefined;
    path.forEach(([x,y,z,r], i) => {
      const a = path[Math.max(i - 1, 0)]!, b = path[Math.min(i + 1, path.length - 1)]!;
      const dy = b[1] - a[1], dz = b[2] - a[2], s = r / Math.hypot(dy, dz);
      const ring: Point[] = [[x-r,y,z], [x,y+dz*s,z-dy*s], [x+r,y,z], [x,y-dz*s,z+dy*s]];
      if (last) {
        for (let j = 0; j < 4; j++) {
          const k = (j + 1) % 4;
          face(j === 0 ? 0x856549 : j === 1 ? 0x674744 : 0x392c39, last[j]!, ring[j]!, ring[k]!, last[k]!);
        }
      }
      last = ring;
    });
  }
  const east = heightAt(8.9, -2.5)!;
  root([8.89,east,-2.64,.18], [8.74,east+.08,-2.35,.143], [8.76,east-.17,-2.21,.119],
    [8.96,east-.48,-2.21,.083], [8.92,east-.67,-2.18,.061], [9.15,east-.99,-2.32,.028]);
  root([8.77,east-.11,-2.24,.071], [8.52,east-.36,-2.23,.057], [8.46,east-.62,-2.37,.022]);
  const west = heightAt(5.8, -4.1)!;
  root([5.8,west,-4.1,.219], [5.34,west+.036,-3.42,.146], [4.73,west+.025,-3.15,.121],
    [4.56,west+.032,-2.76,.094], [4.27,west+.095,-2.29,.084], [4.23,west-.16,-2.16,.058],
    [4.38,west-.49,-2.35,.021]);
  root([4.74,west,-3.16,.089], [4.29,west+.046,-2.97,.052], [4.02,west-.038,-2.68,.022]);
  root([5.76,west,-4.08,.16], [5.82,west+.055,-3.52,.123], [6.21,west+.022,-3.11,.085],
    [6.27,west+.03,-2.76,.068], [6.6,west-.04,-2.34,.025]);

  // Broad folded leaves in shade, pairs of short pinnae on the taller fronds.
  function fern(x: number, z: number, size: number, mint = false) {
    const y = heightAt(x, z)! - .014;
    for (let i = 0; i < 7; i++) {
      const angle = x + i * 2.4, dx = Math.cos(angle), dz = Math.sin(angle);
      const length = size * (1 - i * .087), height = size * (.38 + .14 * (i % 4));
      function leaf(t: number, side: number, lift = 0): Point {
        const ridge = t < .55 ? t * 1.7 : .935 - (t - .55) * .31;
        return [x + length * (t*dx - side*dz), y + height * (ridge + lift), z + length * (t*dz + side*dx)];
      }
      const tint = mint && (i === 1 || i === 4) ? 0x9fcf98 : i % 3 ? 0x609965 : 0x397560;
      const base = leaf(0,0), mid = leaf(.55,0), tip = leaf(1,0);
      const width = i < 3 ? .091 : .215;
      for (const side of [-1,1]) {
        const c = side > 0 ? 0x35614d : tint;
        const edge = leaf(.49, side * width, -.095);
        face(c, base, edge, mid);
        face(c, mid, edge, tip);
        if (i < 3) {
          for (const t of [.29,.49,.69]) {
            face(c, leaf(t,0), leaf(t+.13, side * (.38-.25*t), .075), leaf(t+.19,0));
          }
        }
      }
    }
  }
  fern(1.68,-2.32,.35);
  fern(2.13,-2.27,.28,true);
  fern(2.94,-2.72,.354);
  fern(3.26,-2.64,.27,true);
  fern(3.15,-2.12,.19);
  fern(4.95,-2.53,.39);
  fern(5.23,-2.47,.27);
  fern(6.3,-2.28,.33,true);
  fern(6.68,-2.46,.42);
  fern(7.76,-2.69,.37);
  fern(8.02,-2.66,.26,true);
  fern(9.29,-2.69,.41);
  fern(9.18,-2.09,.245);
  fern(9.94,-2.15,.31);

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const bank = new Mesh(geometry, world.paint({ vertexColors: true, doubleSided: true, grain: .59, ink: .46 }));
  bank.castShadow = bank.receiveShadow = true;
  world.scene.add(bank);
}
