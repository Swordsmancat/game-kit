import * as THREE from 'three';
import type { PixelPaint } from './material';

export interface BladeTrailOptions {
  /** Seconds before each part of the sweep tapers to nothing. */
  readonly lifetime?: number;
  /** Maximum blade observations retained, including the current pose. */
  readonly capacity?: number;
  /** Arc segments between two consecutive observations. */
  readonly subdivisions?: number;
  readonly edgeColor?: number;
  readonly baseColor?: number;
}

/**
 * Attach the mesh at identity and add pairs of points in its parent's space.
 * Call update(clock) after adding samples and while the trail dies away.
 * Clear on interruption or teleport. A rewind also clears the history.
 */
export function createBladeTrail(paint: PixelPaint, options: BladeTrailOptions = {}) {
  const { lifetime = 0.16, capacity = 24, subdivisions = 8, edgeColor = 0xfffdd9, baseColor = 0xffa329 } = options;
  if (!(Number.isFinite(lifetime) && lifetime > 0)) throw new RangeError('Trail lifetime must be positive and finite');
  if (!Number.isInteger(capacity) || capacity < 2 || !Number.isInteger(subdivisions) || subdivisions < 2) {
    throw new RangeError('Trail capacity and subdivisions must be integers of at least two');
  }
  const history = Array.from({ length: capacity }, () => ({
    time: 0, base: new THREE.Vector3(), tip: new THREE.Vector3(),
  }));
  let first = 0;
  let count = 0;
  let clock = -Infinity;

  // Two ribbons with a narrow gap just inside the hot cutting edge.
  const rows = 1 + (capacity - 1) * subdivisions;
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(rows * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.BufferAttribute(new Float32Array(rows * 12), 3).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.BufferAttribute(new Float32Array(rows * 12), 3);
  const edge = new THREE.Color(edgeColor);
  const base = new THREE.Color(baseColor);
  const middle = base.clone().lerp(edge, 0.65);
  const indices = [];
  for (let i = 0; i < rows; i++) {
    const v = i * 4;
    color.setXYZ(v, edge.r, edge.g, edge.b);
    color.setXYZ(v + 1, edge.r, edge.g, edge.b);
    color.setXYZ(v + 2, middle.r, middle.g, middle.b);
    color.setXYZ(v + 3, base.r, base.g, base.b);
    if (i + 1 < rows) {
      for (let j = v; j <= v + 2; j += 2) indices.push(j, j + 1, j + 4, j + 1, j + 5, j + 4);
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('color', color);
  geometry.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geometry, paint({ vertexColors: true, emissive: 1, ink: 0, doubleSided: true }));
  mesh.visible = false;
  mesh.frustumCulled = false;

  function clear() {
    first = count = 0;
    clock = -Infinity;
    mesh.visible = false;
    geometry.setDrawRange(0, 0);
  }

  function advance(time: number) {
    if (!Number.isFinite(time)) throw new RangeError('Trail time must be finite');
    const cutoff = time - lifetime;
    if (time < clock || (count && history[(first + count - 1) % capacity]!.time <= cutoff)) clear();
    clock = time;
    // Retain the preceding observation for the partially expired segment.
    while (count > 1 && history[(first + 1) % capacity]!.time <= cutoff) {
      first = (first + 1) % capacity;
      count--;
    }
  }

  function add(time: number, bladeBase: THREE.Vector3, bladeTip: THREE.Vector3) {
    advance(time);
    if (count && history[(first + count - 1) % capacity]!.time === time) count--;
    if (count === capacity) {
      first = (first + 1) % capacity;
      count--;
    }
    const item = history[(first + count++) % capacity]!;
    item.time = time;
    item.base.copy(bladeBase);
    item.tip.copy(bladeTip);
  }

  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  const change = new THREE.Vector3();
  const travel = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const point = new THREE.Vector3();
  const face = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const offsets = [0, 0.19, 0.3, 1];

  function update(time: number) {
    advance(time);
    if (count < 2) return;
    let row = 0;
    const tail = Math.max(time - lifetime, history[first]!.time);
    const span = history[(first + count - 1) % capacity]!.time - tail;
    for (let i = 1; i < count; i++) {
      const a = history[(first + i - 1) % capacity]!;
      const b = history[(first + i) % capacity]!;
      const lengthA = start.subVectors(a.tip, a.base).length();
      const lengthB = end.subVectors(b.tip, b.base).length();
      start.normalize();
      end.normalize();
      travel.subVectors(b.base, a.base);
      change.subVectors(end, start);
      // Fit a common pivot to the radial component of the hand's motion.
      // The remaining translation is linear, so both endpoints stay exact.
      const chordSq = change.lengthSq();
      const radius = chordSq < 1e-8 ? 0 : travel.dot(change) / chordSq;
      rotation.setFromUnitVectors(start, end);
      face.crossVectors(change, start);
      if (face.lengthSq() < 1e-8) face.crossVectors(travel, start);
      if (face.lengthSq() < 1e-8) face.set(0, 1, 0);
      face.normalize();
      const cut = Math.max(0, (time - lifetime - a.time) / (b.time - a.time));
      for (let j = i === 1 ? 0 : 1; j <= subdivisions; j++) {
        const t = cut + (1 - cut) * j / subdivisions;
        spin.identity().slerp(rotation, t);
        direction.copy(start).applyQuaternion(spin);
        point.lerpVectors(a.base, b.base, t)
          .addScaledVector(start, -radius).addScaledVector(change, -radius * t)
          .addScaledVector(direction, radius);
        const length = lengthA + (lengthB - lengthA) * t;
        const stamp = a.time + (b.time - a.time) * t;
        const age = (time - stamp) / lifetime;
        const taper = Math.sqrt(Math.max(0, (stamp - tail) / span));
        const width = length * (1 - age * age) * taper;
        for (let k = 0; k < 4; k++) {
          const d = length - width * offsets[k]!;
          position.setXYZ(row * 4 + k, point.x + direction.x * d, point.y + direction.y * d, point.z + direction.z * d);
          normal.setXYZ(row * 4 + k, face.x, face.y, face.z);
        }
        row++;
      }
    }
    position.needsUpdate = normal.needsUpdate = true;
    geometry.setDrawRange(0, (row - 1) * 12);
    mesh.visible = true;
  }

  return { mesh, add, update, clear };
}
