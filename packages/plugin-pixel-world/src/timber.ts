import { Color, Vector3 } from 'three';
import type { PixelPlanting } from './vegetation';

type Wood = Pick<Parameters<NonNullable<PixelPlanting['crown']>>[0], 'vertex' | 'indices'>;
type Joint = readonly [x: number, y: number, z: number, radius: number];
const bark = [0x493145, 0x794d42, 0x946140, 0x653e39, 0x432c3b, 0x593d3d, 0x96684a, 0x715046, 0x54333a].map(hex => new Color(hex));
const moss = [0x3b4237, 0x606235, 0x879441].map(hex => new Color(hex));
const tangent = new Vector3(), u = new Vector3(), v = new Vector3();

// Carry the ridges around bends. In particular a horizontal bough still has a
// round cross-section, and each joint shares its ring with the next segment.
export function woodPath(batch: Wood, joints: readonly Joint[], sides: number, twist: number) {
  let previous = 0;
  for (let j = 0; j < joints.length; j++) {
    const [x, y, z, r] = joints[j]!;
    const a = joints[Math.max(0, j - 1)]!, b = joints[Math.min(joints.length - 1, j + 1)]!;
    tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    if (!j || Math.abs(u.dot(tangent)) > .999) {
      if (Math.abs(tangent.z) > .85) u.set(1, 0, 0);
      else u.set(0, 0, 1);
    }
    v.crossVectors(tangent, u).normalize();
    u.crossVectors(v, tangent);
    let first = 0;
    for (let i = 0; i < sides; i++) {
      const angle = i * 2 * Math.PI / sides + j * twist;
      const c = Math.cos(angle), s = Math.sin(angle);
      const nx = u.x*c + v.x*s, ny = u.y*c + v.y*s, nz = u.z*c + v.z*s;
      const radius = r * (i % 2 ? .9 : 1.08);
      const tint = ny > .58 && r > .065 ? moss[i % 3]! : bark[i]!;
      const p = batch.vertex(x + nx*radius, y + ny*radius, z + nz*radius, nx, ny, nz, tint, 0);
      if (!i) first = p;
      if (j) {
        const k = (i + 1) % sides;
        batch.indices.push(previous + i, previous + k, p, p, previous + k, first + k);
      }
    }
    previous = first;
  }
}
