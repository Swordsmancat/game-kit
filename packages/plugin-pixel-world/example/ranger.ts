import * as THREE from 'three';
import { createPoseTrack, type PoseKey } from '../src/animation';
import { createBladeTrail } from '../src/bladeTrail';
import type { PixelPaint } from '../src/material';

type Stance = readonly [
  weight: number, dip: number, forward: number, twist: number, lean: number,
  reach: number, raise: number, elbow: number, bladeYaw: number, bladePitch: number, cloth: number,
];

// Hold the silhouette through the rapid part. The sword fills in the missing arc.
const swing: readonly PoseKey<Stance>[] = [
  { at: 0, pose: [0, 0, 0, 0, 0, -0.9, 0, 0.8, -1.02, -0.37, 0] },
  { at: 0.08, pose: [1, 0.065, -0.04, -0.42, 0.18, -1.54, 0.48, 1.18, -1.64, 0.13, 0.1] },
  { at: 0.135, interpolation: 'step', pose: [1, 0.12, -0.07, -0.77, 0.23, -1.97, 1.23, 1.05, -2.2, 0.47, 0.2] },
  { at: 0.19, interpolation: 'step', pose: [1, 0.08, 0.08, 0.2, 0.25, -0.09, 1.29, 0.64, -0.47, 0.09, 0.72] },
  { at: 0.23, interpolation: 'step', pose: [1, 0.135, 0.17, 1.08, 0.29, 0.94, 1.3, 0.4, 1.28, -0.2, 1] },
  { at: 0.28, hold: 0.055, pose: [1, 0.155, 0.18, 1.29, 0.34, 1.24, 1.04, 0.54, 1.66, -0.35, 0.68] },
  { at: 0.41, pose: [1, 0.095, 0.11, 0.85, 0.23, 0.73, 0.83, 0.66, 0.83, -0.54, -0.15] },
  { at: 0.52, pose: [1, 0.04, 0.02, 0.28, 0.08, -0.42, 0.44, 0.82, -0.51, -0.52, 0.12] },
  { at: 0.65, pose: [0, 0, 0, 0, 0, -0.9, 0, 0.8, -1.02, -0.37, 0] },
];
const slash = createPoseTrack(swing, { fps: 24 });
export const SWING_SECONDS = slash.duration;

const saffron = 0xff9a19;
const pumpkin = 0xe96116;
const copper = 0x993920;
const gold = 0xffc448;
const ivory = 0xffebaf;
const petrol = 0x135059;
const midnight = 0x102338;
const jade = 0x2b9290;
const leather = 0x72362a;
const brass = 0xd68835;
const ember = 0xce3323;
const skin = 0xffb276;
const hair = 0x462331;
const halfPi = Math.PI / 2;

type Ring = readonly [height: number, radiusX: number, radiusZ: number, x?: number, z?: number];

function joint(parent: THREE.Object3D, x = 0, y = 0, z = 0) {
  const node = new THREE.Bone();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Each vertex is authored in one joint's coordinates. Rigid skinning keeps
// the figure to two draws and avoids re-uploading geometry on pose changes.
function costumeBatch() {
  const vertices: number[] = [];
  const colors: number[] = [];
  const bones: THREE.Bone[] = [];
  const skinIndices: number[] = [];
  const tint = new THREE.Color();

  function loft(node: THREE.Bone, rings: Ring[], bands: number[], sides = 8) {
    let bone = bones.indexOf(node);
    if (bone === -1) bone = bones.push(node) - 1;
    const scale = 1 / Math.cos(Math.PI / sides);
    function corner(ring: Ring, i: number) {
      const angle = (i + 0.5) * Math.PI * 2 / sides;
      vertices.push((ring[3] ?? 0) + ring[1] * scale * Math.cos(angle), ring[0], (ring[4] ?? 0) + ring[2] * scale * Math.sin(angle));
      colors.push(tint.r, tint.g, tint.b);
      skinIndices.push(bone, 0, 0, 0);
    }
    for (let j = 1; j < rings.length; j++) {
      const a = rings[j - 1]!;
      const b = rings[j]!;
      tint.setHex(bands[j - 1] ?? bands[0]!);
      for (let i = 0; i < sides; i++) {
        corner(a, i); corner(b, i); corner(b, i + 1);
        corner(a, i); corner(b, i + 1); corner(a, i + 1);
      }
    }
    const topVertex = vertices.length / 3 - sides * 6 + 1;
    const top = rings[rings.length - 1]!;
    const bottom = rings[0]!;
    for (let i = 1; i < sides - 1; i++) {
      tint.setHex(bands[0]!);
      corner(bottom, 0); corner(bottom, i); corner(bottom, i + 1);
      tint.setHex(bands[bands.length - 1]!);
      corner(top, 0); corner(top, i + 1); corner(top, i);
    }
    return topVertex;
  }

  function block(node: THREE.Bone, color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    loft(node, [[y - h / 2, w / 2, d / 2, x, z], [y + h / 2, w / 2, d / 2, x, z]], [color], 4);
  }

  function build(material: THREE.ShaderMaterial) {
    const geometry = new THREE.BufferGeometry();
    const weights = new Uint8Array(skinIndices.length);
    for (let i = 0; i < weights.length; i += 4) weights[i] = 1;
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(skinIndices, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4));
    geometry.computeVertexNormals();
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.65);
    // The detached rig is always actor-local, including when sampling a seek.
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    return mesh;
  }
  return { loft, block, build };
}

