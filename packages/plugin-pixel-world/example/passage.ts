import { InstancedMesh, Mesh, Vector3 } from 'three';
import {
  createPixelCrownCutout, createPixelGrove, createPixelWorld, createPoseTrack,
  type PixelCrownCutout, type PixelGroveTree, type PixelView, type PixelWoodlandLookV2, type PixelWorld,
} from '@game-kit/plugin-pixel-world';
import { createGrove, groveWorldOptions } from './grove';
import { waystones } from './waystones';

export const passageFps = 24;
export const passageFrames = 6 * passageFps;
export const passageCues = [
  {frame:0,name:'亮径'}, {frame:28,name:'入荫'}, {frame:46,name:'穿枝'},
  {frame:72,name:'绕拱'}, {frame:98,name:'灯后挥剑'}, {frame:143,name:'回望'},
] as const;

const youngWood: PixelGroveTree[] = [
  {x:3.72,z:5.46,scale:1.2}, {x:5.96,z:6.93,scale:.86}, {x:7.91,z:7.35,scale:1.32},
  {x:1.72,z:7.92,scale:.83}, {x:2.84,z:9.63,scale:1.22},
  {x:-3.33,z:.39,scale:1.19}, {x:-4.74,z:5.1,scale:.78}, {x:-6.27,z:4.42,scale:1.31},
  {x:-6.58,z:6.23,scale:.72,color:0xcd5b35}, {x:-3.43,z:9.18,scale:.71},
  {x:-8.2,z:-1.62,scale:.9}, {x:-5.96,z:-5.71,scale:.8}, {x:4.2,z:-6.38,scale:1.46,color:0xde7739},
  {x:8.72,z:-4.47,scale:1.59}, {x:10.27,z:-.63,scale:.71}, {x:-3.32,z:-8.16,scale:.7},
];

const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);

// The ranger plants both feet at F91. Keep the whole swing (F92–107) in a
// single composition before opening up to the dial. Offsets follow the slope.
const shots = createPoseTrack([
  {at:0, hold:10/passageFps, interpolation:'smooth',
    pose:{height:1.48, lead:1.42, yaw:-.55, elevation:.88, pixelsPerMetre:22}},
  {at:46/passageFps, interpolation:'smooth',
    pose:{height:1.48, lead:1.08, yaw:-1.03, elevation:.56, pixelsPerMetre:27}},
  {at:78/passageFps, interpolation:'smooth',
    pose:{height:1.72, lead:.6, yaw:.26, elevation:.48, pixelsPerMetre:30}},
  {at:91/passageFps, hold:20/passageFps, interpolation:'smooth',
    pose:{height:1.33, lead:.28, yaw:.13, elevation:.44, pixelsPerMetre:36}},
  {at:(passageFrames-1)/passageFps,
    pose:{height:1.65, lead:1.25, yaw:.69, elevation:.63, pixelsPerMetre:18}},
]);

export function passageYaw(from: number, to: number, alpha: number) {
  const delta = to - from;
  return from + Math.atan2(Math.sin(delta), Math.cos(delta)) * alpha;
}

export function createPassageCamera(view: PixelView, foot: Vector3) {
  const sample = shots.sample(0);
  const offset = new Vector3();
  let manual = false;
  let shotYaw = 0, shotPitch = 0, shotPpm = 0;
  function release() {
    if (manual) return;
    manual = true;
    offset.set(view.x, view.y, view.z).sub(foot);
  }
  function follow() {
    view.x = foot.x + offset.x;
    view.y = foot.y + offset.y;
    view.z = foot.z + offset.z;
  }
  function frame(f: number, directed: boolean, reset: boolean) {
    if (reset) manual = false;
    if (manual) return follow();
    view.x = foot.x;
    if (directed) {
      const {from, to, alpha} = shots.sample(f / passageFps, sample);
      view.y = foot.y + from.height + (to.height - from.height) * alpha;
      view.z = foot.z - from.lead - (to.lead - from.lead) * alpha;
      view.yaw = passageYaw(from.yaw, to.yaw, alpha);
      view.elevation = from.elevation + (to.elevation - from.elevation) * alpha;
      view.pixelsPerMetre = from.pixelsPerMetre + (to.pixelsPerMetre - from.pixelsPerMetre) * alpha;
      return;
    }
    // The original route keeps applying its orbit underneath manual adjustments.
    const turn = reset ? 0 : view.yaw - shotYaw;
    const tilt = reset ? 0 : view.elevation - shotPitch;
    const zoom = reset ? 0 : view.pixelsPerMetre - shotPpm;
    const orbit = ease((f-10)/36);
    const around = ease((f-47)/33);
    const wide = ease((f-106)/37);
    view.y = foot.y + (1.48 + .32*around - .15*wide);
    view.z = foot.z - (1.42 - .34*orbit - .53*around + .7*wide);
    shotYaw = -.55 - .48*orbit + 1.4*around - .24*ease((f-80)/14) + .56*wide;
    shotPitch = .88 - .32*orbit - .12*around + .19*wide;
    shotPpm = 22 + 5*orbit + 2*around - 11*wide;
    view.yaw = shotYaw + turn;
    view.elevation = Math.max(.39, Math.min(1.15, shotPitch + tilt));
    view.pixelsPerMetre = Math.max(16, Math.min(38, shotPpm + zoom));
  }
  return { frame, release, follow, get manual() { return manual; } };
}