// The forward boot lands halfway through each step, right foot first.
export const rangerStride = { seconds: .25, reach: .308, offset: .14 } as const;

export function createRanger(paint: PixelPaint, separateLantern = false, actorTag?: number) {
  const root = new THREE.Group();
  const rig = new THREE.Object3D();
  const cloth = costumeBatch();
  const light = costumeBatch();
  const { loft, block } = cloth;
  const chest = joint(rig);
  const head = joint(chest, 0, 0.525, 0.022);
  const hood = joint(head, 0, 0.29);
  hood.rotation.x = halfPi;
  // A long folded hood, with a sunlit rim and a recessed dark lining.
  loft(hood, [
    [-0.59, 0.038, 0.052, 0.105, -0.12], [-0.37, 0.21, 0.24, 0.045, -0.08],
    [-0.12, 0.35, 0.355, 0, -0.018], [0.18, 0.38, 0.36], [0.29, 0.362, 0.33],
    [0.334, 0.35, 0.319], [0.355, 0.303, 0.278], [0.362, 0.274, 0.244],
  ], [copper, pumpkin, saffron, gold, ivory, saffron, midnight]);
  loft(hood, [[0.36, 0.247, 0.211], [0.38, 0.213, 0.191], [0.398, 0.184, 0.152, 0, 0.018]], [hair, skin]);
  for (const side of [-1, 1]) {
    const x = side * 0.096;
    block(head, ivory, x, 0.292, 0.404, 0.085, 0.092, 0.018);
    block(head, midnight, x - 0.009, 0.307, 0.418, 0.058, 0.107, 0.014);
    block(head, hair, x, 0.378, 0.407, 0.108, 0.031, 0.021);
    block(head, 0xe57145, side * 0.15, 0.225, 0.405, 0.059, 0.034, 0.02);
    loft(head, [[0.157, 0.02, 0.014, side * 0.19, 0.4], [0.37, 0.049, 0.038, side * 0.21, 0.369]], [hair], 4);
  }
  loft(head, [[0.361, 0.021, 0.021, -0.018, 0.41], [0.467, 0.109, 0.038, 0.04, 0.37]], [hair], 4);
  // A two-leaf brass pin on one temple breaks the circular silhouette.
  const pin = joint(head, 0.293, 0.455, 0.26);
  pin.rotation.z = -0.59;
  loft(pin, [[0, 0.03, 0.021], [0.16, 0.07, 0.033], [0.29, 0.009, 0.006, -0.05, -0.045]], [jade, 0x97de91], 4);
  loft(pin, [[0, 0.02, 0.02], [0.105, 0.052, 0.024, 0.08], [0.168, 0.008, 0.008, 0.15]], [gold, ivory], 4);
  block(pin, brass, 0, 0, 0.042, 0.115, 0.12, 0.063);

  loft(chest, [[-0.14, 0.28, 0.21], [-0.091, 0.275, 0.199], [0.104, 0.226, 0.149], [0.395, 0.278, 0.18], [0.49, 0.19, 0.156]], [jade, petrol, petrol, midnight]);
  loft(chest, [[0.036, 0.26, 0.182], [0.129, 0.253, 0.175]], [leather]);
  block(chest, brass, 0.003, 0.083, 0.183, 0.132, 0.104, 0.043);
  block(chest, midnight, 0.003, 0.083, 0.208, 0.068, 0.047, 0.018);
  const sash = joint(chest, -0.035, 0.243, 0.168);
  sash.rotation.z = -0.87;
  block(sash, leather, 0, 0, 0, 0.076, 0.451, 0.044);
  loft(chest, [[0.344, 0.37, 0.225], [0.39, 0.365, 0.223], [0.5, 0.262, 0.195], [0.55, 0.21, 0.161]], [ivory, saffron, pumpkin]);
  loft(chest, [[0.453, 0.211, 0.239, 0, 0.067], [0.52, 0.295, 0.29, 0, 0.061], [0.647, 0.266, 0.273, 0, 0.072]], [midnight, petrol]);
  block(chest, gold, 0, 0.422, 0.245, 0.105, 0.115, 0.052);
  const cape = joint(chest, 0, 0.449, -0.14);
  for (const side of [-1, 1]) {
    loft(cape, [
      [-0.728, 0.048, 0.016, 0.33 * side, -0.24], [-0.632, 0.187, 0.033, 0.233 * side, -0.203],
      [-0.58, 0.218, 0.041, 0.213 * side, -0.19], [-0.51, 0.226, 0.057, 0.201 * side, -0.181],
      [-0.26, 0.2, 0.079, 0.172 * side, -0.124], [0, 0.155, 0.067, 0.127 * side],
    ], [copper, ivory, pumpkin, saffron, pumpkin]);
  }
  const scarf = joint(chest, 0.21, 0.53, -0.184);
  const tail = joint(scarf, 0, -0.36);
  loft(scarf, [[-0.375, 0.076, 0.024], [0, 0.103, 0.051]], [ember], 4);
  loft(tail, [[-0.36, 0.011, 0.008, 0.104], [-0.24, 0.085, 0.022, 0.045], [-0.184, 0.086, 0.022, 0.037], [0, 0.076, 0.024]], [ember, gold, ember], 4);

  function arm(side: number) {
    const shoulder = joint(chest, side * 0.268, 0.385);
    const upper = joint(shoulder);
    const lower = joint(upper, 0, -0.226);
    const hand = joint(lower, 0, -0.23);
    loft(upper, [[-0.257, 0.089, 0.084], [-0.149, 0.113, 0.111], [0.036, 0.09, 0.1]], [midnight, petrol]);
    loft(lower, [[-0.215, 0.077, 0.071], [-0.162, 0.086, 0.08], [-0.055, 0.095, 0.091], [-0.018, 0.096, 0.09]], [brass, leather, ivory]);
    loft(hand, [[-0.081, 0.058, 0.072], [-0.028, 0.089, 0.09], [0.053, 0.074, 0.076]], [midnight]);
    return { shoulder, upper, lower, hand };
  }
  const swordArm = arm(-1);
  const lampArm = arm(1);
  const sword = joint(rig);
  const blade = joint(sword);
  blade.rotation.x = halfPi;
  loft(blade, [[-0.235, 0.052, 0.051], [-0.161, 0.041, 0.041], [0.156, 0.04, 0.04]], [gold, leather]);
  loft(blade, [[0.097, 0.175, 0.056], [0.15, 0.189, 0.067], [0.243, 0.077, 0.036]], [brass, gold], 4);
  const bladeLength = 1.25;
  const bladeTip = light.loft(blade, [[0.206, 0.071, 0.038], [0.907, 0.079, 0.038], [1.069, 0.066, 0.03], [bladeLength, 0.004, 0.003]], [0xffec96, 0xfff9d5, 0xfffdee], 4);
  light.block(blade, 0xfffde2, -0.045, 0.637, -0.039, 0.04, 0.813, 0.008);

  const lamp = joint(rig);
  loft(lamp, [[-0.407, 0.101, 0.101], [-0.359, 0.127, 0.127], [-0.331, 0.11, 0.11]], [midnight, brass]);
  const glass = separateLantern ? costumeBatch() : light;
  glass.loft(lamp, [[-0.345, 0.095, 0.095], [-0.26, 0.122, 0.122], [-0.16, 0.093, 0.093]], [0xffb526, 0xfff59e]);
  loft(lamp, [[-0.177, 0.137, 0.137], [-0.146, 0.131, 0.131], [-0.075, 0.05, 0.05], [0, 0.028, 0.028]], [brass, midnight, brass]);
  for (const x of [-0.089, 0.089]) block(lamp, leather, x, -0.26, 0.08, 0.024, 0.195, 0.025);

  function leg(side: number) {
    const thigh = joint(rig, side * rangerStride.offset);
    const shin = joint(thigh, 0, -0.31);
    const boot = joint(rig, side * rangerStride.offset);
    boot.rotation.y = side * 0.15;
    loft(thigh, [[-0.348, 0.09, 0.107], [-0.18, 0.114, 0.126], [0.03, 0.105, 0.12]], [midnight, petrol]);
    loft(shin, [[-0.324, 0.088, 0.094], [-0.135, 0.105, 0.108], [-0.08, 0.121, 0.121], [-0.008, 0.103, 0.099]], [leather, brass, midnight]);
    loft(boot, [[0, 0.11, 0.169, 0, 0.049], [0.055, 0.117, 0.174, 0, 0.049], [0.133, 0.11, 0.143, 0, 0.03], [0.18, 0.093, 0.102]], [midnight, leather, copper]);
    return (lift: number, z: number) => {
      // Two equal links bend forward, keeping planted soles on the ground.
      thigh.position.y = chest.position.y;
      thigh.position.z = chest.position.z;
      const dy = thigh.position.y - lift - 0.115;
      const dz = z - thigh.position.z;
      const bend = Math.acos(Math.min(1, Math.hypot(dy, dz) / 0.62));
      thigh.rotation.x = -Math.atan2(dz, dy) - bend;
      shin.rotation.x = 2 * bend;
      boot.position.y = lift;
      boot.position.z = z;
      thigh.updateMatrixWorld(true);
      boot.updateMatrixWorld(true);
    };
  }
  const rightLeg = leg(-1);
  const leftLeg = leg(1);
  const body = cloth.build(paint({ vertexColors: true, emissive: 0.16, grain: 0, ink: 0.96, surfaceTag: actorTag }));
  const luminous = light.build(paint({ vertexColors: true, emissive: 0.9, grain: 0, ink: 0.2 }));
  const trail = createBladeTrail(paint, { lifetime: 0.18, capacity: 4, subdivisions: 12 });
  root.add(body, luminous, trail.mesh);
  const emitter = separateLantern ? glass.build(luminous.material) : undefined;
  if (emitter) root.add(emitter);
  const lantern = { x: 0, y: 0, z: 0, radius: 2.2, intensity: 1.25, color: 0xffa32f, halo: 0.21 };
  const center = new THREE.Vector3();

  const frame = slash.sample(0);
  function value(i: number) {
    return frame.from[i]! + (frame.to[i]! - frame.from[i]!) * frame.alpha;
  }
  function pose(t: number, moving: boolean, age: number, lampLift = 0, lookDown = 0) {
    slash.sample(age, frame);
    const attack = value(0);
    const free = 1 - attack;
    const stride = moving ? free : 0;
    const gait = t * Math.PI / rangerStride.seconds;
    const step = Math.sin(gait) * stride;
    const swingFoot = Math.cos(gait);
    const breath = Math.sin(t * 3.1) * (moving ? 0 : free);
    const twist = 0.24 * step + value(3) * attack;
    const lean = 0.21 * stride + 0.028 * breath + value(4) * attack;
    const flutter = value(10) * attack;
    const lunge = value(2) * attack;
    chest.position.set(0, 0.68 + breath * 0.018 - stride * (0.04 + 0.037 * Math.abs(Math.sin(gait))) - value(1) * attack, lunge);
    chest.rotation.set(lean, twist, -0.035 * step, 'YXZ');
    const lead = 0.085 * (1 - stride) + rangerStride.reach * step + lunge * 1.48;
    rightLeg(Math.max(0, swingFoot) * 0.207 * stride, lead);
    leftLeg(Math.max(0, -swingFoot) * 0.207 * stride, -lead * (1 - 0.49 * attack));
    head.rotation.set(-0.189 - lean * 0.82 + breath * 0.042 + lookDown, -twist * 0.82 + free * (0.13 + Math.sin(t * 1.72) * 0.105), -0.047 + 0.059 * flutter);
    cape.rotation.set(0.096 + 0.49 * stride + 0.28 * flutter + free * Math.sin(t * 5) * 0.052, -0.54 * twist, -0.15 * step);
    scarf.rotation.set(0.51 + 0.69 * stride + 0.34 * flutter, -0.62 - 0.86 * twist, 0.36);
    tail.rotation.set(0.13 + free * Math.sin(t * 6) * 0.26, 0.17, 0.28 * free * Math.cos(t * 4.8) - 0.53 * flutter);
    swordArm.shoulder.rotation.y = -0.9 * free + value(5) * attack - twist;
    swordArm.upper.rotation.x = 0.64 * step - value(6) * attack;
    swordArm.lower.rotation.x = -0.8 * free - value(7) * attack;
    lampArm.shoulder.rotation.y = 0.88 + 0.48 * attack;
    lampArm.upper.rotation.x = -0.21 - 0.52 * step - 0.22 * attack - lampLift;
    lampArm.lower.rotation.x = -0.91 + 0.28 * attack;
    chest.updateMatrixWorld(true);
    sword.position.setFromMatrixPosition(swordArm.hand.matrixWorld);
    sword.rotation.set((0.37 - 0.08 * breath - 0.14 * stride) * free - value(9) * attack, -1.02 * free + value(8) * attack, -0.35, 'YXZ');
    lamp.position.setFromMatrixPosition(lampArm.hand.matrixWorld);
    lamp.rotation.set(0.13 * step + 0.34 * flutter, 0.19, 0.11 * breath - 0.12 * step);
    lamp.updateMatrixWorld(true);
    sword.updateMatrixWorld(true);
  }

  // Capture the authored sweep in actor space. A seek to the contact drawing
  // can reconstruct both previous blade positions without a simulation step.
  const firstSweepKey = 2;
  const arc = swing.slice(firstSweepKey, firstSweepKey + 4).map(key => {
    pose(0, false, key.at);
    return {
      time: key.at,
      base: new THREE.Vector3(0, 0, 0.44).applyMatrix4(sword.matrixWorld),
      tip: new THREE.Vector3(0, 0, bladeLength).applyMatrix4(sword.matrixWorld),
    };
  });
  let previousAge = -1;
  let previousTick = -Infinity;
  let previousMoving = false;
  let previousLift = 0, previousLook = 0;
  let emitted = 0;
  function update(timeSeconds: number, moving: boolean, attackAge: number | null, lampLift = 0, lookDown = 0) {
    const age = attackAge !== null && attackAge >= 0 && attackAge < SWING_SECONDS ? attackAge : -1;
    const tick = Math.floor(timeSeconds * 16);
    if (tick !== previousTick || moving !== previousMoving || age !== previousAge || lampLift !== previousLift || lookDown !== previousLook) {
      if (age < previousAge) {
        trail.clear();
        emitted = 0;
      }
      pose(tick / 16, moving, Math.max(0, age), lampLift, lookDown);
      if (age >= 0) {
        while (emitted < arc.length && firstSweepKey + emitted <= frame.index) {
          const point = arc[emitted++]!;
          trail.add(point.time, point.base, point.tip);
        }
        // The sampled key can be a rounding unit ahead of the raw clock.
        trail.update(Math.max(age, swing[frame.index]!.at));
      }
      previousMoving = moving;
      previousLift = lampLift;
      previousLook = lookDown;
      previousTick = tick;
      previousAge = age;
    }
    root.updateWorldMatrix(true, false);
    center.set(0, -0.26, 0).applyMatrix4(lamp.matrixWorld).applyMatrix4(root.matrixWorld);
    lantern.x = center.x;
    lantern.y = center.y;
    lantern.z = center.z;
  }
  update(0, false, null);
  // Sample the actual posed endpoint after update(), even on a direct seek.
  function getBladeTip(out: THREE.Vector3) {
    return luminous.getVertexPosition(bladeTip, out).applyMatrix4(root.matrixWorld);
  }
  return { root, update, lantern, emitter, getBladeTip };
}