/** The same dense set, camera path and actor for live controls and the look editor. */
export function createPassage(world: PixelWorld, editableLights = false) {
  let sight!: PixelCrownCutout;
  const grove = createGrove(world, terrain => {
    sight = createPixelCrownCutout(world, terrain);
    return sight.planting;
  }, editableLights);
  const { terrain, ranger } = grove;
  const actor = ranger.root, point = actor.position;
  const camera = createPassageCamera(world.view, point);
  const focus = { foot: point, bladeTip: new Vector3() };
  const actors = [focus];
  let cutout = false;
  function grow() {
    const extra = createPixelGrove({
      seed: 916, trees: youngWood, heightAt: terrain.heightAt, density: 9,
      bounds: {minX:-9,maxX:10,minZ:-6,maxZ:10},
      mask(x,z) {
        const shoulder = Math.abs(x + 1.3 - 1.85*Math.sin((z+2)*.39));
        const pool = Math.hypot((x-7.5)/5.5,(z-2.8)/3.8);
        if (shoulder < 1.26 || pool < 1.08) return 0;
        return Math.max(0, .31 + .29*Math.sin(x*2+z)*Math.sin(3*z) + .24*Math.cos(x-2*z));
      },
    }, world.paint, sight.planting);
    world.scene.add(extra);
    return extra;
  }
  let extra = grow();
  const stones = waystones(world, terrain);
  const trunks = grove.trees.concat(youngWood);
  function walkable(x: number, z: number, from: number) {
    if (x < -6.1 || x > 7 || z < -6.7 || z > 8.6 || Math.abs(terrain.heightAt(x,z)!-from) > .33) return false;
    if (Math.abs(z+3.29) < .86 && Math.abs(x+1.26) > 1.15) return false;
    if (Math.abs(z-.54) < .47 && Math.abs(Math.abs(x+1.26)-1.66) < .47) return false;
    for (const tree of trunks) if ((x-tree.x)**2 + (z-tree.z)**2 < (.29+.28*(tree.scale ?? 1))**2) return false;
    for (const stone of stones) if ((x-stone.x)**2 + (z-stone.z)**2 < (.25+.46*stone.size)**2) return false;
    return true;
  }
  function sculpt(x?: number, z?: number, delta?: number) {
    grove.sculpt(x,z,delta);
    world.scene.remove(extra);
    extra.traverse(obj => {
      if (obj instanceof InstancedMesh) obj.dispose();
      if (obj instanceof Mesh) obj.geometry.dispose();
    });
    extra = grow();
  }
  function setEffects({crownCutout, wideRing}: Pick<PixelWoodlandLookV2, 'crownCutout' | 'wideRing'>) {
    if (typeof crownCutout !== 'boolean') throw new TypeError('Invalid crownCutout');
    grove.setWideRing(wideRing);
    cutout = crownCutout;
    if (!cutout) sight.clear();
  }
  function draw(time: number, lit = true) {
    if (cutout) {
      ranger.getBladeTip(focus.bladeTip);
      sight.setFocus(actors);
    }
    grove.draw(time,lit);
  }
  // A bare stage(f) remains an absolute seek on the original studio route.
  function stage(f: number, directed = false, reset = true) {
    const advance = Math.max(0,Math.min(1,(f-2)/68));
    const bend = ease((f-63)/27);
    const z = 4.13-6.94*advance;
    point.z = z + 1.59*ease((f-69)/22);
    const sidestep = ease((f-17)/16) - ease((f-37)/21);
    point.x = -1.3 + 1.85*Math.sin((z+2)*.39) + 2.03*bend - .67*sidestep;
    point.y = terrain.heightAt(point.x,point.z)!;
    const face = -Math.PI + Math.atan(.7215*Math.cos((z+2)*.39)) + .38*Math.sin(Math.PI*sidestep)*(f<37 ? 1 : -1);
    actor.rotation.y = face - 2.36*ease((f-61)/12) - 1.08*ease((f-73)/18);
    camera.frame(f, directed, reset);
    return {time: f / passageFps, moving: f>2 && f<91, attack: (f-92)/passageFps};
  }
  return { ...grove, stage, camera, setEffects, walkable, draw, sculpt };
}

export function createPassageWorld(host: HTMLElement, brassHighlight = 1, editableLights = false, style?: 'ember') {
  const world = createPixelWorld(groveWorldOptions(host, 'woodland', brassHighlight, style));
  try {
    return { world, grove: createPassage(world, editableLights) };
  } catch (error) {
    world.dispose();
    throw error;
  }
}
